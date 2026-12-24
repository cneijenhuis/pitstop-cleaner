/*
 * What is kept on the device. Storage that is missing, refused or full of something else never disturbs the
 * game: it starts with the defaults.
 */
import type { Level } from './dirt/levels.ts';
import { parseRace } from './race/course.ts';
import type { Race } from './race/course.ts';

export const STORAGE_KEY = 'pitstop-cleaner';

export interface Best {
  points: number;
}

/** `normal` and `hard`: single stops (Quick Stop is `normal`; `hard` is kept, not shown). `race`: a whole race. */
export type BestOf = Level | 'race';

export interface Saved {
  sound: boolean;
  /** The instructions have been seen. */
  seen: boolean;
  best: Partial<Record<BestOf, Best>>;
  /** The race left unfinished. */
  race?: Race;
}

export const defaults = (): Saved => ({ sound: true, seen: false, best: {} });

function parse(text: string): Saved {
  const saved = defaults();
  const data = JSON.parse(text) as Partial<Record<keyof Saved, unknown>> | null;
  if (typeof data !== 'object' || data === null) return saved;
  if (data.sound === false) saved.sound = false;
  if (data.seen === true) saved.seen = true;
  for (const of of ['normal', 'hard', 'race'] as const) {
    // Older versions stored a grade beside them.
    const points = (data.best as Partial<Record<BestOf, Partial<Best>>> | undefined)?.[of]?.points;
    if (typeof points === 'number' && points >= 0 && points <= 100) saved.best[of] = { points };
  }
  const race = parseRace(data.race);
  if (race) saved.race = race;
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

/** Takes points into the bests; true if they beat what was there. */
export function improve(saved: Saved, of: BestOf, points: number): boolean {
  if (points <= (saved.best[of]?.points ?? 0)) return false;
  saved.best[of] = { points };
  return true;
}
