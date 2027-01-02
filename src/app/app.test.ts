import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoundRecord } from '../round/round.ts';
import { newCareer } from '../career/career.ts';
import type { Career } from '../career/career.ts';
import { AWAY_KEY, CAREER_KEY, CLASS_KEY, STORAGE_KEY } from '../storage.ts';
import { BUILT } from '../track/list.ts';
import type { ClassId } from '../cars/shape.ts';
import { OFFERED } from '../cars/list.ts';
import type { TrackId } from '../track/list.ts';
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
  removeAttribute() {}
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

function setup({ search = '', stored = undefined as object | undefined, tracks = undefined as readonly TrackId[] | undefined, classes = ['lmp2'] as readonly ClassId[], lay = true, classesStored = undefined as object | undefined, career = undefined as Partial<Career> | undefined } = {}) {
  const { away, ...rest } = (stored ?? {}) as { away?: object };
  const kept = new Map<string, string>(stored ? [[STORAGE_KEY, JSON.stringify(rest)], [AWAY_KEY, JSON.stringify(away ?? {})]] : []);
  if (classesStored) kept.set(CLASS_KEY, JSON.stringify(classesStored));
  if (career) kept.set(CAREER_KEY, JSON.stringify({ tab: 'career', career: { ...newCareer(), ...career } }));
  const page = Object.assign(new EventTarget(), { createElement: () => new Fake(), hidden: false, activeElement: null });
  const win = Object.assign(new EventTarget(), {
    localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) },
  });
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', win);
  const overlay = new Fake();
  const sound = { on: true, paused: false, cheer: vi.fn() };
  const game = { begin: vi.fn(), idle: vi.fn(), setTime: vi.fn(), setTrack: vi.fn(), setClass: vi.fn(), fetchClass: vi.fn((): Promise<unknown> | null => null), seed: 5, paused: false, round: { phase: 'ready' }, record: null as RoundRecord | null };
  const load = vi.fn();
  let offer = () => {};
  /** What waits for the next paint. */
  const painted: (() => void)[] = [];
  const paint = () => painted.splice(0).forEach((run) => run());
  const app = createApp({
    tracks,
    classes,
    afterPaint: lay ? (run) => run() : (run) => void painted.push(run),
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

  const [menu, corner, pauseScreen, howto, total, won] = overlay.children as [Fake, Fake, Fake, Fake, Fake, Fake];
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
  /** From the car's arrival to it gone, with the glass cleaned to `coverage`. */
  const finish = (coverage = 1) => {
    game.round.phase = 'leaving';
    game.record = { coverage, quality: 1, zoneCoverage: coverage, restCoverage: coverage, overrun: 0, stumbles: 0, hoodTime: 1 };
    app.follow();
    game.round.phase = 'over';
    app.follow();
  };
  /** The next car is on its way. */
  const onward = () => {
    app.race()!.onward();
    game.round.phase = 'arriving';
    game.record = null;
  };
  const read = () => ({ ...(JSON.parse(kept.get(STORAGE_KEY)!) as object), away: JSON.parse(kept.get(AWAY_KEY) ?? '{}') as object }) as { track: string; best: Record<string, { points: number }>; away: Record<string, Record<string, { points: number }>>; race?: { track: string; seed: number; points: number[]; counts: boolean } };
  /** Another tab of the browser has written `data` under a key. */
  const elsewhere = (key: string, data: object) => {
    kept.set(key, JSON.stringify(data));
    win.dispatchEvent(new Event('storage'));
  };
  return { elsewhere, won, paint, total, finish, onward, read, app, overlay, sound, game, menu, corner, pauseScreen, howto, find, press, key, hide, play, still, load, offer: () => offer(), kept };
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
    for (const search of ['?seed=1', '?dirt=0', '?stop=120', '?hard']) {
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

  it('lights the hour and sends the car at one tap, with nothing in between', () => {
    const s = setup({ stored: seen });
    s.press(s.find(s.menu, 'Race'));
    expect([s.menu.hidden, s.overlay.classes.has('covered'), s.game.setTime.mock.calls, s.game.begin.mock.calls.length]).toEqual([true, false, [[18]], 1]);
    expect(s.game.setTime.mock.invocationCallOrder[0]).toBeLessThan(s.game.begin.mock.invocationCallOrder[0]!);
    s.finish();
    s.onward();
    expect([s.overlay.classes.has('covered'), s.game.setTime.mock.lastCall, s.game.begin.mock.calls.length]).toEqual([false, [21.75], 2]);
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
    first.app.follow(1);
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

  it('is a best with other hands from the address', () => {
    const s = setup({ search: '?hands=a&debug', stored: race(true) });
    s.press(s.find(s.menu, 'Continue race'));
    s.finish();
    expect(s.read().best.race).toBeDefined();
  });

  it('keeps with it that the address has changed a stop', () => {
    const s = setup({ search: '?stop=20', stored: { ...seen, race: { seed: 3, points: [], counts: true } } });
    s.press(s.find(s.menu, 'Continue race'));
    s.app.follow(0.5);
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
    s.key('Escape');
    s.press(s.find(s.pauseScreen, 'Menu'));
    expect(s.game.setTime.mock.lastCall).toEqual([20.5]);
    s.game.setTime.mockClear();
    s.press(s.find(s.menu, 'Quick Stop'));
    expect(s.game.setTime.mock.calls).toEqual([[20.5]]);
  });
});

describe('the choice of track', () => {
  afterEach(() => vi.unstubAllGlobals());
  const four = ['lons', 'spank', 'neubuerger', 'nightona'] as const;
  const best = { ...seen, best: { normal: { points: 88 } }, away: { spank: { normal: { points: 40 }, race: { points: 30 } } } };
  const words = (e: Fake) => e.all().filter((c) => !c.hidden).map((c) => c.textContent);
  const arrows = (s: ReturnType<typeof setup>) => {
    const [before, shown, after] = s.menu.all().find((e) => e.className === 'track-row')!.children as [Fake, Fake, Fake];
    return { before, after, shown, name: () => shown.children[1]!.children[0]!.textContent, country: () => shown.children[1]!.children[1]!.textContent };
  };
  const row = (s: ReturnType<typeof setup>) => s.menu.all().find((e) => e.className === 'track-row')!;
  const arrowKey = (s: ReturnType<typeof setup>, key: string) => row(s).dispatchEvent(Object.assign(new Event('keydown'), { key }));

  it('shows the name and the bests of the track chosen, and builds it', () => {
    const s = setup({ stored: best });
    const a = arrows(s);
    expect(a.country()).toBe('France');
    expect([a.name(), words(s.menu).includes('Best 88'), a.after.attributes['aria-label']]).toEqual(['Me Lons', true, 'Next track: Spank-Old-Champs, Belgium']);
    expect(s.game.setTrack).not.toHaveBeenCalled();
    s.press(a.after);
    expect([a.name(), words(s.menu).includes('Best 40'), words(s.menu).includes('Best 30')]).toEqual(['Spank-Old-Champs', true, true]);
    expect([s.game.setTrack.mock.calls, s.read().track]).toEqual([[['spank']], 'spank']);
    s.press(a.before);
    expect(a.name()).toBe('Me Lons');
  });

  it('goes round four by key and by swipe', () => {
    const s = setup({ stored: seen, tracks: four });
    const a = arrows(s);
    arrowKey(s, 'ArrowLeft');
    expect(a.name()).toBe('Nightona');
    arrowKey(s, 'ArrowRight');
    arrowKey(s, 'ArrowRight');
    expect(a.name()).toBe('Spank-Old-Champs');
    const swipe = (from: number, to: number) => {
      a.shown.dispatchEvent(Object.assign(new Event('pointerdown'), { clientX: from }));
      // The fake has no bubbling.
      row(s).dispatchEvent(Object.assign(new Event('pointerup'), { clientX: to }));
    };
    swipe(200, 100);
    expect(a.name()).toBe('Neubürgerring');
    swipe(100, 200);
    swipe(100, 120);
    expect(a.name()).toBe('Spank-Old-Champs');
  });

  it('builds after the menu has been painted, only the last of several, and before a car is sent', () => {
    const s = setup({ stored: seen, tracks: four, lay: false });
    const a = arrows(s);
    s.press(a.after);
    s.press(a.after);
    expect([a.name(), s.game.setTrack.mock.calls.length]).toEqual(['Neubürgerring', 0]);
    s.paint();
    expect(s.game.setTrack.mock.calls).toEqual([['neubuerger']]);
    s.press(a.after);
    s.play();
    expect(s.game.setTrack.mock.lastCall).toEqual(['nightona']);
    expect(s.game.setTrack.mock.invocationCallOrder.at(-1)!).toBeLessThan(s.game.begin.mock.invocationCallOrder[0]!);
  });

  it('is remembered, and offers no track that is not built', () => {
    const s = setup({ stored: { ...seen, track: 'spank' } });
    expect([arrows(s).name(), s.game.setTrack.mock.calls]).toEqual(['Spank-Old-Champs', [['spank']]]);
    const round = BUILT.map(() => {
      s.press(arrows(s).after);
      return arrows(s).name();
    });
    expect(round).toEqual(['Neubürgerring', 'Nightona', 'Loosail', 'Me Lons', 'Spank-Old-Champs']);
    vi.unstubAllGlobals();
    const other = setup({ stored: { ...seen, track: 'imola' as 'lons' } });
    expect(arrows(other).name()).toBe('Me Lons');
    vi.unstubAllGlobals();
    const one = setup({ stored: seen, tracks: ['lons'] });
    expect(one.menu.all().some((e) => e.className === 'track-row')).toBe(false);
  });

  it('keeps the best of the track that was driven', () => {
    const s = setup({ stored: { ...best, track: 'spank' } });
    s.play();
    // Below Spank-Old-Champs' 40, far below Me Lons' 88.
    expect(s.app.best(35)).toBe(false);
    expect(s.app.best(50)).toBe(true);
    expect(s.read()).toMatchObject({ best: { normal: { points: 88 } }, away: { spank: { normal: { points: 50 } } } });
  });

  it('drives a race on one track to its end, and names it if another is chosen', () => {
    const s = setup({ stored: { ...seen, race: { track: 'spank', seed: 3, points: [80, 90, 70, 60], counts: true } } });
    expect(words(s.menu)).toContain('Spank-Old-Champs \u00b7 Stop 5 of 5');
    s.press(s.find(s.menu, 'Continue race'));
    expect([s.game.setTrack.mock.lastCall, s.read().track]).toEqual([['spank'], 'spank']);
    s.finish();
    expect(s.read().away.spank!.race).toEqual({ points: 80 });
    expect(s.read().best.race).toBeUndefined();
    s.onward();
    expect(words(s.total)).toContain('24 hours \u00b7 Spank-Old-Champs');
    s.app.follow(0.5);
    s.press(s.find(s.total, 'Menu'));
    expect(arrows(s).name()).toBe('Spank-Old-Champs');
  });

  it('names length and hours of a race at Loosail, which goes from day into night, and keeps to them when continued', () => {
    const s = setup({ stored: { ...seen, track: 'loosail' } });
    expect(words(s.menu)).toContain('10 hours, five stops');
    s.press(s.find(s.menu, 'Race'));
    expect(s.game.setTime.mock.lastCall).toEqual([14.5]);
    const later = setup({ stored: { ...seen, track: 'spank', race: { track: 'loosail', seed: 3, points: [80, 90, 70, 60], counts: true } } });
    later.press(later.find(later.menu, 'Continue race'));
    expect(later.game.setTime.mock.lastCall).toEqual([23.5]);
    expect(later.game.setTrack.mock.invocationCallOrder[0]).toBeLessThan(later.game.setTime.mock.invocationCallOrder.at(-1)!);
    later.finish();
    expect(later.app.race()!.title).toBe('Stop 5 of 5 \u00b7 23:30');
    later.onward();
    expect(words(later.total)).toContain('10 hours \u00b7 Loosail');
    for (const word of ['14:30', 'Sunset', 'Nightfall']) expect(words(later.total)).toContain(word);
    later.app.follow(0.5);
    later.press(later.find(later.total, 'Menu'));
    expect(words(later.menu)).toContain('10 hours, five stops');
  });

  it('shows the best of the track of the race to continue beside it, not of the one chosen', () => {
    const s = setup({ stored: { ...best, race: { track: 'spank', seed: 3, points: [80], counts: true } } });
    const card = (name: string) => words(s.find(s.menu, name));
    expect(card('Quick Stop')).toContain('Best 88');
    expect(card('Continue race')).toContain('Best 30');
  });

  it('starts a new race on the track chosen, and says no name for one there', () => {
    const s = setup({ stored: { ...seen, track: 'spank' } });
    s.press(s.find(s.menu, 'Race'));
    expect(s.read().race!.track).toBe('spank');
    s.key('Escape');
    s.press(s.find(s.pauseScreen, 'Menu'));
    expect(words(s.menu)).toContain('Stop 1 of 5');
  });

  it('can be chosen by the address, which by itself changes no best', () => {
    const s = setup({ search: '?track=spank', stored: seen });
    expect(arrows(s).name()).toBe('Spank-Old-Champs');
    s.play();
    expect(s.app.best(60)).toBe(true);
    vi.unstubAllGlobals();
    const changed = setup({ search: '?track=spank&seed=2', stored: seen });
    changed.play();
    expect(changed.app.best(60)).toBe(false);
  });
});

describe('a pit lane that cannot be built', () => {
  afterEach(() => (vi.unstubAllGlobals(), vi.restoreAllMocks()));

  it('leaves the game usable on the one there, and keeps a race of that track waiting', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = setup({ stored: { seen: true, race: { track: 'spank', seed: 3, points: [80], counts: true } } });
    s.game.setTrack.mockImplementation(() => {
      throw new Error('no memory');
    });
    s.press(s.find(s.menu, 'Continue race'));
    expect([s.menu.hidden, s.game.begin.mock.calls.length, s.read().track]).toEqual([false, 0, 'lons']);
    expect(s.read().race!.track).toBe('spank');
    s.play();
    expect(s.game.begin).toHaveBeenCalledTimes(1);
  });
});

describe('classes', () => {
  const two = ['lmp2', 'hypercar'] as const;
  const seen = { seen: true };
  const words = (e: Fake) => e.all().filter((c) => !c.hidden).map((c) => c.textContent);
  const ofClasses = (s: ReturnType<typeof setup>) => JSON.parse(s.kept.get(CLASS_KEY)!) as { car: string; others: Record<string, Record<string, Record<string, { points: number }>>>; race?: { car: string; points: number[] } };

  it('takes the class from the address, if it is offered, and keeps its best apart', () => {
    const s = setup({ stored: { ...seen, best: { normal: { points: 88 } } }, classes: two, search: '?class=hypercar' });
    expect(s.game.setClass.mock.calls).toEqual([['hypercar']]);
    expect(words(s.menu)).not.toContain('Best 88');
    s.play();
    expect(s.app.best(40)).toBe(true);
    expect(ofClasses(s)).toMatchObject({ car: 'hypercar', others: { hypercar: { lons: { normal: { points: 40 } } } } });
    expect(s.read().best.normal).toEqual({ points: 88 });
    vi.unstubAllGlobals();
    const other = setup({ stored: seen, search: '?class=hypercar' });
    expect(other.game.setClass).not.toHaveBeenCalled();
  });

  it('begins a race in the class chosen, and keeps it apart', () => {
    const s = setup({ stored: seen, classes: two, search: '?class=hypercar' });
    s.press(s.find(s.menu, 'Race'));
    s.game.round.phase = 'stopped';
    s.finish();
    expect(ofClasses(s).race).toMatchObject({ car: 'hypercar', points: [expect.any(Number)] });
    expect(s.read().race).toBeUndefined();
  });

  it('offers GT3, LMP2 and Hypercar as the game is built', () => {
    const s = setup({ stored: seen, classes: OFFERED, search: '?class=hypercar' });
    const bar = s.menu.all().find((e) => e.className === 'class-bar')!;
    expect(bar.children.map((b) => `${b.textContent} ${b.attributes['aria-pressed']}`)).toEqual(['GT3 false', 'LMP2 false', 'Hypercar true']);
    expect(s.game.setClass.mock.calls).toEqual([['hypercar']]);
  });

  it('offers the classes side by side below the track, and none where there is only one', () => {
    const s = setup({ stored: seen, classes: two });
    const bar = s.menu.all().find((e) => e.className === 'class-bar')!;
    const pressed = () => bar.children.map((b) => `${b.textContent} ${b.attributes['aria-pressed']}`);
    expect(pressed()).toEqual(['LMP2 true', 'Hypercar false']);
    s.press(bar.children[1]!);
    expect([pressed(), s.game.setClass.mock.calls, ofClasses(s).car]).toEqual([['LMP2 false', 'Hypercar true'], [['hypercar']], 'hypercar']);
    bar.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowRight' }));
    bar.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowLeft' }));
    expect(s.game.setClass.mock.calls).toEqual([['hypercar'], ['lmp2']]);
    vi.unstubAllGlobals();
    const one = setup({ stored: seen });
    expect(one.menu.all().some((e) => e.className === 'class-bar')).toBe(false);
  });

  it('continues it with its own car, which the menu then has chosen', () => {
    const race = { track: 'lons', seed: 3, points: [80], counts: true, car: 'hypercar' };
    const s = setup({ stored: seen, classes: two, classesStored: { car: 'lmp2', others: {}, race } });
    expect(words(s.menu)).toContain('Hypercar \u00b7 Stop 2 of 5');
    expect(s.game.setClass).not.toHaveBeenCalled();
    s.press(s.find(s.menu, 'Continue race'));
    expect(s.game.setClass.mock.calls).toEqual([['hypercar']]);
    expect(s.game.setClass.mock.invocationCallOrder[0]!).toBeLessThan(s.game.begin.mock.invocationCallOrder[0]!);
    expect(ofClasses(s).car).toBe('hypercar');
  });

  it('lets a start wait for a car that is still to be fetched, and stays with the one there is if it does not come', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = setup({ stored: seen, classes: two });
    let [come, fail] = [() => {}, () => {}];
    s.game.fetchClass.mockImplementation(() => new Promise<void>((yes, no) => ([come, fail] = [yes, () => no(new Error('no connection'))])));
    const bar = s.menu.all().find((e) => e.className === 'class-bar')!;
    s.press(bar.children[1]!);
    s.press(s.find(s.menu, 'Quick Stop'));
    expect([s.game.setClass.mock.calls.length, s.game.begin.mock.calls.length]).toEqual([0, 0]);
    fail();
    await new Promise((r) => setTimeout(r));
    expect([s.game.setClass.mock.calls.length, s.game.begin.mock.calls.length, s.menu.hidden, ofClasses(s).car]).toEqual([0, 0, false, 'lmp2']);
    s.press(bar.children[1]!);
    s.press(s.find(s.menu, 'Quick Stop'));
    s.game.fetchClass.mockReturnValue(null);
    come();
    await new Promise((r) => setTimeout(r));
    expect([s.game.setClass.mock.calls, s.game.begin.mock.calls.length, s.menu.hidden]).toEqual([[['hypercar']], 1, true]);
  });

  it('stays with the car there is if the other cannot be built, and the race waits', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const race = { track: 'lons', seed: 3, points: [80], counts: true, car: 'hypercar' };
    const s = setup({ stored: seen, classes: two, classesStored: { car: 'lmp2', others: {}, race } });
    s.game.setClass.mockImplementation(() => {
      throw new Error('no car');
    });
    s.press(s.find(s.menu, 'Continue race'));
    expect([s.game.begin.mock.calls.length, s.menu.hidden, ofClasses(s).car, ofClasses(s).race?.points]).toEqual([0, false, 'lmp2', [80]]);
  });
});

