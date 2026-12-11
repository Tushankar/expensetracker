import { Types } from 'mongoose';

import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { ApiError } from '../../lib/ApiError';
import { fakeVerify, hashPassword, verifyPassword } from '../../lib/password';
import { withTransaction } from '../../lib/session';
import {
  durationToMs,
  hashToken,
  newTokenId,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../lib/tokens';
import { seedUserDefaults } from '../../seed/seedUser';
import { UserModel } from '../users/user.model';
import { toPublicUser, type PublicUser } from '../users/user.service';

import { RefreshTokenModel } from './refreshToken.model';
import type { LoginInput, RegisterInput, VerifyInput } from './auth.schemas';
import {
  consumeChallenge,
  resendChallenge,
  startChallenge,
  type VerificationChallenge,
} from './otp.service';

export type SessionContext = { userAgent?: string; ip?: string };

export type AuthResult = {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  /** Seconds until the access token expires, so the client can refresh early. */
  expiresIn: number;
};

/** Sign-up, and sign-in with two-step verification on, stop here until the code is entered. */
export type VerificationRequired = { verification: VerificationChallenge };

const accessTtlSeconds = Math.floor(durationToMs(env.JWT_ACCESS_TTL) / 1000);

async function issueSession(
  userId: Types.ObjectId,
  tokenVersion: number,
  context: SessionContext,
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
  const jti = newTokenId();
  const refreshToken = signRefreshToken(String(userId), jti);

  await RefreshTokenModel.create({
    userId,
    jti,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + durationToMs(env.JWT_REFRESH_TTL)),
    userAgent: context.userAgent?.slice(0, 256),
    ip: context.ip?.slice(0, 64),
  });

  return {
    accessToken: signAccessToken(String(userId), tokenVersion),
    refreshToken,
    expiresIn: accessTtlSeconds,
  };
}

/**
 * Creates the user and their default categories and accounts. Called only once
 * the address is proven, from `verify` (or, outside production, the legacy path).
 */
async function createAccount(input: {
  name: string;
  email: string;
  passwordHash: string;
  currency: string;
  emailVerifiedAt?: Date;
}) {
  if (await UserModel.exists({ email: input.email })) {
    throw ApiError.conflict('An account with this email already exists');
  }

  return withTransaction(async (session) => {
    const [created] = await UserModel.create(
      [
        {
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
          currency: input.currency,
          emailVerifiedAt: input.emailVerifiedAt,
        },
      ],
      { session, ordered: true },
    );

    if (!created) throw ApiError.internal('Could not create the account');

    // Categories and accounts are part of registering, not a follow-up step: a
    // half-seeded account would open on an empty picker with no way to recover.
    await seedUserDefaults(created._id, created.currency, session);

    return created;
  });
}

/**
 * Step one of sign-up: emails a code. No account exists until `verify` accepts
 * it, so an address typed wrong, or someone else's, never becomes an account.
 */
export async function register(
  input: RegisterInput,
  context: SessionContext,
): Promise<VerificationRequired | AuthResult> {
  const existing = await UserModel.exists({ email: input.email });
  if (existing) {
    // The email is already known to whoever is asking — they typed it — so saying
    // so is not a disclosure. It is also the only message that lets someone who
    // forgot they had an account do the right thing.
    throw ApiError.conflict('An account with this email already exists');
  }

  const passwordHash = await hashPassword(input.password);

  if (!input.supportsOtp) {
    // An app from before email codes. In production it is told to update: making
    // the account here would skip the very check sign-up now depends on. The
    // integration suites take this path in development.
    if (env.isProduction) {
      throw ApiError.upgradeRequired(
        'Update Paisa to the latest version to create an account.',
      );
    }
    const user = await createAccount({
      name: input.name,
      email: input.email,
      passwordHash,
      currency: input.currency,
    });
    const tokens = await issueSession(user._id, user.tokenVersion, context);
    return { user: toPublicUser(user), ...tokens };
  }

  const verification = await startChallenge({
    email: input.email,
    purpose: 'signup',
    name: input.name,
    pending: { name: input.name, passwordHash, currency: input.currency },
  });
  return { verification };
}

/**
 * Step two, for sign-up and for a sign-in with two-step verification: the code
 * from the inbox. On success it returns a session, exactly as login used to.
 */
