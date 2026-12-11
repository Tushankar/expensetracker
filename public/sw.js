/*
 * Paisa service worker.
 *
 * Deliberately small, because an over-eager service worker is the usual reason
 * a PWA stops picking up new releases:
 *
 *   - Pages (navigations) are always fetched from the network, so a deploy is
 *     live on the next launch. Only when the network fails does the worker step
 *     in, with offline.html.
 *   - Build output under /_expo/static/ and /assets/ has a content hash in its
 *     name and never changes, so it is served cache-first. That makes repeat
 *     launches fast and costs nothing in freshness.
 *   - Nothing cross-origin is touched. API calls go to expense.tushankar.online
 *     and are never cached here: balances must never come from a stale copy.
 *
 * Bump VERSION to throw every cache away on the next activation.
 */
const VERSION = 'v2';
const SHELL_CACHE = `paisa-shell-${VERSION}`;
const STATIC_CACHE = `paisa-static-${VERSION}`;
const STATIC_LIMIT = 80;

const SHELL_FILES = [
  '/offline.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith('paisa-') && key !== SHELL_CACHE && key !== STATIC_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isImmutableAsset(url) {
  return url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/');
}

async function trimCache(name, limit) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  // Oldest first: Cache.keys() returns entries in insertion order.
  for (let i = 0; i < keys.length - limit; i += 1) {
    await cache.delete(keys[i]);
  }
}

async function networkFirstPage(request) {
  try {
    return await fetch(request);
  } catch {
    const offline = await caches.match('/offline.html');
    return offline || Response.error();
  }
}

async function cacheFirstAsset(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.put(request, copy))
      .then(() => trimCache(STATIC_CACHE, STATIC_LIMIT))
      .catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
    return;
  }

  if (isImmutableAsset(url)) {
    event.respondWith(cacheFirstAsset(request));
    return;
  }

  if (SHELL_FILES.includes(url.pathname)) {
    // Fresh when online, cached copy when not.
    event.respondWith(fetch(request).catch(() => caches.match(request)));
  }
});
