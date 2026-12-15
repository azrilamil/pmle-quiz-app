/**
 * Builds the source of the generated service worker (dist/sw.js).
 *
 * Kept as a pure function so the worker can be unit tested by evaluating it against mock caches.
 *
 * Strategy:
 * - install: precache the app shell, every hashed asset (including the questions bank) and every
 *   service detail sheet inside waitUntil, so a finished install really means "works offline".
 *   Detail sheets are fetched in small batches and individual failures never fail the install.
 * - update: a new worker waits until the page asks it to take over (SKIP_WAITING message), so an
 *   open page never loses the lazy chunks it still needs. The first install activates at once.
 * - activate: delete older pmle-vault caches, then claim clients.
 * - fetch: navigations are network first with a short timeout and fall back to the cached shell;
 *   hashed /assets/ files are cache first (they never change); everything else same origin is
 *   stale while revalidate; Google Fonts are cached at runtime so the offline UI looks the same.
 */
export interface ServiceWorkerSourceOptions {
  version: string;
  coreAssets: string[];
  detailAssets: string[];
  navigationTimeoutMs?: number;
}

export const SW_CACHE_PREFIX = 'pmle-vault-';
export const SW_FONT_CACHE = 'pmle-fonts-v1';

export function buildServiceWorkerSource({
  version,
  coreAssets,
  detailAssets,
  navigationTimeoutMs = 3500,
}: ServiceWorkerSourceOptions): string {
  return `/* Auto-generated service worker. Do not edit by hand. */
const CACHE_NAME = ${JSON.stringify(SW_CACHE_PREFIX + version)};
const FONT_CACHE = ${JSON.stringify(SW_FONT_CACHE)};
const CORE_ASSETS = ${JSON.stringify(coreAssets)};
const DETAIL_ASSETS = ${JSON.stringify(detailAssets)};
const DETAIL_BATCH_SIZE = 20;
const NAVIGATION_TIMEOUT_MS = ${Number(navigationTimeoutMs)};
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

async function precacheDetails(cache) {
  for (let i = 0; i < DETAIL_ASSETS.length; i += DETAIL_BATCH_SIZE) {
    const batch = DETAIL_ASSETS.slice(i, i + DETAIL_BATCH_SIZE);
    await Promise.all(batch.map(async (url) => {
      try {
        const response = await fetch(new Request(url, { cache: 'reload' }));
        if (response && response.ok) await cache.put(url, response);
      } catch (err) {
        // A missing sheet is fetched again at runtime, it must not fail the install.
      }
    }));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS.map((url) => new Request(url, { cache: 'reload' })));
    await precacheDetails(cache);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(${JSON.stringify(SW_CACHE_PREFIX)}) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function cachedShell() {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match('/index.html')) || (await cache.match('/')) || (await caches.match('/index.html'));
}

async function networkFirstNavigation(request) {
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), NAVIGATION_TIMEOUT_MS); });
  const network = fetch(request).then((response) => response, () => null);
  const winner = await Promise.race([network, timeout]);
  clearTimeout(timer);
  if (winner) return winner;
  const shell = await cachedShell();
  if (shell) return shell;
  const late = await network;
  return late || Response.error();
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = (await cache.match(request)) || (await caches.match(request));
  if (cached) return cached;
  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) {
    try { await cache.put(request, response.clone()); } catch (err) { /* quota, ignore */ }
  }
  return response;
}

async function staleWhileRevalidate(event) {
  const request = event.request;
  const cache = await caches.open(CACHE_NAME);
  const cached = (await cache.match(request)) || (await caches.match(request));
  const refresh = fetch(request).then(async (response) => {
    if (response && response.ok) {
      try { await cache.put(request, response.clone()); } catch (err) { /* quota, ignore */ }
    }
    return response;
  }, () => null);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  const response = await refresh;
  return response || Response.error();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(request, FONT_CACHE));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/version.json' || url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, CACHE_NAME));
    return;
  }
  event.respondWith(staleWhileRevalidate(event));
});
`;
}
