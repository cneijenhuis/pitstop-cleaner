import { describe, expect, it, vi } from 'vitest';
import { RELOAD_AFTER, registerServiceWorker } from './register.ts';
import type { RegisterEnv } from './register.ts';
import { TAKE_OVER } from './sw-source.ts';

function setup({ controller = {} as unknown, prod = true, register }: { controller?: unknown; prod?: boolean; register?: () => Promise<never> } = {}) {
  const listeners: Record<string, () => void> = {};
  const waiting = { state: 'installed', postMessage: vi.fn(), addEventListener: vi.fn() };
  const registration = {
    installing: null as null | { state: string; postMessage(): void; addEventListener(t: string, l: () => void): void },
    waiting: null as typeof waiting | null,
    addEventListener: (type: string, listener: () => void) => void (listeners[type] = listener),
    update: vi.fn(async () => {}),
  };
  const env = {
    prod,
    container: {
      controller,
      register: vi.fn(register ?? (async () => registration)),
      addEventListener: (type: string, listener: () => void) => void (listeners[type] = listener),
    },
    page: { visibilityState: 'visible' as const, addEventListener: (type: string, listener: () => void) => void (listeners[type] = listener) },
    reload: vi.fn(),
    later: vi.fn<(fn: () => void, ms: number) => void>(),
  };
  const offer = vi.fn<(load: () => void) => void>();
  const worker = registerServiceWorker(offer, env as unknown as RegisterEnv);
  /** A new version arrives and waits. */
  const arrive = () => {
    let installed = () => {};
    registration.installing = { state: 'installing', postMessage() {}, addEventListener: (_, l) => (installed = l) };
    listeners.updatefound!();
    registration.waiting = waiting;
    installed();
  };
  return { env, offer, worker, listeners, registration, waiting, arrive };
}
const settled = () => new Promise((r) => setTimeout(r));

describe('registering the worker', () => {
  it('registers under the sub-path, unhindered by the HTTP cache, and never in development', () => {
    expect(setup().env.container.register).toHaveBeenCalledWith('./sw.js', { scope: './', updateViaCache: 'none' });
    expect(setup({ prod: false }).env.container.register).not.toHaveBeenCalled();
  });

  it('offers a new version, and reloads once it has taken over because it was asked', async () => {
    const s = setup();
    await settled();
    s.arrive();
    expect(s.offer).toHaveBeenCalledOnce();
    s.listeners.controllerchange!();
    expect(s.env.reload).not.toHaveBeenCalled();
    s.offer.mock.calls[0]![0]();
    expect(s.waiting.postMessage).toHaveBeenCalledWith(TAKE_OVER);
    s.listeners.controllerchange!();
    s.listeners.controllerchange!();
    expect(s.env.reload).toHaveBeenCalledOnce();
  });

  it('reloads after a while if the new worker never says it took over, and only once', async () => {
    const s = setup();
    await settled();
    s.arrive();
    const load = s.offer.mock.calls[0]![0];
    load();
    load();
    expect(s.env.later).toHaveBeenCalledOnce();
    expect(s.env.later.mock.calls[0]![1]).toBe(RELOAD_AFTER);
    expect(s.env.reload).not.toHaveBeenCalled();
    s.env.later.mock.calls[0]![0]();
    s.listeners.controllerchange!();
    expect(s.env.reload).toHaveBeenCalledOnce();
  });

  it('offers nothing at the first install', async () => {
    const s = setup({ controller: null });
    await settled();
    s.arrive();
    expect(s.offer).not.toHaveBeenCalled();
  });

  it('looks for a new version when the game is seen again, and goes on where refused', async () => {
    const s = setup();
    await settled();
    s.listeners.visibilitychange!();
    s.worker.check();
    expect(s.registration.update).toHaveBeenCalledTimes(2);
    const refused = setup({ register: () => Promise.reject(new Error('SecurityError')) });
    await settled();
    expect(() => refused.worker.check()).not.toThrow();
  });
});
