import { describe, expect, it } from 'vitest';
import { STORAGE_KEY, createStorage, defaults, improve } from './storage.ts';

function memory(text?: string) {
  const kept = new Map<string, string>(text === undefined ? [] : [[STORAGE_KEY, text]]);
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
}

describe('what is kept on the device', () => {
  it('starts with the defaults and remembers', () => {
    const store = memory();
    const storage = createStorage(() => store);
    expect(storage.load()).toEqual(defaults());
    const saved = { sound: false, seen: true, best: { hard: { points: 71 }, race: { points: 64 } }, race: { seed: 5, points: [70, 80], counts: true } };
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
    expect(saved).toEqual({ sound: true, seen: true, best: { normal: { points: 88 }, hard: { points: 51 } } });
    storage.save(saved);
    expect(storage.load()).toEqual(saved);
  });

  it('drops a damaged race and keeps the rest', () => {
    const text = '{"seen":true,"best":{"normal":{"points":88}},"race":{"seed":"x","points":[1]}}';
    expect(createStorage(() => memory(text)).load()).toEqual({ sound: true, seen: true, best: { normal: { points: 88 } } });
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

  it('takes a new best per way to play, only when there are more points', () => {
    const saved = defaults();
    expect(improve(saved, 'normal', 0)).toBe(false);
    expect(improve(saved, 'normal', 60)).toBe(true);
    expect(improve(saved, 'normal', 60)).toBe(false);
    expect(improve(saved, 'hard', 40)).toBe(true);
    expect(saved.best).toEqual({ normal: { points: 60 }, hard: { points: 40 } });
  });
});
