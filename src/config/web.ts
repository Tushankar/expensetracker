/**
 * The public address of the web app.
 *
 * The desktop QR code points here, and so do shared links. `EXPO_PUBLIC_WEB_URL`
 * overrides it at build time (a staging host, say); it is inlined into the
 * bundle like every other `EXPO_PUBLIC_*` value, so rebuild after changing it.
 */
export const WEB_APP_URL = (process.env.EXPO_PUBLIC_WEB_URL?.trim() || 'https://app.tushankar.online').replace(
  /\/+$/,
  '',
);

/** `app.tushankar.online`: the address as a person would type it. */
export const WEB_APP_HOST = WEB_APP_URL.replace(/^https?:\/\//, '');
