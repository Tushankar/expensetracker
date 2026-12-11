import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const OTP_PURPOSES = ['signup', 'login', 'enable_2fa'] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

/**
 * One live emailed code per (email, purpose).
 *
 * Keeping a single document per pair, rather than one per send, is what lets the
 * resend cooldown and the hourly cap work: they are counters on this row. A new
 * sign-up or sign-in attempt for the same address reuses the row.
 *
 * Neither the code nor the challenge id is stored. The code is an HMAC (see
 * `otp.service`), and the challenge id, which the client holds, is a SHA-256.
 */
const otpChallengeSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    purpose: { type: String, required: true, enum: OTP_PURPOSES },
    /** The account, for login and enable_2fa. Empty for signup: none exists yet. */
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    /** First name for the email greeting. Not secret, and saves a lookup on resend. */
    name: { type: String, maxlength: 80 },

    /** SHA-256 of the opaque id handed to the client. */
    challengeHash: { type: String, required: true },
    /** HMAC of the code, keyed by a server secret. */
    codeHash: { type: String, required: true },
    codeExpiresAt: { type: Date, required: true },
    /** Wrong guesses against the current code. Reset only when a new code is sent. */
    attempts: { type: Number, required: true, default: 0 },

    lastSentAt: { type: Date, required: true },
    /** Sends since `windowStartedAt`, for the hourly cap. */
    sentInWindow: { type: Number, required: true, default: 0 },
    windowStartedAt: { type: Date, required: true },

    /**
     * What a sign-up becomes once the code is right. The account is not created
     * until then, so an unverified address never occupies a real user row.
     */
    pending: {
      name: { type: String, maxlength: 80 },
      passwordHash: { type: String },
      currency: { type: String, maxlength: 3 },
    },

    /** Mongo removes the row after this. Kept past the code's expiry for the hourly cap. */
    purgeAt: { type: Date, required: true },
  },
  { timestamps: true },
);

otpChallengeSchema.index({ email: 1, purpose: 1 }, { unique: true });
otpChallengeSchema.index({ challengeHash: 1 }, { unique: true });
otpChallengeSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export type OtpChallenge = InferSchemaType<typeof otpChallengeSchema>;
export type OtpChallengeDocument = HydratedDocument<OtpChallenge>;

export const OtpChallengeModel = model('OtpChallenge', otpChallengeSchema);

/**
 * Builds this collection's indexes, in every environment.
 *
 * Production runs with `autoIndex` off and the other collections' indexes were
 * created by hand. This one is new and tiny, and its unique index is what stops
 * two racing sign-ups for one address from both holding a live code, so it is
 * created at boot instead. `createIndexes` only adds missing indexes; it never
 * drops or rebuilds one.
 */
export async function ensureOtpIndexes(): Promise<void> {
  await OtpChallengeModel.createIndexes();
}