export async function verify(input: VerifyInput, context: SessionContext): Promise<AuthResult> {
  const challenge = await consumeChallenge({
    challengeId: input.challengeId,
    code: input.code,
    purposes: ['signup', 'login'],
  });

  if (challenge.purpose === 'signup') {
    const pending = challenge.pending;
    if (!pending?.name || !pending.passwordHash || !pending.currency) {
      throw ApiError.codeExpired('This verification has expired. Go back and start again.');
    }
    const user = await createAccount({
      name: pending.name,
      email: challenge.email,
      passwordHash: pending.passwordHash,
      currency: pending.currency,
      emailVerifiedAt: new Date(),
    });
    const tokens = await issueSession(user._id, user.tokenVersion, context);
    return { user: toPublicUser(user), ...tokens };
  }

  const user = await UserModel.findById(challenge.userId);
  if (!user) throw ApiError.unauthorized('Account no longer exists');

  // A code that reached the inbox proves the address, whatever the account's age.
  if (!user.emailVerifiedAt) {
    user.emailVerifiedAt = new Date();
    await user.save();
  }

  const tokens = await issueSession(user._id, user.tokenVersion, context);
  return { user: toPublicUser(user), ...tokens };
}

/** "Resend code" on the code screen. */
export async function resend(challengeId: string): Promise<VerificationRequired> {
  return { verification: await resendChallenge(challengeId) };
}

export async function login(
  input: LoginInput,
  context: SessionContext,
): Promise<VerificationRequired | AuthResult> {
  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');

  if (!user) {
    // Spend the same time a real comparison would, then give the same answer a
    // wrong password gives. Otherwise the endpoint tells an attacker which of a
    // million addresses are registered, just by how fast it says no.
    await fakeVerify();
    throw ApiError.unauthorized('Email or password is incorrect');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) throw ApiError.unauthorized('Email or password is incorrect');

  // Two-step verification: the password was right, and that is only half of it.
  // Off by default, so most sign-ins go straight through below.
  if (user.twoFactorEnabled) {
    if (!input.supportsOtp) {
      throw ApiError.upgradeRequired(
        'Two-step verification is on for this account. Update Paisa to sign in.',
      );
    }
    const verification = await startChallenge({
      email: user.email,
      purpose: 'login',
      name: user.name,
      userId: user._id,
    });
    return { verification };
  }

  const tokens = await issueSession(user._id, user.tokenVersion, context);
  return { user: toPublicUser(user), ...tokens };
}

/**
 * Rotating refresh: the presented token is spent and a fresh one is issued.
 *
 * Rotation is what makes a stolen refresh token detectable. A thief and the real
 * user both end up holding a token from the same chain, whichever of them uses
 * theirs second presents one that is already revoked — and that is the signal
 * below, which kills every session the user has rather than guessing which side
 * was the attacker.
 */
export async function refresh(token: string, context: SessionContext): Promise<AuthResult> {
  const claims = verifyRefreshToken(token);
  const stored = await RefreshTokenModel.findOne({ tokenHash: hashToken(token) });

  if (!stored) throw ApiError.unauthorized('Session expired, sign in again');

  if (stored.revokedAt) {
    logger.warn(
      { userId: String(stored.userId), jti: stored.jti },
      'refresh token reuse detected — revoking all sessions',
    );
    await RefreshTokenModel.updateMany(
      { userId: stored.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    throw ApiError.unauthorized('Session ended for security, sign in again');
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    throw ApiError.unauthorized('Session expired, sign in again');
  }

  const user = await UserModel.findById(claims.sub);
  if (!user) throw ApiError.unauthorized('Account no longer exists');

  const tokens = await issueSession(user._id, user.tokenVersion, context);

  const replacementJti = verifyRefreshToken(tokens.refreshToken).jti;
  stored.revokedAt = new Date();
  stored.replacedBy = replacementJti;
  await stored.save();

  return { user: toPublicUser(user), ...tokens };
}

/** Signing out revokes one session. The other devices stay signed in. */
export async function logout(token: string): Promise<void> {
  await RefreshTokenModel.updateOne(
    { tokenHash: hashToken(token), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

/** Sign out everywhere. Also called after a password change. */
export async function revokeAllSessions(userId: Types.ObjectId | string): Promise<void> {
  await RefreshTokenModel.updateMany(
    { userId: new Types.ObjectId(String(userId)), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}
