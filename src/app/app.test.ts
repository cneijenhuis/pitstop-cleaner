import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoundRecord } from '../round/round.ts';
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
  const game = { begin: vi.fn(), idle: vi.fn(), setTime: vi.fn(), seed: 5, paused: false, round: { phase: 'ready' }, record: null as RoundRecord | null };
  const load = vi.fn();
  let offer = () => {};
  /** What waits for the next paint. */
  const painted: (() => void)[] = [];
  const paint = () => painted.splice(0).forEach((run) => run());
  const app = createApp({
    afterPaint: (run) => void painted.push(run),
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

  const [menu, corner, pauseScreen, howto, card, total] = overlay.children as [Fake, Fake, Fake, Fake, Fake, Fake];
  /** The button with these words on it, or else the element that says them. */
  const find = (within: Fake, words: string) => {
    const says = (e: Fake) => e.all().some((c) => c.textContent === words);
    return within.all().find((e) => e.type === 'button' && says(e)) ?? within.all().find((e) => e.textContent === words)!;
  };
  /** A click as from the keyboard. */
  const press = (e: Fake) => e.dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
  const key = (code: string) => win.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat: false }));
  const hide = () => {
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
  };
  const play = () => {
    press(find(menu, 'Quick Stop'));
    if (!howto.hidden) press(howto);
    game.round.phase = 'stopped';
  };
  /** Game and sound stand still, or both go on. */
  const still = () => {
    expect([game.paused, sound.paused]).toEqual([app.frozen, app.frozen]);
    return app.frozen;
  };
  /** The whole card is its button. */
  const tap = () => press(card.children[0]!);
  /** From the card to the car gone, with the glass cleaned to `coverage`. */
  const finish = (coverage = 1) => {
    paint();
    app.follow(0.5);
    tap();
    game.round.phase = 'leaving';
    game.record = { coverage, quality: 1, zoneCoverage: coverage, restCoverage: coverage, overrun: 0, stumbles: 0, hoodTime: 1 };
    app.follow();
    game.round.phase = 'over';
    app.follow();
  };
  /** The card has made the box ready again. */
  const onward = () => {
    app.race()!.onward();
    game.round.phase = 'ready';
    game.record = null;
  };
  const read = () => JSON.parse(kept.get(STORAGE_KEY)!) as { best: Record<string, { points: number }>; race?: { points: number[]; counts: boolean } };
  return { paint, card, total, tap, finish, onward, read, app, overlay, sound, game, menu, corner, pauseScreen, howto, find, press, key, hide, play, still, load, offer: () => offer(), kept };
}

const seen = { seen: true };

