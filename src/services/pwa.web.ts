/**
 * The web build's half of `pwa.ts`. See there for what each function is for.
 */
import { useInstallStore } from '@/store/installStore';

import type { InstallContext, InstallOutcome, WebSurface } from './pwa';

export type { InstallContext, InstallOutcome, WebSurface } from './pwa';

export function registerServiceWorker(): void {
  // Never in development: a worker serving cached bundles would hide every
  // edit behind a stale copy of the app.
  if (__DEV__) return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  // Browsers only allow workers on https:// and on localhost.
  if (!window.isSecureContext) return;

  const register = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // An app without offline support is still the whole app.
    });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/**
 * How long the mark stays up, counted from the tap that launched the app.
 *
 * A warm launch can be ready in ~200ms, and a logo that flashes for one frame
 * reads as a glitch rather than a launch. Past this point the splash leaves as
 * soon as the app can draw; it never adds a wait to a slow start.
 */
const SPLASH_MIN_VISIBLE_MS = 700;
/** Matches the longest animation under `#paisa-splash.is-leaving` in index.html. */
const SPLASH_EXIT_MS = 520;
/** When the app beneath is fully revealed, as a `performance.now()` time. */
let revealAt: number | null = null;
let splashState: 'up' | 'leaving' | 'gone' = 'up';

const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);

export function hideWebSplash(): void {
  if (typeof document === 'undefined' || splashState !== 'up') return;
  const splash = document.getElementById('paisa-splash');
  if (!splash) {
    splashState = 'gone';
    return;
  }
  splashState = 'leaving';

  const hold = Math.max(0, SPLASH_MIN_VISIBLE_MS - now());
  revealAt = now() + hold + SPLASH_EXIT_MS * 0.55;

  window.setTimeout(() => {
    const root = document.getElementById('root');
    splash.classList.add('is-leaving');
    root?.classList.add('paisa-launch');
    window.setTimeout(() => {
      splash.remove();
      root?.classList.remove('paisa-launch');
      splashState = 'gone';
      if (pendingThemeColor) applyThemeColor(pendingThemeColor);
      pendingThemeColor = null;
    }, SPLASH_EXIT_MS + 80);
  }, hold);
}

/**
 * Milliseconds until the launch splash has cleared enough to see the app, so a
 * first screen's entrance plays where it can be watched instead of behind the
 * splash. Zero once the app has been on screen.
 */
export function launchRevealDelay(): number {
  if (splashState === 'gone') return 0;
  if (revealAt === null) {
    // Asked during the very first render, before the splash has been told to
    // go: estimate from the minimum hold.
    return Math.max(0, SPLASH_MIN_VISIBLE_MS - now()) + SPLASH_EXIT_MS * 0.55;
  }
  return Math.max(0, revealAt - now());
}

/** A theme colour asked for while the (always dark) splash is still up. */
let pendingThemeColor: string | null = null;

export function setBrowserThemeColor(color: string): void {
  if (typeof document === 'undefined') return;
  // Held until the splash has gone: a light status bar over the dark splash
  // is exactly the flicker the launch is meant not to have.
  if (splashState !== 'gone' && document.getElementById('paisa-splash')) {
    pendingThemeColor = color;
    return;
  }
  applyThemeColor(color);
}

function applyThemeColor(color: string): void {
  // index.html ships a dark tag for the launch. Once the app knows its theme,
  // which may be a manual override of the system scheme, this replaces it.
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = color;
  document.head.appendChild(meta);
}

// ------------------------------------------------------------------ detection

const media = (query: string): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;

const userAgent = (): string => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '');

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    media('(display-mode: standalone)') ||
    media('(display-mode: fullscreen)') ||
    media('(display-mode: minimal-ui)') ||
    // iOS Safari's own flag for a home-screen launch.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (/iPhone|iPad|iPod/i.test(userAgent())) return true;
  // iPadOS asks for desktop sites by default and then calls itself a Mac. A
  // Mac has no touch screen; an iPad reports several touch points.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

function isAndroid(): boolean {
  return /Android/i.test(userAgent());
}

/**
 * Phone or tablet → the app. Desktop or laptop → the QR page.
 *
 * Several independent signals, because each one alone gets some device wrong:
 *
 *   - Installed (standalone) launches are always the app. A phone or tablet in
 *     a browser tab gets the install screen instead, never the app.
 *   - iOS / iPadOS and Android, from the user agent, with the iPad-as-Mac case
 *     caught by its touch points.
 *   - `navigator.userAgentData.mobile`, where the browser provides it.
 *   - The *primary* input: a finger (`pointer: coarse`, `hover: none`) means a
 *     handheld device even with a desktop-style user agent ("request desktop
 *     site"). A touchscreen laptop still has a mouse as its primary pointer and
 *     hover, so it stays on the desktop page.
 *   - The physical screen size, which a desktop user resizing the window does not
 *     change (so a narrow desktop window does not get the app).
 */