describe('the career', () => {
  afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals(), vi.restoreAllMocks()));
  /** The menu lets no press through while its career page is new. */
  const start = (o: Parameters<typeof setup>[0] = {}) => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const s = setup({ stored: seen, classes: OFFERED, tracks: BUILT, ...o });
    const page = s.menu.all().find((e) => e.className === 'page career')!;
    const tap = (words: string, within = page) => {
      vi.advanceTimersByTime(500);
      s.app.follow(0.5);
      const b = within.all().find((e) => e.type === 'button' && !e.hidden && e.all().some((c) => c.textContent === words));
      if (!b) throw new Error(`no ${words}`);
      s.press(b);
    };
    const drive = (coverage = 1, stops = 5) => {
      for (let i = 0; i < stops; i++) {
        s.finish(coverage);
        s.onward();
      }
    };
    const career = () => (JSON.parse(s.kept.get(CAREER_KEY)!) as { tab: string; career: Career }).career;
    return { ...s, page, tap, drive, career, said: () => page.all().find((e) => e.className === 'words')!.textContent };
  };

  it('is the second of two tabs, and leaves what is chosen for Free drive as it was', () => {
    const s = start({ stored: { ...seen, track: 'spank' } });
    const tabs = s.menu.all().filter((e) => e.attributes.role === 'tab');
    const state = () => tabs.map((t) => `${t.textContent} ${t.attributes['aria-selected']} ${t.attributes.tabindex}`);
    expect([state(), s.page.hidden]).toEqual([['Free drive true 0', 'Career false -1'], true]);
    const list = s.menu.all().find((e) => e.className === 'tabs')!;
    const key = (name: string) => list.dispatchEvent(Object.assign(new Event('keydown'), { key: name, repeat: false }));
    key('ArrowLeft');
    expect(s.page.hidden).toBe(true);
    key('ArrowRight');
    expect([state(), s.page.hidden, tabs[1]!.focused]).toEqual([['Free drive false -1', 'Career true 0'], false, 1]);
    expect([s.game.setTrack.mock.lastCall, s.game.setClass.mock.lastCall]).toEqual([['neubuerger'], ['gt3']]);
    s.tap('Race');
    s.drive(1);
    s.tap('To the season', s.total);
    expect([s.menu.hidden, s.career().results, s.read().track]).toEqual([false, [100], 'spank']);
    // The next race is elsewhere.
    expect(s.game.setTrack.mock.lastCall).toEqual(['lons']);
    key('Home');
    expect([s.game.setTrack.mock.lastCall, s.game.setClass.mock.lastCall, tabs[0]!.focused]).toEqual([['spank'], ['lmp2'], 1]);
  });

  it('opens on the tab used last, but on Free drive with an address that names a track', () => {
    expect(start({ career: {} }).page.hidden).toBe(false);
    vi.unstubAllGlobals();
    expect(start({ career: {}, search: '?track=spank' }).page.hidden).toBe(true);
  });

  it('keeps its race and the one outside it apart, and counts for the best as well', () => {
    const s = start({ stored: { ...seen, race: { track: 'spank', seed: 3, points: [80], counts: true } }, career: {} });
    s.tap('Race');
    s.drive(1, 1);
    s.finish();
    s.app.menu();
    expect([s.career().race!.points, s.read().race!.points]).toEqual([[100, 100], [80]]);
    s.tap('Continue race');
    s.drive(1, 3);
    expect([s.career().results, s.read().race!.points]).toEqual([[100], [80]]);
    expect(JSON.parse(s.kept.get(CLASS_KEY)!)).toMatchObject({ others: { gt3: { neubuerger: { race: { points: 100 } } } } });
  });

  it('shows the trophy after the race that wins it, and leads on to the next championship', () => {
    const s = start({ career: { results: [92, 90] } });
    s.tap('Race');
    s.drive(1);
    expect(s.sound.cheer).not.toHaveBeenCalled();
    s.tap('To the trophy', s.total);
    expect(s.sound.cheer).toHaveBeenCalledOnce();
    expect([s.won.hidden, s.menu.hidden, s.career().trophies]).toEqual([false, true, ['bronze']]);
    expect(s.won.all().map((e) => e.textContent)).toEqual(expect.arrayContaining(['Bronze Spray Bottle', 'GT3 championship won', 'On to LMP2']));
    s.tap('On to LMP2', s.won);
    expect([s.won.hidden, s.menu.hidden, s.career().championship, s.game.setClass.mock.lastCall]).toEqual([true, false, 1, ['lmp2']]);
  });

  it('offers a lost race again, a new season, or to drive on', () => {
    const s = start({ career: { results: [92, 60] } });
    s.tap('Race Me Lons again');
    expect([s.game.begin.mock.calls.length, s.career().again, s.career().results]).toEqual([1, true, [92, 60]]);
    s.drive(1);
    s.tap('To the season', s.total);
    expect(s.career().results).toEqual([92, 100]);
    vi.unstubAllGlobals();
    const on = start({ career: { results: [60] } });
    on.tap('Drive on');
    expect(on.career().drivenOn).toBe(false);
    on.tap('Give up bronze?');
    expect([on.career().drivenOn, on.career().race!.track]).toEqual([true, 'lons']);
    vi.unstubAllGlobals();
    const fresh = start({ career: { results: [60] } });
    fresh.tap('New season');
    expect([fresh.career().results, fresh.said()]).toEqual([[], 'For bronze: 90 points in two races, 85 in the other.']);
  });

  it('drops stops already driven only at the second tap on New season', () => {
    const s = start({ career: { results: [60], again: true, race: { track: 'neubuerger', seed: 1, points: [50], counts: true } } });
    s.tap('New season');
    expect(s.career().results).toEqual([60]);
    s.tap('Tap again to drop this race');
    expect([s.career().results, s.career().race]).toEqual([[], undefined]);
  });

  it('fetches its car even where the bar does not offer it, and starts once', async () => {
    const s = start({ classes: ['lmp2'], lay: false });
    let there = () => {};
    s.game.fetchClass.mockReturnValue(new Promise<void>((done) => (there = done)));
    s.press(s.find(s.menu, 'Career'));
    s.tap('Race');
    s.tap('Race');
    expect([s.game.setClass.mock.calls, s.game.begin.mock.calls.length]).toEqual([[], 0]);
    s.game.fetchClass.mockReturnValue(null);
    there();
    await new Promise((done) => setTimeout(done));
    expect([s.game.setClass.mock.calls, s.game.begin.mock.calls.length]).toEqual([[['gt3']], 1]);
  });

  it('says so if its car cannot be had, drives nothing else, and can be tried again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = start({ lay: false });
    s.game.fetchClass.mockImplementation(() => Promise.reject(new Error('offline')));
    s.press(s.find(s.menu, 'Career'));
    s.tap('Race');
    await new Promise((done) => setTimeout(done));
    expect([s.said(), s.game.begin.mock.calls.length, s.career()?.race]).toEqual(['The car could not be loaded. Check the connection.', 0, undefined]);
    // Free drive is as it was.
    s.press(s.find(s.menu, 'Free drive'));
    expect(s.game.setClass).not.toHaveBeenCalled();
    s.press(s.find(s.menu, 'Career'));
    s.game.fetchClass.mockImplementation(() => null);
    s.tap('Race');
    expect([s.game.begin.mock.calls.length, s.career().race!.track]).toEqual([1, 'neubuerger']);
  });

  it('says of a race the address has changed that it does not count', () => {
    const s = start({ career: {}, search: '?seed=3' });
    s.tap('Race');
    s.drive(1);
    expect(s.total.all().find((e) => e.className === 'fresh')).toMatchObject({ hidden: false, textContent: 'Does not count for the career' });
    s.tap('To the season', s.total);
    expect(s.career().results).toEqual([]);
  });

  it('counts with the readout of `?debug`, which changes no stop', () => {
    const s = start({ career: {}, search: '?debug' });
    s.tap('Race');
    s.drive(1);
    expect(s.career().results).toHaveLength(1);
  });

  it('counts a race again that was left uncounted and goes on at the plain address', () => {
    const s = start({ career: { race: { track: 'neubuerger', seed: 1, points: [90, 90, 90, 90], counts: false } } });
    s.tap('Continue race');
    s.drive(1, 4);
    expect(s.career().results).toHaveLength(1);
  });
});

