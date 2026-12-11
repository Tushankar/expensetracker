import crypto from 'node:crypto';

import { Types } from 'mongoose';

import { env } from '../../config/env';
import { ApiError } from '../../lib/ApiError';
import { sendMail } from '../../lib/mailer';
import { hashToken } from '../../lib/tokens';

import { buildOtpEmail } from './otp.email';
import { OtpChallengeModel, type OtpChallengeDocument, type OtpPurpose } from './otp.model';

export const OTP_LENGTH = 6;
/** Long enough to switch to a mail app and back on a slow connection. */
export const OTP_TTL_MS = 10 * 60_000;
/** Between sends to one address. Stops a double-tap mailing two codes. */
export const OTP_RESEND_COOLDOWN_MS = 30_000;
/** Wrong guesses per code. Five in a million is not a meaningful chance. */
export const OTP_MAX_ATTEMPTS = 5;
/** Codes per address per purpose per hour, so the API cannot be used to spam an inbox. */
export const OTP_HOURLY_CAP = 6;
const WINDOW_MS = 60 * 60_000;

/** What the client needs to show the code screen. */
export type VerificationChallenge = {
  challengeId: string;
  purpose: OtpPurpose;
  email: string;
  codeLength: number;
  /** Seconds until this code stops working. */
  expiresIn: number;
  /** Seconds until "Resend code" may be pressed. */
  resendIn: number;
  /** Only with OTP_DEV_ECHO, never in production. */
  devCode?: string;
};

/**
 * The codes themselves, kept only when OTP_DEV_ECHO is on, so a reused challenge
 * can still echo the code the integration suites need. Empty otherwise.
 */
const devCodes = new Map<string, string>();
const echoCodes = env.OTP_DEV_ECHO && !env.isProduction;

function newCode(): string {
  // `randomInt` is uniform; `Math.random` is neither uniform enough nor secret.
  return crypto.randomInt(0, 10 ** OTP_LENGTH).toString().padStart(OTP_LENGTH, '0');
}

/**
 * Keyed with a server secret, so a database dump alone is not a list of live
 * codes: a six-digit space is too small for a plain hash to hide anything.
 * Bound to the address and purpose, so a code cannot be replayed on another row.
 */
function hashCode(purpose: string, email: string, code: string): string {
  return crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(`paisa-otp:${purpose}:${email}:${code}`)
    .digest('hex');
}

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function seconds(ms: number): number {
  return Math.max(0, Math.ceil(ms / 1000));
}

function view(doc: OtpChallengeDocument, challengeId: string): VerificationChallenge {
  const now = Date.now();
  const challenge: VerificationChallenge = {
    challengeId,
    purpose: doc.purpose as OtpPurpose,
    email: doc.email,
    codeLength: OTP_LENGTH,
    expiresIn: seconds(doc.codeExpiresAt.getTime() - now),
    resendIn: seconds(doc.lastSentAt.getTime() + OTP_RESEND_COOLDOWN_MS - now),
  };
  if (echoCodes) challenge.devCode = devCodes.get(String(doc._id));
  return challenge;
}

function enforceHourlyCap(doc: OtpChallengeDocument | null, now: number): void {
  if (!doc) return;
  const windowEnds = doc.windowStartedAt.getTime() + WINDOW_MS;
  if (now < windowEnds && doc.sentInWindow >= OTP_HOURLY_CAP) {
    const wait = seconds(windowEnds - now);
    throw ApiError.rateLimited(
      `Too many codes requested. Try again in ${Math.ceil(wait / 60)} minutes.`,
      wait,
    );
  }
}

function enforceCooldown(doc: OtpChallengeDocument | null, now: number): void {
  if (!doc) return;
  const wait = seconds(doc.lastSentAt.getTime() + OTP_RESEND_COOLDOWN_MS - now);
  if (wait > 0) {
    throw ApiError.rateLimited(`Wait ${wait} seconds before asking for another code.`, wait);
  }
}

/**
 * Generates a code onto `doc`, saves it, then emails it. If the email fails the
 * send is rolled back, so the user can press the button again straight away
 * instead of sitting out a cooldown for a code that never arrived.
 */
async function issueAndSend(doc: OtpChallengeDocument, now: number): Promise<void> {
  const code = newCode();
  const windowActive = now < doc.windowStartedAt.getTime() + WINDOW_MS;

  doc.codeHash = hashCode(doc.purpose, doc.email, code);
  doc.codeExpiresAt = new Date(now + OTP_TTL_MS);
  doc.attempts = 0;
  doc.lastSentAt = new Date(now);
  doc.sentInWindow = windowActive ? doc.sentInWindow + 1 : 1;
  if (!windowActive) doc.windowStartedAt = new Date(now);
  doc.purgeAt = new Date(now + WINDOW_MS);
  await doc.save();

  if (echoCodes) devCodes.set(String(doc._id), code);

  try {
    await sendMail(
      buildOtpEmail({
        to: doc.email,
        name: doc.name ?? undefined,
        code,
        purpose: doc.purpose as OtpPurpose,
        expiresInMinutes: OTP_TTL_MS / 60_000,
      }),
    );
  } catch (error) {
    await OtpChallengeModel.updateOne(
      { _id: doc._id },
      {
        $set: { lastSentAt: new Date(0), codeExpiresAt: new Date(now) },
        $inc: { sentInWindow: -1 },
      },
    );
    devCodes.delete(String(doc._id));
    throw error;
  }
}