describe('the screens and the game', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts a round from the menu, after the instructions the first time', () => {
    const s = setup();
    s.press(s.find(s.menu, 'Quick Stop'));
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
    expect([s.overlay.classes.has('covered'), s.find(s.menu, 'Quick Stop').focused]).toEqual([true, 1]);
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
    expect(plain.app.best(60)).toBe(true);
    expect(plain.kept.get(STORAGE_KEY)).toContain('"points":60');
    for (const search of ['?seed=1', '?dirt=0', '?stop=120', '?debug']) {
      vi.unstubAllGlobals();
      const changed = setup({ search });
      expect(changed.app.best(60)).toBe(false);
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

describe('a race', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lights the hour behind the card, and sends the car after it or at a tap', () => {
    const s = setup({ stored: seen });
    s.press(s.find(s.menu, 'Race'));
    // The card first: the light would hold up its painting.
    expect([s.card.hidden, s.game.setTime.mock.calls.length]).toEqual([false, 0]);
    s.paint();
    expect([s.card.hidden, s.menu.hidden, s.game.setTime.mock.lastCall, s.game.begin.mock.calls.length]).toEqual([false, true, [18], 0]);
    expect(s.card.all().map((e) => e.textContent)).toEqual(expect.arrayContaining(['Stop 1 of 5', '18:00', 'Afternoon']));
    // The tap that asked for the race does not skip the card.
    s.tap();
    expect(s.card.hidden).toBe(false);
    s.app.follow(1.7);
    expect(s.card.hidden).toBe(false);
    s.app.follow(0.2);
    expect([s.card.hidden, s.game.begin.mock.calls.length]).toEqual([true, 1]);
  });

  it('runs five stops at their hours, each with its windscreen, to the average', () => {
    const s = setup({ stored: seen });
    s.press(s.find(s.menu, 'Race'));
    const titles = [];
    for (let i = 0; i < 5; i++) {
      s.finish(i === 4 ? 0 : 1);
      expect(s.app.best(100)).toBe(false);
      titles.push(s.app.race()!.title);
      expect(s.app.race()!.last).toBe(i === 4);
      if (i < 4) {
        expect(s.read().race!.points).toHaveLength(i + 1);
        s.onward();
      }
    }
    expect(titles).toEqual(['Stop 1 of 5 \u00b7 18:00', 'Stop 2 of 5 \u00b7 21:45', 'Stop 3 of 5 \u00b7 1:30', 'Stop 4 of 5 \u00b7 6:20', 'Stop 5 of 5 \u00b7 12:30']);
    expect(s.game.setTime.mock.calls.map(([h]) => h)).toEqual([18, 21.75, 1.5, 6 + 1 / 3, 12.5]);
    expect(new Set(s.game.begin.mock.calls.map(([seed]) => seed)).size).toBe(5);
    expect(s.game.begin.mock.calls.every(([, level]) => level === 'normal')).toBe(true);
    expect(s.read()).toMatchObject({ best: { race: { points: 80 } } });
    expect(s.read().race).toBeUndefined();
    s.app.race()!.onward();
    const words = s.total.all().filter((e) => !e.hidden).map((e) => e.textContent);
    expect([s.total.hidden, words]).toEqual([false, expect.arrayContaining(['80', 'New best', '100', '0', '6:20', 'Dawn', 'Menu', 'New race'])]);
    s.app.follow(1);
    s.press(s.find(s.total, 'Menu'));
    expect([s.total.hidden, s.menu.hidden, s.game.setTime.mock.lastCall]).toEqual([true, false, [20.5]]);
    expect(s.find(s.menu, 'Best 80')).toBeDefined();
  });

  it('is continued with the stop not yet finished, and the same windscreen', () => {
    const first = setup({ stored: seen });
    first.press(first.find(first.menu, 'Race'));
    first.finish();
    first.onward();
    first.tap();
    first.app.follow(1);
    first.tap();
    // Broken off in the middle of the second stop.
    first.press(first.corner);
    expect(first.find(first.pauseScreen, 'Start again').hidden).toBe(true);
    const [broken] = first.game.begin.mock.lastCall as [number];
    const stored = first.read();
    vi.unstubAllGlobals();

    const s = setup({ stored: { seen: true, ...stored } });
    expect(s.find(s.menu, 'Stop 2 of 5')).toBeDefined();
    expect(s.find(s.menu, 'New race').hidden).toBe(false);
    s.press(s.find(s.menu, 'Continue race'));
    s.app.follow(2);
    expect(s.game.begin.mock.lastCall).toEqual([broken, 'normal']);
    s.key('Escape');
    s.press(s.find(s.pauseScreen, 'Menu'));
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const fresh = s.find(s.menu, 'New race');
    s.press(fresh);
    now += 500;
    s.press(fresh);
    vi.restoreAllMocks();
    expect(s.read().race!.points).toEqual([]);
  });

  it('sets no best once the address has changed one of its stops', () => {
    const s = setup({ search: '?stop=20', stored: { seen: true, race: { seed: 1, points: [100, 100, 100, 100], counts: true } } });
    s.press(s.find(s.menu, 'Continue race'));
    s.finish();
    expect(s.read().best.race).toBeUndefined();
    s.app.race()!.onward();
    expect(s.total.all().find((e) => e.textContent === 'New best')!.hidden).toBe(true);
  });

  it('offers no choice of difficulty, and has Hard for tests by the address', () => {
    const s = setup({ stored: { seen: true, level: 'hard' } });
    expect(s.menu.all().some((e) => /Hard|Normal/.test(e.textContent))).toBe(false);
    s.play();
    expect(s.game.begin.mock.lastCall).toEqual([9, 'normal']);
    vi.unstubAllGlobals();
    const hard = setup({ search: '?hard', stored: seen });
    hard.play();
    expect(hard.game.begin.mock.lastCall).toEqual([9, 'hard']);
  });
});