describe('another tab of the browser', () => {
  afterEach(() => vi.unstubAllGlobals());
  const race = { track: 'lons', seed: 3, points: [80], counts: true };

  it('is taken over by a menu, which keeps what is chosen in it', () => {
    const s = setup({ stored: { ...seen, race }, tracks: BUILT });
    expect(s.find(s.menu, 'Continue race')).toBeDefined();
    s.elsewhere(STORAGE_KEY, { seen: true, sound: false, track: 'spank', best: { race: { points: 77 } } });
    expect([s.find(s.menu, 'Continue race'), s.find(s.menu, 'Best 77') !== undefined, s.sound.on]).toEqual([undefined, true, true]);
    s.press(s.find(s.menu, 'Sound on'));
    expect(s.read()).toMatchObject({ sound: false, track: 'lons', best: { race: { points: 77 } } });
    expect(s.read().race).toBeUndefined();
  });

  it('changes nothing in a stop, which in turn undoes nothing of it; the menu then shows both', () => {
    const s = setup({ stored: seen });
    s.press(s.find(s.menu, 'Race'));
    s.game.round.phase = 'stopped';
    s.elsewhere(CAREER_KEY, { tab: 'career', career: { ...newCareer(['bronze']), championship: 1, results: [92] } });
    s.elsewhere(STORAGE_KEY, { seen: true, best: { normal: { points: 88 } } });
    expect(s.overlay.classes.has('covered')).toBe(false);
    s.finish();
    const kept = JSON.parse(s.kept.get(CAREER_KEY)!) as { career: Career };
    expect([kept.career.trophies, kept.career.results, s.read().best.normal, s.read().race!.points]).toEqual([['bronze'], [92], { points: 88 }, [100]]);
    s.app.menu();
    expect(s.find(s.menu, 'Best 88')).toBeDefined();
    // A Quick Stop with less is no new best.
    s.play();
    expect(s.app.best(80)).toBe(false);
  });

  it('brings the scene to the race the career has come to', () => {
    const s = setup({ stored: seen, career: {}, tracks: BUILT, classes: OFFERED });
    expect(s.game.setTrack.mock.lastCall).toEqual(['neubuerger']);
    s.elsewhere(CAREER_KEY, { tab: 'free', career: { ...newCareer(['bronze']), championship: 1 } });
    expect([s.game.setTrack.mock.lastCall, s.game.setClass.mock.lastCall, s.menu.all().find((e) => e.className === 'page career')!.hidden]).toEqual([['nightona'], ['lmp2'], false]);
  });
});