/**
 * Starts (or restarts) a verification for one address and purpose.
 *
 * Asking again within the cooldown while the last code is still good does not
 * send another email. It hands out a fresh challenge id for the code already in
 * the inbox. The old id stops working, so only whoever asked last can finish,
 * and they still need the code from the inbox to do it.
 */
export async function startChallenge(input: {
  email: string;
  purpose: OtpPurpose;
  name?: string;
  userId?: Types.ObjectId;
  pending?: { name: string; passwordHash: string; currency: string };
}): Promise<VerificationChallenge> {
  const now = Date.now();
  const challengeId = crypto.randomBytes(24).toString('base64url');
  const challengeHash = hashToken(challengeId);

  let doc = await OtpChallengeModel.findOne({ email: input.email, purpose: input.purpose });

  const stillGood =
    doc !== null &&
    doc.codeExpiresAt.getTime() > now + 60_000 &&
    doc.attempts < OTP_MAX_ATTEMPTS &&
    now - doc.lastSentAt.getTime() < OTP_RESEND_COOLDOWN_MS;

  if (doc && stillGood) {
    doc.challengeHash = challengeHash;
    doc.userId = input.userId;
    doc.name = input.name;
    doc.set('pending', input.pending ?? undefined);
    await doc.save();
    return view(doc, challengeId);
  }

  enforceHourlyCap(doc, now);
  enforceCooldown(doc, now);

  if (!doc) {
    doc = new OtpChallengeModel({
      email: input.email,
      purpose: input.purpose,
      windowStartedAt: new Date(now),
      sentInWindow: 0,
    });
  }
  doc.challengeHash = challengeHash;
  doc.userId = input.userId;
  doc.name = input.name;
  doc.set('pending', input.pending ?? undefined);

  try {
    await issueAndSend(doc, now);
  } catch (error) {
    // Two requests for one address raced and the unique index caught the second.
    if ((error as { code?: number }).code === 11000) {
      throw ApiError.rateLimited('A code was just sent. Check your inbox.', 5);
    }
    throw error;
  }

  return view(doc, challengeId);
}

async function findByChallengeId(challengeId: string): Promise<OtpChallengeDocument> {
  const doc = await OtpChallengeModel.findOne({ challengeHash: hashToken(challengeId) });
  if (!doc) {
    throw ApiError.codeExpired('This verification has expired. Go back and start again.');
  }
  return doc;
}

/** "Resend code": a new code to the same inbox, under the same challenge id. */
export async function resendChallenge(challengeId: string): Promise<VerificationChallenge> {
  const now = Date.now();
  const doc = await findByChallengeId(challengeId);

  enforceCooldown(doc, now);
  enforceHourlyCap(doc, now);

  await issueAndSend(doc, now);
  return view(doc, challengeId);
}

/**
 * Checks a code and, if it is right, spends the challenge and returns it.
 *
 * Each guess is claimed with a conditional increment before it is compared, so
 * parallel requests cannot squeeze in more than `OTP_MAX_ATTEMPTS` guesses. The
 * final delete is conditional on the same code, so a code can only be spent once.
 */
export async function consumeChallenge(input: {
  challengeId: string;
  code: string;
  purposes: readonly OtpPurpose[];
  userId?: string;
}): Promise<OtpChallengeDocument> {
  const doc = await findByChallengeId(input.challengeId);

  if (!input.purposes.includes(doc.purpose as OtpPurpose)) {
    throw ApiError.codeExpired('This verification has expired. Go back and start again.');
  }
  if (input.userId && String(doc.userId) !== input.userId) {
    throw ApiError.codeExpired('This verification has expired. Go back and start again.');
  }
  if (doc.codeExpiresAt.getTime() <= Date.now()) {
    throw ApiError.codeExpired('This code has expired. Send a new one.');
  }

  const claimed = await OtpChallengeModel.findOneAndUpdate(
    { _id: doc._id, challengeHash: doc.challengeHash, attempts: { $lt: OTP_MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true },
  );
  if (!claimed) {
    throw ApiError.codeExpired('Too many wrong codes. Send a new one.');
  }

  if (!sameHash(hashCode(claimed.purpose, claimed.email, input.code), claimed.codeHash)) {
    const left = OTP_MAX_ATTEMPTS - claimed.attempts;
    if (left <= 0) throw ApiError.codeExpired('Too many wrong codes. Send a new one.');
    throw ApiError.invalidCode(
      `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
      left,
    );
  }

  const consumed = await OtpChallengeModel.findOneAndDelete({
    _id: claimed._id,
    challengeHash: claimed.challengeHash,
    codeHash: claimed.codeHash,
  });
  if (!consumed) {
    throw ApiError.codeExpired('This code was already used. Send a new one.');
  }

  devCodes.delete(String(consumed._id));
  return consumed;
}
