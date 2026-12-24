/*
 * Registers the service worker of the built site and tells when a new version waits. Never in development.
 * Whatever is missing or refused is left out: the game does not depend on the worker.
 */
import { TAKE_OVER } from './sw-source.ts';

interface Worker {
  state: string;
  postMessage(message: string): void;
  addEventListener(type: 'statechange', listener: () => void): void;
}
interface Registration {
  installing: Worker | null;
  waiting: Worker | null;
  addEventListener(type: 'updatefound', listener: () => void): void;
  update(): Promise<unknown>;
}

export interface RegisterEnv {
  prod: boolean;
  container:
    | {
        controller: unknown;
        register(url: string, options: { scope: string; updateViaCache: 'none' }): Promise<Registration>;
        addEventListener(type: 'controllerchange', listener: () => void): void;
      }
    | undefined;
  page: Pick<Document, 'addEventListener' | 'visibilityState'>;
  reload(): void;
  later(fn: () => void, ms: number): void;
}
/** A new worker that has not taken over by now never says so: then the page is loaded again anyway. */
export const RELOAD_AFTER = 3000;

function browser(): RegisterEnv {
  let container: RegisterEnv['container'];
  try {
    container = navigator.serviceWorker as unknown as RegisterEnv['container'];
  } catch {
    // Refused.
  }
  return { prod: import.meta.env.PROD, container, page: document, reload: () => location.reload(), later: (fn, ms) => void setTimeout(fn, ms) };
}

/**
 * `offer` is called, once or more, when a new version is ready; the function it gets loads it. `check` looks
 * for one now.
 */
export function registerServiceWorker(offer: (load: () => void) => void, env: RegisterEnv = browser()) {
  let registration: Registration | null = null;
  const check = () => {
    void registration?.update().catch(() => {});
  };
  const { container } = env;
  if (!env.prod || !container) return { check };

  let asked = false;
  // Only when asked: the first install takes control too.
  const reload = () => {
    if (!asked) return;
    asked = false;
    env.reload();
  };
  container.addEventListener('controllerchange', reload);
  const load = () => {
    const waiting = registration?.waiting;
    if (!waiting) return env.reload();
    if (asked) return;
    asked = true;
    env.later(reload, RELOAD_AFTER);
    waiting.postMessage(TAKE_OVER);
  };
  const look = () => {
    // Without a controller this is the first install, not a new version.
    if (registration?.waiting && container.controller) offer(load);
  };
  try {
    container
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((made) => {
        registration = made;
        look();
        const follow = () => made.installing?.addEventListener('statechange', look);
        follow();
        made.addEventListener('updatefound', follow);
        // An installed game is often resumed, not opened.
        env.page.addEventListener('visibilitychange', () => {
          if (env.page.visibilityState === 'visible') check();
        });
      })
      .catch(() => {});
  } catch {
    // Unsupported: play without it.
  }
  return { check };
}