describe('a new race whose car is still to be fetched', () => {
  afterEach(() => (vi.unstubAllGlobals(), vi.restoreAllMocks()));
  const race = { track: 'lons', seed: 3, points: [80], counts: true };

  it('drops the race there is only once the car is there', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const comes of [true, false]) {
      const s = setup({ stored: { ...seen, race: { ...race, points: [] } }, classes: OFFERED });
      let [come, fail] = [() => {}, () => {}];
      s.game.fetchClass.mockImplementation((...[id]: unknown[]) => (id === 'gt3' ? new Promise<void>((yes, no) => ([come, fail] = [yes, () => no(new Error('no connection'))])) : null));
      s.press(s.menu.all().find((e) => e.className === 'class-bar')!.children[0]!);
      s.press(s.find(s.menu, 'New race'));
      expect([s.read().race!.seed, s.game.begin.mock.calls.length]).toEqual([3, 0]);
      if (comes) s.game.fetchClass.mockReturnValue(null);
      (comes ? come : fail)();
      await new Promise((done) => setTimeout(done));
      const now = JSON.parse(s.kept.get(CLASS_KEY)!) as { race?: { seed: number; car: string } };
      if (comes) expect([now.race, s.game.begin.mock.calls.length]).toMatchObject([{ seed: 9, car: 'gt3' }, 1]);
      else expect([s.read().race?.seed, s.menu.hidden, s.game.begin.mock.calls.length]).toEqual([3, false, 0]);
      vi.unstubAllGlobals();
    }
  });
});

