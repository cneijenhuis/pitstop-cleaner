import { describe, expect, it } from 'vitest';
import { newCareer, startDue } from './career/career.ts';
import { AWAY_KEY, CAREER_KEY, CLASS_KEY, STORAGE_KEY, bestsOf, createStorage, defaults, improve } from './storage.ts';
import type { Saved } from './storage.ts';

function memory(text?: string) {
  const kept = new Map<string, string>(text === undefined ? [] : [[STORAGE_KEY, text]]);
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
}

describe('what is kept on the device', () => {
  it('starts with the defaults and remembers', () => {
    const store = memory();
    const storage = createStorage(() => store);
    expect(storage.load()).toEqual(defaults());
    const saved = { sound: false, seen: true, track: 'spank' as const, car: 'lmp2' as const, raceCar: 'lmp2' as const, others: {}, best: { hard: { points: 71 }, race: { points: 64 } }, away: { spank: { normal: { points: 55 } } }, race: { track: 'spank' as const, seed: 5, points: [70, 80], counts: true }, tab: 'career' as const, career: startDue({ ...newCareer(['bronze']), championship: 1, results: [91] }, 3) };
    storage.save(saved);
    expect(createStorage(() => store).load()).toEqual(saved);
  });

  it('keeps the points of a best stored with a grade by an older version', () => {
    const text = '{"level":"hard","sound":true,"seen":true,"best":{"normal":{"points":96,"grade":"S"},"hard":{"points":43,"grade":"D"}}}';
    expect(createStorage(() => memory(text)).load().best).toEqual({ normal: { points: 96 }, hard: { points: 43 } });
  });

  it('starts with the defaults on damaged text', () => {
    for (const text of ['{', 'null', '3', '"x"', '[]', '{"level":"easy","sound":"no","best":{"normal":{"points":"9","grade":"S"},"hard":{"points":900}}}']) {
      expect(createStorage(() => memory(text)).load()).toEqual(defaults());
    }
  });

  it('keeps a Normal best of an older version as Quick Stop\'s, and a Hard one unseen', () => {
    const store = memory('{"level":"hard","sound":true,"seen":true,"best":{"normal":{"points":88},"hard":{"points":51}}}');
    const storage = createStorage(() => store);
    const saved = storage.load();
    expect(saved).toEqual({ ...defaults(), seen: true, best: { normal: { points: 88 }, hard: { points: 51 } } });
    storage.save(saved);
    expect(storage.load()).toEqual(saved);
  });

  it('drops a damaged race and keeps the rest', () => {
    const text = '{"seen":true,"best":{"normal":{"points":88}},"race":{"seed":"x","points":[1]}}';
    expect(createStorage(() => memory(text)).load()).toEqual({ ...defaults(), seen: true, best: { normal: { points: 88 } } });
  });

  it('gives what was kept while there was one track to Me Lons, the other tracks none', () => {
    const text = '{"seen":true,"best":{"normal":{"points":88},"race":{"points":61}},"race":{"seed":4,"points":[70],"counts":true}}';
    const saved = createStorage(() => memory(text)).load();
    expect(bestsOf(saved, 'lons')).toEqual({ normal: { points: 88 }, race: { points: 61 } });
    expect([bestsOf(saved, 'spank'), saved.track, saved.race!.track]).toEqual([{}, 'lons', 'lons']);
  });

  it('is not disturbed by damaged tracks', () => {
    for (const [track, away] of [['"monza"', '7'], ['3', 'null'], ['"imola"', '{"spank":"x","monza":{"normal":{"points":5}},"nightona":{"normal":{"points":101}}}']] as const) {
      const store = memory(`{"seen":true,"track":${track}}`);
      store.setItem(AWAY_KEY, away);
      expect(createStorage(() => store).load()).toEqual({ ...defaults(), seen: true });
    }
  });

  it('keeps the bests of other tracks through a version from before the tracks', () => {
    const store = memory();
    const storage = createStorage(() => store);
    storage.save({ ...defaults(), best: { normal: { points: 88 } }, away: { spank: { normal: { points: 55 } } } });
    // What that version writes back: only what it knows.
    store.setItem(STORAGE_KEY, '{"sound":true,"seen":true,"best":{"normal":{"points":90}}}');
    expect(storage.load()).toEqual({ ...defaults(), seen: true, best: { normal: { points: 90 } }, away: { spank: { normal: { points: 55 } } } });
  });

  it('loses only the damaged one of its two keys', () => {
    const store = memory('{"seen":true}');
    store.setItem(AWAY_KEY, '{');
    expect(createStorage(() => store).load()).toEqual({ ...defaults(), seen: true });
    store.setItem(STORAGE_KEY, '{');
    store.setItem(AWAY_KEY, '{"spank":{"race":{"points":30}}}');
    expect(createStorage(() => store).load()).toEqual({ ...defaults(), away: { spank: { race: { points: 30 } } } });
  });

  it('goes on where storage is refused', () => {
    const refused = createStorage(() => {
      throw new Error('SecurityError');
    });
    expect(refused.load()).toEqual(defaults());
    expect(() => refused.save(defaults())).not.toThrow();
    const full = createStorage(() => ({ getItem: () => null, setItem: () => void JSON.parse('{') }));
    expect(() => full.save(defaults())).not.toThrow();
  });

  it('takes a new best per track and way to play, only when there are more points', () => {
    const saved = defaults();
    expect(improve(saved, 'lons', 'normal', 0)).toBe(false);
    expect(improve(saved, 'lons', 'normal', 60)).toBe(true);
    expect(improve(saved, 'lons', 'normal', 60)).toBe(false);
    expect(improve(saved, 'lons', 'hard', 40)).toBe(true);
    expect(improve(saved, 'spank', 'normal', 30)).toBe(true);
    expect(improve(saved, 'spank', 'race', 20)).toBe(true);
    expect(saved.best).toEqual({ normal: { points: 60 }, hard: { points: 40 } });
    expect(saved.away).toEqual({ spank: { normal: { points: 30 }, race: { points: 20 } } });
  });
});

