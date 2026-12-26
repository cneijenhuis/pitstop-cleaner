/*
 * What is kept on the device. Storage that is missing, refused or full of something else never disturbs the
 * game: it starts with the defaults.
 */
import { CLASS_IDS, isClass } from './cars/list.ts';
import type { ClassId } from './cars/shape.ts';
import { mergeCareers, newCareer, parseCareer } from './career/career.ts';
import type { Career } from './career/career.ts';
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

/**
 * All that is of the classes beside the LMP2, apart for the same reason: the class chosen, their bests, and a race
 * of theirs left unfinished, which a version without classes would else drive on with an LMP2.
 */
export const CLASS_KEY = 'pitstop-cleaner-classes';

/** The career with its own unfinished race, and the menu's tab: versions without a career leave it alone. */
export const CAREER_KEY = 'pitstop-cleaner-career';

/** The menu's tabs. */
export type Tab = 'free' | 'career';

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
  /** The class chosen. */
  car: ClassId;
  /** The bests of LMP2 on Me Lons, where they were kept while it was the only track. */
  best: Bests;
  /** The bests of LMP2 on the other tracks. */
  away: Partial<Record<TrackId, Bests>>;
  /** The bests of the other classes, by track. */
  others: Partial<Record<ClassId, Partial<Record<TrackId, Bests>>>>;
  /** The race left unfinished, and the class it is driven in. */
  race?: Race;
  raceCar: ClassId;
  /** The tab used last. */
  tab: Tab;
  career: Career;
}

export const defaults = (): Saved => ({ sound: true, seen: false, track: 'lons', car: 'lmp2', best: {}, away: {}, others: {}, raceCar: 'lmp2', tab: 'free', career: newCareer() });

export const bestsOf = (saved: Saved, track: TrackId, car: ClassId = 'lmp2'): Readonly<Bests> => {
  if (car !== 'lmp2') return saved.others[car]?.[track] ?? {};
  return track === 'lons' ? saved.best : (saved.away[track] ?? {});
};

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

interface Classes {
  car: ClassId;
  others: Saved['others'];
  race?: { car: ClassId; race: Race };
}

function parseClasses(text: string): Classes {
  const data = JSON.parse(text) as { car?: unknown; others?: Partial<Record<ClassId, unknown>>; race?: { car?: unknown } } | null;
  const classes: Classes = { car: isClass(data?.car) ? data.car : 'lmp2', others: {} };
  for (const car of CLASS_IDS) {
    if (car === 'lmp2') continue;
    const of = data?.others?.[car] as Partial<Record<TrackId, unknown>> | undefined;
    for (const { id } of TRACKS) {
      const bests = parseBests(of?.[id]);
      if (Object.keys(bests).length) (classes.others[car] ??= {})[id] = bests;
    }
  }
  const race = parseRace(data?.race);
  const car = data?.race?.car;
  if (race && isClass(car) && car !== 'lmp2') classes.race = { car, race };
  return classes;
}

function parseCareerKey(text: string): Pick<Saved, 'tab' | 'career'> {
  const data = JSON.parse(text) as { tab?: unknown; career?: unknown } | null;
  return { tab: data?.tab === 'career' ? 'career' : 'free', career: parseCareer(data?.career) };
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
  const there = (key: string): boolean => read(key, () => true, () => false);
  /** What this page and the storage last agreed on: more than that in the storage is of another tab. */
  let base: Pick<Saved, 'race' | 'raceCar' | 'career'> | null = null;
  /** The last write went through, so that the storage is no older than the page. */
  let written = true;
  const raceOf = ({ race, raceCar }: Pick<Saved, 'race' | 'raceCar'>) => JSON.stringify(race ? [raceCar, race.track, race.seed, race.points, race.counts] : null);
  /** The better of both bests, in `saved`. */
  const takeBests = (saved: Saved, stored: Saved): void => {
    for (const car of CLASS_IDS) {
      for (const { id } of TRACKS) {
        for (const of of ['normal', 'hard', 'race'] as const) {
          const best = bestsOf(stored, id, car)[of];
          if (best) improve(saved, id, of, best.points, car);
        }
      }
    }
  };
  const storage = {
    load(): Saved {
      const saved = storage.read();
      base = { race: saved.race, raceCar: saved.raceCar, career: saved.career };
      return saved;
    },
    read(): Saved {
      const saved = { ...read(STORAGE_KEY, parse, defaults), away: read(AWAY_KEY, parseAway, () => ({})) };
      const { car, others, race } = read(CLASS_KEY, parseClasses, (): Classes => ({ car: 'lmp2', others: {} }));
      Object.assign(saved, { car, others }, read(CAREER_KEY, parseCareerKey, () => ({ tab: 'free' as const, career: newCareer() })));
      // A race under the first key is the newer one: only a version without classes leaves both.
      if (!saved.race && race) Object.assign(saved, { race: race.race, raceCar: race.car });
      return saved;
    },
    /** Takes in bests that another tab has reached meanwhile, so that a new one is one. */
    refresh(saved: Saved): void {
      takeBests(saved, storage.read());
    },
    /** Takes over what another tab has done; what is chosen here stays. Without a storage nothing changes. */
    adopt(saved: Saved): void {
      if (!written) return;
      const stored = storage.read();
      takeBests(saved, stored);
      if (there(STORAGE_KEY)) {
        delete saved.race;
        Object.assign(saved, { raceCar: stored.raceCar }, stored.race && { race: stored.race });
      }
      if (there(CAREER_KEY)) saved.career = stored.career;
      base = { race: saved.race, raceCar: saved.raceCar, career: saved.career };
    },
    /**
     * Writes all of it. Another tab may have written since: its bests, trophies and finished races are kept, and its
     * race outside the career unless there was one driven here. `saved` keeps its own race and career until `adopt`.
     */
    save(saved: Saved): void {
      const stored = storage.read();
      takeBests(saved, stored);
      const { away, car, others, tab, race: ownRace, raceCar: ownCar, career: ownCareer, ...rest } = saved;
      let [race, raceCar, career] = [ownRace, ownCar, ownCareer];
      let next = base;
      if (base && there(STORAGE_KEY) && raceOf(saved) === raceOf(base)) ({ race, raceCar } = stored);
      else next &&= { ...next, race, raceCar };
      if (base && there(CAREER_KEY)) {
        const merged = mergeCareers(base.career, stored.career, career);
        career = merged.career;
        if (merged.own) next = { ...next!, career: ownCareer };
      }
      written = false;
      try {
        const lmp2 = raceCar === 'lmp2';
        // Result, season and trophy in one go.
        store().setItem(CAREER_KEY, JSON.stringify({ tab, career }));
        store().setItem(STORAGE_KEY, JSON.stringify({ ...rest, race: lmp2 ? race : undefined }));
        store().setItem(AWAY_KEY, JSON.stringify(away));
        store().setItem(CLASS_KEY, JSON.stringify({ car, others, race: !lmp2 && race ? { ...race, car: raceCar } : undefined }));
        written = true;
        base = next;
      } catch {
        // Then it is forgotten with the page.
      }
    },
  };
  return storage;
}

/** Takes points into the bests of a track and class; true if they beat what was there. */
export function improve(saved: Saved, track: TrackId, of: BestOf, points: number, car: ClassId = 'lmp2'): boolean {
  if (points <= (bestsOf(saved, track, car)[of]?.points ?? 0)) return false;
  const bests = car !== 'lmp2' ? ((saved.others[car] ??= {})[track] ??= {}) : track === 'lons' ? saved.best : (saved.away[track] ??= {});
  bests[of] = { points };
  return true;
}