export function detectWebSurface(): WebSurface {
  if (typeof window === 'undefined') return 'app';

  if (__DEV__) {
    // Development only: ?view=desktop, ?view=install or ?view=app to look at
    // any surface from any device.
    const forced = new URLSearchParams(window.location.search).get('view');
    if (forced === 'desktop' || forced === 'install' || forced === 'app') return forced;
  }

  // Launched from the home screen: the app, and only here.
  if (isStandalone()) return 'app';
  if (!isHandheld()) return 'desktop';
  // A phone or tablet in a browser tab: Paisa is an app, so the tab only
  // explains how to install it. A handheld whose system we cannot name (no
  // install steps to give) gets the app rather than a dead end.
  return getInstallContext() ? 'install' : 'app';
}

function isHandheld(): boolean {
  if (isIOS() || isAndroid()) return true;

  const uaDataMobile = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile === true;
  const uaMobile = /Mobile|Silk|Kindle|Opera Mini|IEMobile|BlackBerry|webOS/i.test(userAgent());
  const fingerFirst = media('(pointer: coarse)') && media('(hover: none)');
  const shortSide = Math.min(window.screen?.width ?? 0, window.screen?.height ?? 0);
  const handheldScreen = shortSide > 0 && shortSide <= 1024;

  if (uaDataMobile) return true;
  if (uaMobile && (fingerFirst || handheldScreen || navigator.maxTouchPoints > 0)) return true;
  return fingerFirst && handheldScreen;
}

export function getInstallContext(): InstallContext | null {
  if (typeof window === 'undefined' || isStandalone()) return null;
  if (isIOS()) {
    const browser = iosBrowser(userAgent());
    // Since iOS 16.4, Chrome, Edge, Firefox and other full browsers can add
    // web apps to the Home Screen from their own Share menu; before that only
    // Safari could. Apps' built-in browsers never can.
    const canAddHere = browser === 'safari' || (browser !== 'inapp' && iosAtLeast(16, 4));
    return { platform: 'ios', browser, canAddHere };
  }
  if (isAndroid()) return { platform: 'android', browser: 'other', canAddHere: true };
  return null;
}

function iosBrowser(ua: string): InstallContext['browser'] {
  // Apps' own browsers first: some of them also carry a browser's token.
  if (/FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|Line\/|Snapchat|Twitter|BytedanceWebview|musical_ly|Pinterest|GSA\//i.test(ua)) {
    return 'inapp';
  }
  if (/CriOS/i.test(ua)) return 'chrome';
  if (/EdgiOS/i.test(ua)) return 'edge';
  if (/FxiOS/i.test(ua)) return 'firefox';
  // Every iOS browser says "Safari"; only real Safari also says "Version/"
  // and none of the other browsers' tokens (Opera, Yandex, DuckDuckGo…).
  if (/Version\/[\d.]+.*Safari/i.test(ua) && !/OPiOS|OPT\/|YaBrowser|DuckDuckGo|Brave/i.test(ua)) return 'safari';
  return 'other';
}

/** iOS version from the user agent ("OS 17_4 like Mac OS X", or Safari's "Version/17.4" on iPad). */
function iosAtLeast(major: number, minor: number): boolean {
  const ua = userAgent();
  const m = ua.match(/OS (\d+)[_.](\d+)/) ?? ua.match(/Version\/(\d+)\.(\d+)/);
  if (!m) return true; // unknown: assume a current iPhone rather than block anyone
  const [maj, min] = [Number(m[1]), Number(m[2])];
  return maj > major || (maj === major && min >= minor);
}

// ------------------------------------------------------------------- install

/** Chromium's install prompt event. Not in the DOM typings. */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let watching = false;

export function watchInstallability(): void {
  if (watching || typeof window === 'undefined') return;
  watching = true;

  // Chrome, Edge and Samsung Internet fire this when the app qualifies to be
  // installed. Holding on to it (and stopping the browser's own mini banner)
  // is what lets the "Install Paisa" button open the real install dialog later.
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    useInstallStore.getState().setCanPrompt(true);
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    useInstallStore.getState().markInstalled();
  });
}

export async function promptInstall(): Promise<InstallOutcome> {
  const event = deferredPrompt;
  if (!event) return 'unavailable';
  // A prompt can be shown once. Chrome fires a fresh event if it is allowed to
  // ask again later.
  deferredPrompt = null;
  useInstallStore.getState().setCanPrompt(false);
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice.outcome;
  } catch {
    return 'unavailable';
  }
}
