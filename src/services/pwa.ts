/**
 * Browser-only hooks into the installable web build.
 *
 * This file is what iOS and Android bundle: every function is a no-op there.
 * The real implementations live in `pwa.web.ts`, which Metro picks for the web
 * build, so nothing in here can reach `window` or `document` on a phone.
 */

/** Registers `/sw.js` (offline page, cached build files). Web production only. */
export function registerServiceWorker(): void {}

/** Fades out the HTML splash in `public/index.html` once the app can draw. */
export function hideWebSplash(): void {}

/** Keeps the browser / standalone-window chrome the same colour as the app. */
export function setBrowserThemeColor(_color: string): void {}
