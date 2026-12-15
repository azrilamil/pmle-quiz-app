import { describe, it, expect, vi } from 'vitest';
import { buildServiceWorkerSource, SW_FONT_CACHE } from '../pwa/serviceWorkerSource';

const ORIGIN = 'https://pmle.example';
const keyOf = (input: unknown) => {
  const url = typeof input === 'string' ? input : (input as { url: string }).url;
  return url.startsWith(ORIGIN) ? url.slice(ORIGIN.length) : url;
};

class FakeRequest {
  url: string; cache?: string; mode?: string; method = 'GET';
  constructor(url: string, init: { cache?: string; mode?: string } = {}) {
    this.url = url; this.cache = init.cache; this.mode = init.mode;
  }
}
class FakeResponse {
  ok: boolean; status: number; type: string; body: string;
  constructor(body: string, status = 200, type = 'basic') { this.body = body; this.status = status; this.ok = status >= 200 && status < 300; this.type = type; }
  clone() { return this; }
  static error() { return new FakeResponse('', 0, 'error'); }
}

type Listener = (event: unknown) => void;

function loadWorker(opts: { network: (key: string) => Promise<FakeResponse>; timeoutMs?: number; details?: string[] }) {
  const stores = new Map<string, Map<string, FakeResponse>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      match: async (req: unknown) => store.get(keyOf(req)),
      put: async (req: unknown, res: FakeResponse) => { store.set(keyOf(req), res); },
      addAll: async (reqs: unknown[]) => {
        for (const req of reqs) {
          const res = await opts.network(keyOf(req));
          if (!res.ok) throw new Error(`addAll failed for ${keyOf(req)}`);
          store.set(keyOf(req), res);
        }
      },
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (req: unknown) => {
      for (const store of stores.values()) { const hit = store.get(keyOf(req)); if (hit) return hit; }
      return undefined;
    },
  };
  const fetchMock = vi.fn((req: unknown) => opts.network(keyOf(req)));
  const listeners: Record<string, Listener[]> = {};
  const self = {
    location: { origin: ORIGIN },
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined) },
    addEventListener: (type: string, fn: Listener) => { (listeners[type] ||= []).push(fn); },
  };
  const source = buildServiceWorkerSource({
    version: '123',
    coreAssets: ['/', '/index.html', '/manifest.webmanifest', '/assets/index-abc.js'],
    detailAssets: opts.details ?? ['/data/details/a.json', '/data/details/b.json'],
    navigationTimeoutMs: opts.timeoutMs ?? 50,
  });
  new Function('self', 'caches', 'fetch', 'Request', 'Response', source)(self, caches, fetchMock, FakeRequest, FakeResponse);

  const dispatch = async (type: string, extra: Record<string, unknown> = {}) => {
    const waits: Promise<unknown>[] = [];
    let response: Promise<unknown> | undefined;
    const event = { ...extra, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<unknown>) => { response = p; } };
    for (const fn of listeners[type] || []) fn(event);
    const result = response ? await response : undefined;
    await Promise.all(waits);
    return { responded: Boolean(response), result: result as FakeResponse | undefined };
  };
  const fetchEvent = (path: string, mode = 'cors') => dispatch('fetch', { request: new FakeRequest(path.startsWith('http') ? path : ORIGIN + path, { mode }) });
  return { stores, self, fetchMock, dispatch, fetchEvent };
}

const okNetwork = async (key: string) => new FakeResponse(`net:${key}`);
const offline = async () => { throw new TypeError('Failed to fetch'); };

describe('generated service worker', () => {
  it('install waits until the shell, assets and every detail sheet are cached, and does not force activation', async () => {
    const sw = loadWorker({ network: okNetwork });
    await sw.dispatch('install');
    const cache = sw.stores.get('pmle-vault-123')!;
    expect([...cache.keys()].sort()).toEqual(['/', '/assets/index-abc.js', '/data/details/a.json', '/data/details/b.json', '/index.html', '/manifest.webmanifest']);
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
  });

  it('a failing detail sheet does not fail the install', async () => {
    const sw = loadWorker({ network: async (key) => (key.endsWith('b.json') ? new FakeResponse('', 404) : new FakeResponse(key)) });
    await expect(sw.dispatch('install')).resolves.toBeDefined();
    const cache = sw.stores.get('pmle-vault-123')!;
    expect(cache.has('/data/details/a.json')).toBe(true);
    expect(cache.has('/data/details/b.json')).toBe(false);
  });

  it('takes over only when the page sends SKIP_WAITING', async () => {
    const sw = loadWorker({ network: okNetwork });
    await sw.dispatch('message', { data: { type: 'OTHER' } });
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
    await sw.dispatch('message', { data: { type: 'SKIP_WAITING' } });
    expect(sw.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('activate deletes older app caches, keeps the font cache and claims clients', async () => {
    const sw = loadWorker({ network: okNetwork });
    sw.stores.set('pmle-vault-old', new Map());
    sw.stores.set(SW_FONT_CACHE, new Map());
    await sw.dispatch('install');
    await sw.dispatch('activate');
    expect([...sw.stores.keys()].sort()).toEqual([SW_FONT_CACHE, 'pmle-vault-123'].sort());
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });

  it('serves hashed assets from the cache without touching the network', async () => {
    const sw = loadWorker({ network: okNetwork });
    await sw.dispatch('install');
    sw.fetchMock.mockClear();
    const { result } = await sw.fetchEvent('/assets/index-abc.js');
    expect(result?.body).toBe('net:/assets/index-abc.js');
    expect(sw.fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the cached shell for navigations when offline or when the network hangs', async () => {
    let mode: 'online' | 'offline' | 'hang' = 'online';
    const sw = loadWorker({
      network: (key) => (mode === 'online' ? okNetwork(key) : mode === 'offline' ? offline() : new Promise<FakeResponse>(() => {})),
      timeoutMs: 20,
    });
    await sw.dispatch('install');
    mode = 'offline';
    expect((await sw.fetchEvent('/', 'navigate')).result?.body).toBe('net:/index.html');
    mode = 'hang';
    expect((await sw.fetchEvent('/', 'navigate')).result?.body).toBe('net:/index.html');
    mode = 'online';
    const fresh = await sw.fetchEvent('/services', 'navigate');
    expect(fresh.result?.body).toBe('net:/services');
  });

  it('serves detail sheets offline from the cache and refreshes them when online', async () => {
    let online = true;
    const sw = loadWorker({ network: (key) => (online ? okNetwork(key) : offline()) });
    await sw.dispatch('install');
    online = false;
    expect((await sw.fetchEvent('/data/details/a.json')).result?.body).toBe('net:/data/details/a.json');
    online = true;
    sw.fetchMock.mockClear();
    await sw.fetchEvent('/data/details/a.json');
    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ignores version.json, sw.js, other origins and non GET requests, but caches Google Fonts', async () => {
    const sw = loadWorker({ network: okNetwork });
    expect((await sw.fetchEvent('/version.json')).responded).toBe(false);
    expect((await sw.fetchEvent('/sw.js')).responded).toBe(false);
    expect((await sw.fetchEvent('https://convex.example/api')).responded).toBe(false);
    const post = new FakeRequest(`${ORIGIN}/x`); post.method = 'POST';
    expect((await sw.dispatch('fetch', { request: post })).responded).toBe(false);
    const font = await sw.fetchEvent('https://fonts.gstatic.com/s/outfit.woff2');
    expect(font.responded).toBe(true);
    expect(sw.stores.get(SW_FONT_CACHE)?.has('https://fonts.gstatic.com/s/outfit.woff2')).toBe(true);
  });
});