describe('a tap on a way to play while its car is fetched', () => {
  afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals(), vi.restoreAllMocks()));
  /** The GT3 comes, or fails, when it is told to; the others are there. */
  const start = (o: Parameters<typeof setup>[0] = {}) => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = setup({ stored: seen, classes: OFFERED, tracks: BUILT, ...o });
    let there = false;
    let [yes, no] = [() => {}, () => {}];
    s.game.fetchClass.mockImplementation((...[id]: unknown[]) => (id !== 'gt3' || there ? null : new Promise<void>((done, fail) => ([yes, no] = [done, () => fail(new Error('offline'))]))));
    const settle = () => vi.advanceTimersByTimeAsync(1);
    const chosen = () => s.menu.all().find((e) => e.className === 'class-bar')!.children.find((b) => b.attributes['aria-pressed'] === 'true')!.textContent;
    const come = () => ((there = true), yes(), settle());
    const fail = () => (no(), settle());
    const press = (words: string) => (vi.advanceTimersByTime(500), s.press(s.find(s.menu, words)));
    const says = (words: string) => s.find(s.menu, words) !== undefined;
    return { ...s, come, fail, press, says, chosen, page: s.menu.all().find((e) => e.className === 'page career')! };
  };

  it('is answered in the line of what was tapped, and starts once', async () => {
    const s = start();
    s.press('GT3');
    expect(s.says('Fetching the car\u2026')).toBe(false);
    s.press('Quick Stop');
    s.press('Quick Stop');
    expect([s.find(s.menu, 'Fetching the car\u2026') === s.find(s.menu, 'Quick Stop'), s.says('One pit stop')]).toEqual([true, false]);
    // The later one of two is meant.
    s.press('Race');
    expect([s.find(s.menu, 'Fetching the car\u2026') === s.find(s.menu, 'Race'), s.says('One pit stop')]).toEqual([true, true]);
    await s.come();
    expect([s.game.begin.mock.calls.length, s.app.race() !== null, s.menu.hidden]).toEqual([1, true, true]);
  });

  it('waits no longer than 15 seconds, then is back with the former car, and says so until something is chosen', async () => {
    const s = start();
    s.press('Hypercar');
    s.press('GT3');
    // From when it is first asked for: half a second before this tap.
    s.press('Quick Stop');
    await vi.advanceTimersByTimeAsync(14_400);
    expect([s.says('Fetching the car\u2026'), s.chosen()]).toEqual([true, 'GT3']);
    await vi.advanceTimersByTimeAsync(200);
    expect([s.says('GT3 could not be loaded'), s.chosen(), s.game.begin.mock.calls.length, s.menu.hidden]).toEqual([true, 'Hypercar', 0, false]);
    // Late, but it came: the next time it is there at once.
    await s.come();
    expect([s.chosen(), s.game.begin.mock.calls.length]).toEqual(['Hypercar', 0]);
    s.press('GT3');
    expect(s.says('GT3 could not be loaded')).toBe(false);
    s.press('Quick Stop');
    expect([s.game.setClass.mock.lastCall, s.game.begin.mock.calls.length]).toEqual([['gt3'], 1]);
  });

  it('is dropped by another tab of the menu, a choice or the instructions', async () => {
    for (const other of ['Career', 'LMP2', 'How to play']) {
      const s = start();
      s.press('GT3');
      s.press('Quick Stop');
      s.press(other);
      await s.come();
      expect([other, s.game.begin.mock.calls.length]).toEqual([other, 0]);
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('leaves the career as it is where its car takes too long', async () => {
    const s = start();
    s.press('Career');
    const race = s.page.all().find((e) => e.className.startsWith('primary'))!;
    vi.advanceTimersByTime(500);
    race.dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
    expect(s.find(s.page, 'Fetching the car\u2026')).toBe(race);
    await vi.advanceTimersByTimeAsync(15_100);
    expect(s.find(s.page, 'The car could not be loaded. Check the connection.')).toBeDefined();
    expect((JSON.parse(s.kept.get(CAREER_KEY)!) as { career: Career }).career.race).toBeUndefined();
  });

  it('never makes the car or the track of the career the choice of Free drive', async () => {
    const race = { track: 'spank', seed: 3, points: [], counts: true, car: 'gt3' };
    const s = start({ career: { championship: 2, trophies: ['bronze', 'silver'] }, stored: { ...seen, track: 'spank' }, classesStored: { car: 'gt3', others: {}, race } });
    expect([s.game.setTrack.mock.lastCall, s.game.setClass.mock.lastCall]).toEqual([['nightona'], ['hypercar']]);
    s.press('Free drive');
    await s.fail();
    expect([s.says('GT3 could not be loaded'), s.chosen(), s.game.setClass.mock.lastCall, s.read().track]).toEqual([true, 'LMP2', ['lmp2'], 'spank']);
    vi.unstubAllGlobals();
    vi.useRealTimers();
    // A track that cannot be built, after the career's was shown.
    const t = start({ stored: { ...seen, track: 'spank' }, career: {}, classes: ['lmp2'] });
    t.game.setTrack.mockImplementation((...[id]: unknown[]) => {
      if (id === 'spank') throw new Error('no memory');
    });
    t.press('Free drive');
    expect([t.read().track, t.game.setTrack.mock.lastCall, t.says('Spank-Old-Champs could not be loaded')]).toEqual(['lons', ['lons'], true]);
  });
});
