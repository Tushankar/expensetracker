/**
 * Browser-only hooks into the installable web build.
 *
 * This file is what iOS and Android bundle: every function is a no-op there.
 * The real implementations live in `pwa.web.ts`, which Metro picks for the web
 * build, so nothing in here can reach `window` or `document` on a phone.
 */

/**
 * What a browser visit gets: the app (installed, home-screen launches), the
 * install screen (a phone or tablet in a browser tab), or the desktop QR page.
 */
export type WebSurface = 'app' | 'install' | 'desktop';

/** Which install steps apply, or null when none do (native, installed, desktop). */
export type InstallContext = {
  platform: 'ios' | 'android';
  /** iOS only installs from Safari's share sheet (other browsers vary). */
  inSafari: boolean;
};

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

/** Registers `/sw.js` (offline page, cached build files). Web production only. */
export function registerServiceWorker(): void {}

/** Fades out the HTML splash in `public/index.html` once the app can draw. */
export function hideWebSplash(): void {}

/** Keeps the browser / standalone-window chrome the same colour as the app. */
export function setBrowserThemeColor(_color: string): void {}

/** Launched from the home screen (standalone display mode). */
export function isStandalone(): boolean {
  return false;
}

/** The native apps are always the app. */
export function detectWebSurface(): WebSurface {
  return 'app';
}

export function getInstallContext(): InstallContext | null {
  return null;
}

/** Starts listening for the browser's install events. Call once, early. */
export function watchInstallability(): void {}

/** Shows the browser's own install dialog, when it has offered one. */
export async function promptInstall(): Promise<InstallOutcome> {
  return 'unavailable';
}
