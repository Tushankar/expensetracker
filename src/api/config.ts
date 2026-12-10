/** The production API. Every build talks to this unless told otherwise. */
const PRODUCTION_API_URL = 'https://expense.tushankar.online/api/v1';

/**
 * Where the API lives.
 *
 * Always the production server. `EXPO_PUBLIC_API_URL` can still point a build
 * somewhere else — the end-to-end suite uses it to run against a test server —
 * but nothing falls back to a local machine any more.
 */
function resolveBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  return (explicit || PRODUCTION_API_URL).replace(/\/+$/, '');
}

export const API_BASE_URL = resolveBaseUrl();

/**
 * A request that has not answered in this long is treated as a network failure.
 *
 * Without it a request against an unreachable host can sit pending until the OS
 * gives up, which on Android is well over a minute of spinner with no way out.
 */
export const REQUEST_TIMEOUT_MS = 15_000;
