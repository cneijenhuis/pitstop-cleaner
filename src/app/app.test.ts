import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY } from '../storage.ts';
import { createApp } from './app.ts';

/** Just enough of a DOM element for the screens. */
class Fake extends EventTarget {
  className = '';
  textContent = '';
  type = '';
  hidden = false;
  attributes: Record<string, string> = {};
  children: Fake[] = [];
  classes = new Set<string>();
  classList = { toggle: (c: string, on: boolean) => void (on ? this.classes.add(c) : this.classes.delete(c)) };
  focused = 0;
  set innerHTML(_: string) {}
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  append(child: Fake) {
    this.children.push(child);
  }
  focus() {
    this.focused++;
  }
  blur() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 100, bottom: 50 };
  }
  all(): Fake[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}

function setup({ search = '', stored = undefined as object | undefined } = {}) {
  const kept = new Map<string, string>(stored ? [[STORAGE_KEY, JSON.stringify(stored)]] : []);
  const page = Object.assign(new EventTarget(), { createElement: () => new Fake(), hidden: false, activeElement: null });
  const win = Object.assign(new EventTarget(), {
    localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) },
  });
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', win);
  const overlay = new Fake();
  const sound = { on: true, paused: false };
  const game = { begin: vi.fn(), idle: vi.fn(), seed: 5, paused: false, round: { phase: 'ready' } };
  const load = vi.fn();
  let offer = () => {};
  const app = createApp({
    overlay: overlay as unknown as HTMLElement,
    sound,
    seed: () => 9,
    search,
    input: 'touch',
    register: (tell) => {
      offer = () => tell(load);
      return { check: () => {} };
    },
  });
  app.attach(game);

  const [menu, corner, pauseScreen, howto] = overlay.children as [Fake, Fake, Fake, Fake];
  const find = (within: Fake, words: string) => within.all().find((e) => e.textContent === words)!;
  /** A click as from the keyboard. */
  const press = (e: Fake) => e.dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
  const key = (code: string) => win.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat: false }));
  const hide = () => {
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
  };
  const play = () => {
    press(find(menu, 'Play'));
    if (!howto.hidden) press(howto);
    game.round.phase = 'stopped';
  };
  /** Game and sound stand still, or both go on. */
  const still = () => {
    expect([game.paused, sound.paused]).toEqual([app.frozen, app.frozen]);
    return app.frozen;
  };
  return { app, overlay, sound, game, menu, corner, pauseScreen, howto, find, press, key, hide, play, still, load, offer: () => offer(), kept };
}

const seen = { seen: true };

describe('the screens and the game', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts a round from the menu, after the instructions the first time', () => {
    const s = setup();
    s.press(s.find(s.menu, 'Play'));
    expect([s.howto.hidden, s.game.begin.mock.calls]).toEqual([false, []]);
    s.press(s.howto);
    expect([s.howto.hidden, s.menu.hidden, s.game.begin.mock.calls]).toEqual([true, true, [[9, 'normal']]]);
  });

  it('holds game and sound still in the pause, by button, key and a hidden page', () => {
    for (const how of ['button', 'key', 'hidden'] as const) {
      const s = setup({ stored: seen });
      s.play();
      expect([s.still(), s.corner.hidden]).toEqual([false, false]);
      if (how === 'button') s.press(s.corner);
      else if (how === 'key') s.key('KeyP');
      else s.hide();
      expect([s.still(), s.pauseScreen.hidden, s.corner.hidden]).toEqual([true, false, true]);
      s.press(s.find(s.pauseScreen, 'How to play'));
      expect(s.still()).toBe(true);
      s.press(s.howto);
      s.press(s.find(s.pauseScreen, 'Go on'));
      expect(s.still()).toBe(false);
      vi.unstubAllGlobals();
    }
  });

  it('marks the overlay while a screen is open, and focuses its main button', () => {
    const s = setup({ stored: seen });
    expect([s.overlay.classes.has('covered'), s.find(s.menu, 'Play').focused]).toEqual([true, 1]);
    s.play();
    expect(s.overlay.classes.has('covered')).toBe(false);
    s.key('Escape');
    expect([s.overlay.classes.has('covered'), s.find(s.pauseScreen, 'Go on').focused]).toEqual([true, 1]);
  });

  it('does not let a finger drag the page over a screen, but a high panel may scroll', () => {
    const s = setup();
    const drag = (panel: object | null) => {
      const event = new Event('touchmove', { cancelable: true });
      Object.defineProperty(event, 'target', { value: { closest: () => panel } });
      s.overlay.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect([drag(null), drag({ scrollHeight: 300, clientHeight: 300 }), drag({ scrollHeight: 400, clientHeight: 300 })]).toEqual([true, true, false]);
  });

  it('keeps a best of a plain round, and none where the address has changed it', () => {
    const plain = setup();
    expect(plain.app.best(60, 'C')).toBe(true);
    expect(plain.kept.get(STORAGE_KEY)).toContain('"points":60');
    for (const search of ['?seed=1', '?dirt=0', '?stop=120', '?debug']) {
      vi.unstubAllGlobals();
      const changed = setup({ search });
      expect(changed.app.best(60, 'C')).toBe(false);
      expect(changed.kept.size).toBe(0);
    }
  });

  it('offers a new version and loads it at the press of the button', () => {
    const s = setup();
    const update = s.find(s.menu, 'New version: load it');
    expect(update.hidden).toBe(true);
    s.offer();
    expect(update.hidden).toBe(false);
    s.press(update);
    expect(s.load).toHaveBeenCalledOnce();
  });
});
