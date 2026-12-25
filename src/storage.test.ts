import { describe, expect, it } from 'vitest';
import { AWAY_KEY, STORAGE_KEY, bestsOf, createStorage, defaults, improve } from './storage.ts';

function memory(text?: string) {
  const kept = new Map<string, string>(text === undefined ? [] : [[STORAGE_KEY, text]]);
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
}

describe('what is kept on the device', () => {
  it('starts with the defaults and remembers', () => {
    const store = memory();
    const storage = createStorage(() => store);
    expect(storage.load()).toEqual(defaults());
    const saved = { sound: false, seen: true, track: 'spank' as const, best: { hard: { points: 71 }, race: { points: 64 } }, away: { spank: { normal: { points: 55 } } }, race: { track: 'spank' as const, seed: 5, points: [70, 80], counts: true } };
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
    expect(saved).toEqual({ sound: true, seen: true, track: 'lons', best: { normal: { points: 88 }, hard: { points: 51 } }, away: {} });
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
    for (const [track, away] of [['"monza"', '7'], ['3', 'null'], ['"nightona"', '{"spank":"x","monza":{"normal":{"points":5}},"nightona":{"normal":{"points":101}}}']] as const) {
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
