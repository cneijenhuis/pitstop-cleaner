/*
 * What is kept on the device. Storage that is missing, refused or full of something else never disturbs the
 * game: it starts with the defaults.
 */
import type { Level } from './dirt/levels.ts';
import { parseRace } from './race/course.ts';
import type { Race } from './race/course.ts';
import { isTrack, TRACKS } from './track/list.ts';
import type { TrackId } from './track/list.ts';

export const STORAGE_KEY = 'pitstop-cleaner';
/**
 * The bests of the tracks other than Me Lons, apart: a version from before the tracks, opened again, rewrites the
 * first key with only what it knows.
 */
export const AWAY_KEY = 'pitstop-cleaner-tracks';

export interface Best {
  points: number;
}

/** `normal` and `hard`: single stops (Quick Stop is `normal`; `hard` is kept, not shown). `race`: a whole race. */
export type BestOf = Level | 'race';

export type Bests = Partial<Record<BestOf, Best>>;

export interface Saved {
  sound: boolean;
  /** The instructions have been seen. */
  seen: boolean;
  /** The track chosen. */
  track: TrackId;
  /** The bests of Me Lons, where they were kept while it was the only track. */
  best: Bests;
  /** The bests of the other tracks. */
  away: Partial<Record<TrackId, Bests>>;
  /** The race left unfinished. */
  race?: Race;
}

export const defaults = (): Saved => ({ sound: true, seen: false, track: 'lons', best: {}, away: {} });

export const bestsOf = (saved: Saved, track: TrackId): Readonly<Bests> => (track === 'lons' ? saved.best : (saved.away[track] ?? {}));

function parseBests(data: unknown): Bests {
  const bests: Bests = {};
  for (const of of ['normal', 'hard', 'race'] as const) {
    // Older versions stored a grade beside them.
    const points = (data as Partial<Record<BestOf, Partial<Best>>> | null | undefined)?.[of]?.points;
    if (typeof points === 'number' && points >= 0 && points <= 100) bests[of] = { points };
  }
  return bests;
}

function parse(text: string): Saved {
  const saved = defaults();
  const data = JSON.parse(text) as Partial<Record<keyof Saved, unknown>> | null;
  if (typeof data !== 'object' || data === null) return saved;
  if (data.sound === false) saved.sound = false;
  if (data.seen === true) saved.seen = true;
  if (isTrack(data.track)) saved.track = data.track;
  saved.best = parseBests(data.best);
  const race = parseRace(data.race);
  if (race) saved.race = race;
  return saved;
}

function parseAway(text: string): Saved['away'] {
  const data = JSON.parse(text) as Partial<Record<TrackId, unknown>> | null;
  const away: Saved['away'] = {};
  // Also those of tracks that this version does not offer: they are kept.
  for (const { id } of TRACKS) {
    if (id === 'lons') continue;
    const bests = parseBests(data?.[id]);
    if (Object.keys(bests).length) away[id] = bests;
  }
  return away;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** `store` is asked for each time: merely touching `localStorage` can throw. */
export function createStorage(store: () => Store = () => window.localStorage) {
  /** What is under a key, or the fallback: damage to one does not take the other with it. */
  const read = <T>(key: string, parsed: (text: string) => T, fallback: () => T): T => {
    try {
      const text = store().getItem(key);
      return text ? parsed(text) : fallback();
    } catch {
      return fallback();
    }
  };
  return {
    load(): Saved {
      return { ...read(STORAGE_KEY, parse, defaults), away: read(AWAY_KEY, parseAway, () => ({})) };
    },
    save({ away, ...rest }: Saved): void {
      try {
        store().setItem(STORAGE_KEY, JSON.stringify(rest));
        store().setItem(AWAY_KEY, JSON.stringify(away));
      } catch {
        // Then it is forgotten with the page.
      }
    },
  };
}

/** Takes points into the bests of a track; true if they beat what was there. */
export function improve(saved: Saved, track: TrackId, of: BestOf, points: number): boolean {
  if (points <= (bestsOf(saved, track)[of]?.points ?? 0)) return false;
  const bests = track === 'lons' ? saved.best : (saved.away[track] ??= {});
  bests[of] = { points };
  return true;
}