describe('classes', () => {
  const race = { track: 'spank' as const, seed: 5, points: [70], counts: true };

  /** What a version without classes does: reads its two keys, knows only its own fields, and writes them back. */
  function older(store: Pick<Storage, 'getItem' | 'setItem'>, change: (data: Record<string, unknown>) => void): void {
    const { sound, seen, track, best, race: left } = JSON.parse(store.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    const kept = left as typeof race | undefined;
    const data = { sound, seen, track, best, race: kept && { track: kept.track, seed: kept.seed, points: kept.points, counts: kept.counts } };
    change(data);
    store.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  it('keeps bests by track and class, those of before being the LMP2\u2019s', () => {
    const store = memory(JSON.stringify({ seen: true, best: { normal: { points: 88 } } }));
    const storage = createStorage(() => store);
    const saved = storage.load();
    expect([saved.car, bestsOf(saved, 'lons').normal, bestsOf(saved, 'lons', 'gt3').normal]).toEqual(['lmp2', { points: 88 }, undefined]);
    expect(improve(saved, 'lons', 'normal', 40, 'hypercar')).toBe(true);
    saved.car = 'hypercar';
    storage.save(saved);
    const again = storage.load();
    expect([again.car, bestsOf(again, 'lons', 'hypercar').normal, bestsOf(again, 'lons').normal]).toEqual(['hypercar', { points: 40 }, { points: 88 }]);
  });

  it('keeps a race of another class, and the bests of the classes, over a version without them', () => {
    const store = memory();
    const storage = createStorage(() => store);
    storage.save({ ...defaults(), car: 'hypercar', others: { hypercar: { spank: { race: { points: 30 } } } }, race, raceCar: 'hypercar' });
    // The older version does not see the race, so it cannot drive it on with an LMP2.
    older(store, (data) => {
      expect(data.race).toBeUndefined();
      data.best = { normal: { points: 77 } };
    });
    const saved = storage.load();
    expect([saved.race, saved.raceCar, saved.car, saved.others.hypercar, saved.best.normal]).toEqual([race, 'hypercar', 'hypercar', { spank: { race: { points: 30 } } }, { points: 77 }]);
    // A race begun there is the newer one, and an LMP2's.
    older(store, (data) => (data.race = { ...race, seed: 9 }));
    const newer = storage.load();
    expect([newer.race?.seed, newer.raceCar]).toEqual([9, 'lmp2']);
    storage.save(newer);
    expect(storage.load().race?.seed).toBe(9);
    expect(store.getItem(CLASS_KEY)).not.toContain('"race":{"track"');
  });

  it('starts with the LMP2 on damaged text of the classes, and keeps the rest', () => {
    for (const text of ['{', 'null', '{"car":"f1","others":7,"race":{"car":"f1"}}']) {
      const store = memory();
      createStorage(() => store).save({ ...defaults(), seen: true });
      store.setItem(CLASS_KEY, text);
      expect(createStorage(() => store).load()).toEqual({ ...defaults(), seen: true });
    }
  });

  it('keeps the career, its race and the race outside it apart, over a version without a career', () => {
    const store = memory();
    const storage = createStorage(() => store);
    const career = startDue({ ...newCareer(), results: [92, 86] }, 3);
    storage.save({ ...defaults(), race, raceCar: 'hypercar', career, tab: 'career' });
    // Rewrites the keys it knows.
    const own = store.getItem(CAREER_KEY);
    older(store, (data) => (data.seen = true));
    store.setItem(CLASS_KEY, '{"car":"lmp2","others":{}}');
    expect(store.getItem(CAREER_KEY)).toBe(own);
    const saved = storage.load();
    expect([saved.career, saved.tab, saved.race, saved.seen]).toEqual([career, 'career', undefined, true]);
  });

  it('begins a new career on damaged text, and keeps the rest', () => {
    for (const text of ['{', 'null', '7', '{"tab":4,"career":{"championship":"x"}}']) {
      const store = memory();
      createStorage(() => store).save({ ...defaults(), seen: true, race, best: { normal: { points: 9 } } });
      store.setItem(CAREER_KEY, text);
      expect(createStorage(() => store).load()).toEqual({ ...defaults(), seen: true, race, best: { normal: { points: 9 } } });
    }
  });
});

describe('two tabs of the browser', () => {
  const race = { track: 'spank' as const, seed: 5, points: [70], counts: true };
  /** Both have read the same. */
  const two = (start = defaults()) => {
    const store = memory();
    createStorage(() => store).save(start);
    const tabs = [createStorage(() => store), createStorage(() => store)] as const;
    const [a, b] = tabs.map((t) => t.load()) as [Saved, Saved];
    return { store, tabs, a, b, now: () => createStorage(() => store).load() };
  };

  it('keep the better of their bests, whoever writes last', () => {
    const { tabs, a, b, now } = two();
    improve(a, 'lons', 'normal', 80);
    improve(a, 'spank', 'race', 60, 'gt3');
    improve(b, 'lons', 'normal', 70);
    improve(b, 'nightona', 'race', 50);
    tabs[0].save(a);
    tabs[1].save(b);
    expect([bestsOf(now(), 'lons'), bestsOf(now(), 'spank', 'gt3'), bestsOf(now(), 'nightona')]).toEqual([{ normal: { points: 80 } }, { race: { points: 60 } }, { race: { points: 50 } }]);
    // Then 75 is no new best here either.
    tabs[1].refresh(b);
    expect(improve(b, 'lons', 'normal', 75)).toBe(false);
  });

  it('do not undo a race of the career, a season or a trophy of each other', () => {
    const { tabs, a, b, now } = two({ ...defaults(), career: { ...newCareer(), results: [92, 91] } });
    // The one is in a stop of the third race while the other wins with it, and goes on.
    b.career = startDue(b.career, 3);
    tabs[1].save(b);
    a.career = { ...newCareer(['bronze']), championship: 1, results: [95] };
    tabs[0].save(a);
    b.career = { ...b.career, race: { ...b.career.race!, points: [50, 50] } };
    tabs[1].save(b);
    tabs[1].save(b);
    expect(now().career).toEqual(a.career);
    // It plays on with its own until it is back in the menu.
    expect(b.career.race!.points).toEqual([50, 50]);
    tabs[1].adopt(b);
    expect(b.career).toEqual(a.career);
  });

  it('leave a race outside the career as the one that drove it left it', () => {
    const { tabs, a, b, now } = two({ ...defaults(), race, raceCar: 'gt3' });
    delete a.race;
    tabs[0].save(a);
    // The sound switched off, nothing driven: the finished race does not come back.
    b.sound = false;
    tabs[1].save(b);
    expect([now().race, now().sound]).toEqual([undefined, false]);
    tabs[1].adopt(b);
    b.race = { ...race, seed: 8 };
    tabs[1].save(b);
    tabs[0].save(a);
    expect(now().race?.seed).toBe(8);
  });

  it('lose nothing where the storage is emptied, damaged or full', () => {
    const { store, tabs, a } = two({ ...defaults(), career: { ...newCareer(), results: [92] }, race });
    store.setItem(CAREER_KEY, '');
    store.setItem(STORAGE_KEY, '');
    tabs[0].adopt(a);
    tabs[0].save(a);
    expect([a.career.results, a.race, tabs[1].load().career.results]).toEqual([[92], race, [92]]);
    const { setItem } = store;
    a.career = { ...a.career, results: [92, 90] };
    store.setItem = () => {
      throw new Error('full');
    };
    tabs[0].save(a);
    tabs[0].adopt(a);
    expect(a.career.results).toEqual([92, 90]);
    store.setItem = setItem;
    tabs[0].save(a);
    expect(tabs[1].load().career.results).toEqual([92, 90]);
  });
});
