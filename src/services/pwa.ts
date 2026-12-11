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
  /**
   * The browser showing the page, for browser-specific steps. iOS only;
   * Android is always 'other' (its browsers share one install flow).
   * 'inapp' is an app's built-in browser (Instagram, Facebook…).
   */
  browser: 'safari' | 'chrome' | 'edge' | 'firefox' | 'inapp' | 'other';
  /**
   * Whether this browser can add Paisa to the Home Screen at all. False on iOS
   * for in-app browsers, and for any browser but Safari before iOS 16.4.
   */
  canAddHere: boolean;
};

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

/** Registers `/sw.js` (offline page, cached build files). Web production only. */
export function registerServiceWorker(): void {}

/** Plays out the HTML splash in `public/index.html` once the app can draw. */
export function hideWebSplash(): void {}

/** Milliseconds until the web launch splash has cleared. Always 0 on native. */
export function launchRevealDelay(): number {
  return 0;
}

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
