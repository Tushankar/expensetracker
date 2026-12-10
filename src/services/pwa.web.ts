/**
 * The web build's half of `pwa.ts`. See there for what each function is for.
 */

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

export function hideWebSplash(): void {
  if (typeof document === 'undefined') return;
  const splash = document.getElementById('paisa-splash');
  if (!splash) return;
  splash.classList.add('is-hidden');
  window.setTimeout(() => splash.remove(), 250);
}

export function setBrowserThemeColor(color: string): void {
  if (typeof document === 'undefined') return;
  // index.html ships one tag per colour scheme for the first paint. Once the
  // app knows its theme, which may be a manual override of the system scheme,
  // a single unconditional tag replaces them.
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = color;
  document.head.appendChild(meta);
}
