/**
 * The web build's haptics. Same four functions as `haptics.ts`, which is what
 * iOS and Android bundle; Metro picks this file for the web.
 *
 * Browsers expose two different routes to the vibration motor, and neither is
 * the one the native apps use:
 *
 *   - Android (Chrome, Edge, Samsung Internet): the Vibration API. Patterns are
 *     in milliseconds; anything under ~8ms is too short for most motors to spin
 *     up, so the "light" tick is a little longer than its native equivalent.
 *
 *   - iPhone (Safari and home-screen apps, iOS 18+): Safari has no Vibration
 *     API, but it plays the system selection tick when an
 *     `<input type="checkbox" switch>` is toggled. Clicking a hidden one is the
 *     only way a web page can reach the Taptic Engine. It has to happen inside a
 *     user gesture, which every press handler in the app is (react-native-web
 *     fires `onPress` from the browser's `click`). Calls made later, after a
 *     network request settles, are simply silent on iPhone.
 *
 * Every call is fire-and-forget and can never throw into a press handler.
 */

type VibratingNavigator = Navigator & { vibrate?: (pattern: number | number[]) => boolean };

const hasWindow = typeof window !== 'undefined' && typeof document !== 'undefined';

const canVibrate =
  hasWindow && typeof (navigator as VibratingNavigator).vibrate === 'function';

function detectIOS(): boolean {
  if (!hasWindow) return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS reports itself as a Mac; a Mac has no touch points.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

const isIOS = detectIOS();

let lastFired = 0;
/** Two ticks closer than this feel like a buzz, not two taps. */
const MIN_GAP_MS = 35;

let switchLabel: HTMLLabelElement | null = null;

/** One hidden switch, created on first use and reused, so taps do not churn the DOM. */
function iosSwitch(): HTMLLabelElement | null {
  if (!hasWindow) return null;
  if (switchLabel && switchLabel.isConnected) return switchLabel;

  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText =
    'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  switchLabel = label;
  return label;
}

function iosTick() {
  iosSwitch()?.click();
}

function fire(androidPattern: number | number[], iosTicks: number) {
  if (!hasWindow) return;
  const now = Date.now();
  if (now - lastFired < MIN_GAP_MS) return;
  lastFired = now;

  try {
    if (canVibrate && !isIOS) {
      (navigator as VibratingNavigator).vibrate?.(androidPattern);
      return;
    }
    if (isIOS) {
      iosTick();
      // A second tick reads as "done" / "no". It lands outside the original
      // gesture, so on some iOS versions only the first one plays; that still
      // leaves the press acknowledged.
      for (let i = 1; i < iosTicks; i += 1) {
        window.setTimeout(iosTick, 90 * i);
      }
    }
  } catch {
    // A browser that refuses is not an error worth surfacing.
  }
}

/** Light tick. Buttons, tab changes, sheet handles. */
export function tapFeedback() {
  fire(10, 1);
}

/** Slightly heavier. Reserved for the primary add action. */
export function mediumFeedback() {
  fire(18, 1);
}

export function successFeedback() {
  fire([12, 70, 18], 2);
}

export function errorFeedback() {
  fire([24, 60, 24, 60, 32], 3);
}
