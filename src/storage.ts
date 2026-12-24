/*
 * What is kept on the device. Storage that is missing, refused or full of something else never disturbs the
 * game: it starts with the defaults.
 */
import type { Level } from './dirt/levels.ts';
import { GRADES } from './score/score.ts';
import type { Grade } from './score/score.ts';

export const STORAGE_KEY = 'pitstop-cleaner';

export interface Best {
  points: number;
  grade: Grade;
}

export interface Saved {
  /** The difficulty used last. */
  level: Level;
  sound: boolean;
  /** The instructions have been seen. */
  seen: boolean;
  best: Partial<Record<Level, Best>>;
}

export const defaults = (): Saved => ({ level: 'normal', sound: true, seen: false, best: {} });

function parse(text: string): Saved {
  const saved = defaults();
  const data = JSON.parse(text) as Partial<Record<keyof Saved, unknown>> | null;
  if (typeof data !== 'object' || data === null) return saved;
  if (data.level === 'hard') saved.level = 'hard';
  if (data.sound === false) saved.sound = false;
  if (data.seen === true) saved.seen = true;
  for (const level of ['normal', 'hard'] as const) {
    const best = (data.best as Partial<Record<Level, Partial<Best>>> | undefined)?.[level];
    const points = best?.points;
    const grade = GRADES.find(([g]) => g === best?.grade)?.[0];
    if (typeof points === 'number' && points >= 0 && points <= 100 && grade) saved.best[level] = { points, grade };
  }
  return saved;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** `store` is asked for each time: merely touching `localStorage` can throw. */
export function createStorage(store: () => Store = () => window.localStorage) {
  return {
    load(): Saved {
      try {
        const text = store().getItem(STORAGE_KEY);
        return text ? parse(text) : defaults();
      } catch {
        return defaults();
      }
    },
    save(saved: Saved): void {
      try {
        store().setItem(STORAGE_KEY, JSON.stringify(saved));
      } catch {
        // Then it is forgotten with the page.
      }
    },
  };
}

/** Takes a stop's points into the bests; true if they beat what was there. */
export function improve(saved: Saved, level: Level, points: number, grade: Grade): boolean {
  if (points <= (saved.best[level]?.points ?? 0)) return false;
  saved.best[level] = { points, grade };
  return true;
}