describe('a race that is not lost by accident', () => {
  afterEach(() => vi.unstubAllGlobals());
  const fifth = { ...seen, race: { seed: 3, points: [80, 90, 70, 60], counts: true } };

  it('shows its result on the way to the menu, from the results and from the pause', () => {
    for (const from of ['results', 'pause'] as const) {
      const s = setup({ stored: fifth });
      s.press(s.find(s.menu, 'Continue race'));
      if (from === 'results') {
        s.finish();
        s.app.menu();
      } else {
        s.app.follow(0.5);
        s.tap();
        s.game.round.phase = 'leaving';
        s.game.record = { coverage: 1, quality: 1, zoneCoverage: 1, restCoverage: 1, overrun: 0, stumbles: 0, hoodTime: 1 };
        s.app.follow();
        s.press(s.corner);
        s.press(s.find(s.pauseScreen, 'Menu'));
      }
      expect([s.total.hidden, s.menu.hidden]).toEqual([false, true]);
      s.app.follow(0.5);
      s.press(s.find(s.total, 'Menu'));
      expect([s.total.hidden, s.menu.hidden]).toEqual([true, false]);
    }
  });

  it('is dropped only by a second tap on the changed button, not by a double tap', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const s = setup({ stored: fifth });
    const fresh = s.find(s.menu, 'New race');
    s.press(fresh);
    expect(fresh.textContent).toBe('Tap again to drop this race');
    now += 100;
    s.press(fresh);
    expect(s.read().race!.points).toHaveLength(4);
    now += 500;
    s.press(fresh);
    expect(s.read().race!.points).toHaveLength(0);
    vi.restoreAllMocks();
  });
});

describe('what counts for a race', () => {
  afterEach(() => vi.unstubAllGlobals());
  const race = (counts: boolean) => ({ ...seen, race: { seed: 3, points: [100, 100, 100, 100], counts } });

  it('is no best when one of its stops was changed, in this visit or an earlier one', () => {
    for (const [search, counts] of [['?stop=20', true], ['', false]] as const) {
      const s = setup({ search, stored: race(counts) });
      s.press(s.find(s.menu, 'Continue race'));
      s.finish();
      expect(s.read().best.race).toBeUndefined();
    }
  });

  it('keeps with it that the address has changed a stop', () => {
    const s = setup({ search: '?stop=20', stored: { ...seen, race: { seed: 3, points: [], counts: true } } });
    s.press(s.find(s.menu, 'Continue race'));
    s.app.follow(0.5);
    s.tap();
    expect(s.read().race!.counts).toBe(false);
  });

  it('takes no press on its result while that is new', () => {
    const s = setup({ stored: race(true) });
    s.press(s.find(s.menu, 'Continue race'));
    s.finish();
    s.onward();
    s.press(s.find(s.total, 'Menu'));
    s.press(s.find(s.total, 'New race'));
    expect([s.total.hidden, s.read().race]).toEqual([false, undefined]);
  });
});

describe('the light of the screens', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is dusk again for Quick Stop and the menu after a race', () => {
    const s = setup({ stored: seen });
    s.press(s.find(s.menu, 'Race'));
    s.paint();
    s.key('Escape');
    expect(s.game.setTime.mock.lastCall).toEqual([20.5]);
    s.game.setTime.mockClear();
    s.press(s.find(s.menu, 'Quick Stop'));
    expect(s.game.setTime.mock.calls).toEqual([[20.5]]);
  });

  it('is not changed late, once the card has been left', () => {
    const s = setup({ stored: seen });
    s.press(s.find(s.menu, 'Race'));
    s.key('Escape');
    s.paint();
    expect(s.game.setTime.mock.calls).toEqual([[20.5]]);
  });

  it('is set before the car is sent, even if nothing was painted', () => {
    const s = setup({ stored: seen });
    s.press(s.find(s.menu, 'Race'));
    s.app.follow(2);
    expect(s.game.setTime.mock.calls).toEqual([[18]]);
    expect(s.game.setTime.mock.invocationCallOrder[0]).toBeLessThan(s.game.begin.mock.invocationCallOrder[0]!);
  });
});
