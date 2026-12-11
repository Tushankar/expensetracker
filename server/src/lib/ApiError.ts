/**
 * Machine-readable failure codes. The mobile client branches on these, never on
 * the human-readable message, so a copy change can never break a client.
 */
export const ErrorCode = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  /**
   * A feature this build can do but this deployment is not set up for — no Groq
   * key, no Cloudinary credentials. Distinct from INTERNAL because the app should
   * explain it rather than apologise for it: "receipts are not configured" is a
   * different sentence from "something went wrong", and retrying will not help.
   */
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  /** An emailed code that does not match. The same code can be retried. */
  INVALID_CODE: 'INVALID_CODE',
  /**
   * The verification is over: the code expired, was used, or took too many wrong
   * guesses. The client offers to send a new code instead of clearing the field.
   */
  CODE_EXPIRED: 'CODE_EXPIRED',
  /** An installed app too old for this request, e.g. one that cannot show a code screen. */
  UPGRADE_REQUIRED: 'UPGRADE_REQUIRED',
  INTERNAL: 'INTERNAL',
} as const;

export type ErrorCodeName = (typeof ErrorCode)[keyof typeof ErrorCode];

export type FieldIssue = { field: string; message: string };

/**
 * Every failure the API produces on purpose. Anything thrown that is *not* an
 * ApiError is a bug, and the error handler treats it as one: 500, no detail
 * leaked, logged at error level.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCodeName;
  readonly issues?: FieldIssue[];
  /** Extra machine-readable context, e.g. the id that was not found. */
  readonly meta?: Record<string, unknown>;

  constructor(
    status: number,
    code: ErrorCodeName,
    message: string,
    options: { issues?: FieldIssue[]; meta?: Record<string, unknown>; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.issues = options.issues;
    this.meta = options.meta;
    Error.captureStackTrace?.(this, ApiError);
  }

  static badRequest(message: string, issues?: FieldIssue[]) {
    return new ApiError(400, ErrorCode.VALIDATION_ERROR, message, { issues });
  }

  static unauthorized(message = 'Sign in to continue') {
    return new ApiError(401, ErrorCode.UNAUTHORIZED, message);
  }

  /** 401 with a code the client uses as its cue to refresh and retry once. */
  static tokenExpired(message = 'Access token expired') {
    return new ApiError(401, ErrorCode.TOKEN_EXPIRED, message);
  }

  static forbidden(message = 'You do not have access to this') {
    return new ApiError(403, ErrorCode.FORBIDDEN, message);
  }

  static notFound(message = 'Not found', meta?: Record<string, unknown>) {
    return new ApiError(404, ErrorCode.NOT_FOUND, message, { meta });
  }

  static conflict(message: string, meta?: Record<string, unknown>) {
    return new ApiError(409, ErrorCode.CONFLICT, message, { meta });
  }

  static serviceUnavailable(message: string, meta?: Record<string, unknown>) {
    return new ApiError(503, ErrorCode.SERVICE_UNAVAILABLE, message, { meta });
  }

  static rateLimited(message: string, retryAfterSeconds?: number) {
    return new ApiError(429, ErrorCode.RATE_LIMITED, message, {
      meta: retryAfterSeconds === undefined ? undefined : { retryAfter: retryAfterSeconds },
    });
  }

  static invalidCode(message: string, attemptsLeft: number) {
    return new ApiError(400, ErrorCode.INVALID_CODE, message, { meta: { attemptsLeft } });
  }

  static codeExpired(message: string) {
    return new ApiError(410, ErrorCode.CODE_EXPIRED, message);
  }

  static upgradeRequired(message: string) {
    return new ApiError(426, ErrorCode.UPGRADE_REQUIRED, message);
  }

  static internal(message = 'Something went wrong', cause?: unknown) {
    return new ApiError(500, ErrorCode.INTERNAL, message, { cause });
  }
}
