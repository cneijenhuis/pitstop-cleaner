import { describe, expect, it, vi } from 'vitest';
import { CACHE_PREFIX, TAKE_OVER, buildServiceWorker } from './sw-source.ts';

const BASE = 'https://player.test/pitstop-cleaner/';
const FILES = ['index.html', 'sounds.html', 'assets/index-1a.js', 'icons/icon-192.png'];
const at = (url: string) => new URL(url, BASE).href;

/** Runs the worker against caches and a network made of maps. */
function boot(cacheName = `${CACHE_PREFIX}new`, stores = new Map<string, Map<string, string>>()) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const network = new Map<string, string>();
  const asked: string[] = [];
  let online = true;
  const fetch = async (request: string | { url: string }) => {
    const url = at(typeof request === 'string' ? request : request.url);
    asked.push(url);
    if (!online) throw new TypeError('offline');
    const body = network.get(url.split('?')[0]!);
    return { ok: body !== undefined, status: body === undefined ? 404 : 200, body };
  };
  const key = (request: string | { url: string }, ignoreSearch = false) => {
    const url = at(typeof request === 'string' ? request : request.url);
    return ignoreSearch ? url.split('?')[0]! : url;
  };
  const caches = {
    async open(name: string) {
      const store = stores.get(name) ?? new Map<string, string>();
      stores.set(name, store);
      return {
        put: async (url: string, response: { body: string }) => void store.set(key(url), response.body),
        match: async (request: string | { url: string }, options?: { ignoreSearch: boolean }) => {
          const body = store.get(key(request, options?.ignoreSearch));
          return body === undefined ? undefined : { body };
        },
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const self = {
    location: { origin: 'https://player.test' },
    clients: { claim: vi.fn(async () => {}) },
    skipWaiting: vi.fn(),
    addEventListener: (type: string, listener: (e: unknown) => void) => void (listeners[type] = listener),
  };
  new Function('self', 'caches', 'fetch', buildServiceWorker({ cacheName, files: FILES }))(self, caches, fetch);
  const lifecycle = (type: string) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners[type]!({ waitUntil: (p: Promise<unknown>) => (done = p) });
    return done;
  };
  const get = async (url: string, mode = 'no-cors', method = 'GET') => {
    let answer: Promise<{ body?: string }> | undefined;
    listeners.fetch!({ request: { url: at(url), mode, method }, respondWith: (p: Promise<{ body?: string }>) => (answer = p) });
    return answer && (await answer).body;
  };
  for (const f of ['', ...FILES]) network.set(at(f), `new ${f}`);
  return { listeners, self, stores, network, asked, lifecycle, get, offline: () => (online = false) };
}

describe('the service worker', () => {
  it('takes every file past the HTTP cache, or nothing', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    expect([...sw.stores.get(`${CACHE_PREFIX}new`)!.keys()].sort()).toEqual(['', ...FILES].map(at).sort());
    expect(sw.asked.every((url) => url.endsWith(`?v=${CACHE_PREFIX}new`))).toBe(true);
    const broken = boot();
    broken.network.delete(at('assets/index-1a.js'));
    await expect(broken.lifecycle('install')).rejects.toThrow('404');
  });

  it('takes over only when told', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
    sw.listeners.message!({ data: 'anything' });
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
    sw.listeners.message!({ data: TAKE_OVER });
    expect(sw.self.skipWaiting).toHaveBeenCalledOnce();
  });

  it('deletes its own old caches and no other', async () => {
    const stores = new Map([`${CACHE_PREFIX}old`, 'sudoku-vibes-1'].map((n) => [n, new Map<string, string>()]));
    const sw = boot(undefined, stores);
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    expect([...stores.keys()]).toEqual(['sudoku-vibes-1', `${CACHE_PREFIX}new`]);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });

  it('plays from the cache without a network, address parameters and the sounds page too', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.offline();
    expect(await sw.get('', 'navigate')).toBe('new ');
    expect(await sw.get('?debug&seed=3', 'navigate')).toBe('new ');
    expect(await sw.get('sounds.html', 'navigate')).toBe('new sounds.html');
    expect(await sw.get('somewhere', 'navigate')).toBe('new index.html');
    expect(await sw.get('assets/index-1a.js')).toBe('new assets/index-1a.js');
    await expect(sw.get('assets/gone.js')).rejects.toThrow('offline');
  });

  it('leaves other requests to the browser', async () => {
    const sw = boot();
    expect(await sw.get('index.html', 'no-cors', 'POST')).toBeUndefined();
    expect(await sw.get('https://elsewhere.test/x')).toBeUndefined();
  });
});
