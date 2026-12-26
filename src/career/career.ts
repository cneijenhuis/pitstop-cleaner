/*
 * The career: three championships of three races, one for each class, and what a season's results come to. Pure: a
 * career is the championship, the results that count, the race left unfinished and the trophies.
 */
import type { ClassId } from '../cars/shape.ts';
import { finished, parseRace, raceResult, startRace } from '../race/course.ts';
import type { Race } from '../race/course.ts';
import type { TrackId } from '../track/list.ts';

export type Metal = 'bronze' | 'silver' | 'gold';

export interface Championship {
  car: ClassId;
  trophy: Metal;
  /** In the order of the real racing year. */
  races: readonly { track: TrackId; month: string }[];
  /** The points that win the season, one for each race, in whatever race they are reached. */
  needs: readonly number[];
}

export const CHAMPIONSHIPS: readonly Championship[] = [
  {
    car: 'gt3',
    trophy: 'bronze',
    races: [{ track: 'neubuerger', month: 'May' }, { track: 'lons', month: 'June' }, { track: 'spank', month: 'June' }],
    needs: [90, 90, 85],
  },
  {
    car: 'lmp2',
    trophy: 'silver',
    races: [{ track: 'nightona', month: 'January' }, { track: 'lons', month: 'June' }, { track: 'spank', month: 'June' }],
    needs: [90, 90, 85],
  },
  {
    car: 'hypercar',
    trophy: 'gold',
    races: [{ track: 'nightona', month: 'January' }, { track: 'loosail', month: 'March' }, { track: 'lons', month: 'June' }],
    needs: [90, 90, 90],
  },
];

export interface Career {
  /** Its index in `CHAMPIONSHIPS`. */
  championship: number;
  /** The result that counts of each race of the season driven to its end, in order. */
  results: readonly number[];
  /** The player went on although the season is out of reach: the last result stands. */
  drivenOn: boolean;
  /** The race left unfinished. */
  race?: Race;
  /** That race is the last one of `results`, done again. */
  again: boolean;
  trophies: readonly Metal[];
}

export const newCareer = (trophies: readonly Metal[] = []): Career => ({ championship: 0, results: [], drivenOn: false, again: false, trophies });

export const championshipOf = (career: Career): Championship => CHAMPIONSHIPS[career.championship]!;

/** Whether results can still be, or are, those of a won season: the lowest of them meet the lowest needs. */
export function winnable(results: readonly number[], { needs }: Championship): boolean {
  const low = (values: readonly number[]) => [...values].sort((a, b) => a - b);
  const least = low(needs);
  return low(results).every((points, i) => points >= least[i]!);
}

/** What the next race needs so that the season can still be won; null if nothing helps any more. */
export function needed(results: readonly number[], championship: Championship): number | null {
  return [...championship.needs].sort((a, b) => a - b).find((points) => winnable([...results, points], championship)) ?? null;
}

/** All races of the season are driven. */
export const seasonOver = (career: Career): boolean => career.results.length >= championshipOf(career).races.length;

export const won = (career: Career): boolean => seasonOver(career) && winnable(career.results, championshipOf(career));

export const outOfReach = (career: Career): boolean => !winnable(career.results, championshipOf(career));

/** Whether the race driven last may be done again: only if its result, and no earlier one, put the season out of reach. */
export const repeatable = (career: Career): boolean =>
  outOfReach(career) && !career.drivenOn && winnable(career.results.slice(0, -1), championshipOf(career));

/** The race that is on the way or comes next, by its index in the season; null after the last one. */
export function dueRace(career: Career): number | null {
  if (career.race && career.again) return career.results.length - 1;
  return seasonOver(career) ? null : career.results.length;
}

/** Whether the next race can be started: not before the player has said what is to become of a season out of reach. */
export const open = (career: Career): boolean => !career.race && !seasonOver(career) && !repeatable(career);

/** The race that is due begins with new windscreens. */
export function startDue(career: Career, seed: number, counts = true): Career {
  if (!open(career)) return career;
  return { ...career, race: startRace(seed, counts, championshipOf(career).races[career.results.length]!.track), again: false };
}

/** The race driven last begins again; its former result is kept until then. */
export function startAgain(career: Career, seed: number, counts = true): Career {
  if (career.race || !repeatable(career)) return career;
  return { ...career, race: startRace(seed, counts, championshipOf(career).races[career.results.length - 1]!.track), again: true };
}

/** On with a season out of reach: its last result stands from now on. */
export function driveOn(career: Career): Career {
  if (career.race || seasonOver(career) || !repeatable(career)) return career;
  return { ...career, drivenOn: true };
}

/** A new season of the same championship, once the one there is lost. An unfinished race goes with it. */
export function newSeason(career: Career): Career {
  if (!outOfReach(career)) return career;
  return { ...newCareer(career.trophies), championship: career.championship };
}

/** After a won season: the next championship, and after the last one the first again. */
export function nextChampionship(career: Career): Career {
  if (!won(career)) return career;
  return { ...newCareer(career.trophies), championship: (career.championship + 1) % CHAMPIONSHIPS.length };
}

/** Keeps the race after a stop; a race driven to its end gives its result, and the season perhaps a trophy. */
export function keepRace(career: Career, race: Race): Career {
  if (!finished(race)) return { ...career, race };
  const { race: _, ...rest } = career;
  const after: Career = { ...rest, again: false };
  // Changed by the address: as if it had not been driven.
  if (!race.counts) return after;
  const points = raceResult(race.points);
  const results = career.again ? [...career.results.slice(0, -1), Math.max(points, career.results.at(-1)!)] : [...career.results, points];
  const next = { ...after, results };
  const { trophy } = championshipOf(career);
  return won(next) && !next.trophies.includes(trophy) ? { ...next, trophies: [...next.trophies, trophy] } : next;
}

/** All that makes a career but its trophies, to tell two apart. */
const stateOf = ({ championship, results, drivenOn, race, again }: Career): string =>
  JSON.stringify([championship, results, drivenOn, again, race ? [race.track, race.seed, race.points, race.counts] : null]);

/**
 * Of two careers that have gone on from the same one, in two tabs of the browser, the one that counts: a season won
 * comes before races driven, and those before stops. `mine` where they are as far. Trophies of both are kept.
 */
export function mergeCareers(base: Career, theirs: Career, mine: Career): { career: Career; own: boolean } {
  const trophies = CHAMPIONSHIPS.map((c) => c.trophy).filter((metal) => theirs.trophies.includes(metal) || mine.trophies.includes(metal));
  const rank = (c: Career): number[] => {
    const moved = c.championship !== base.championship;
    const driven = moved || c.results.join() !== base.results.join();
    return [Number(moved), c.results.length, Number(driven), c.results.reduce((sum, points) => sum + points, 0), c.race?.points.length ?? 0];
  };
  let own = stateOf(mine) !== stateOf(base) || stateOf(theirs) === stateOf(base);
  if (own) {
    const [a, b] = [rank(mine), rank(theirs)];
    const i = a.findIndex((value, k) => value !== b[k]);
    // A new season begun here has fewer races on purpose; only something done there outweighs it.
    own = stateOf(theirs) === stateOf(base) || i < 0 || a[i]! > b[i]!;
  }
  return { career: { ...(own ? mine : theirs), trophies }, own };
}

/** A career out of what was kept. What is damaged in it is left out; trophies and season stand for themselves. */
export function parseCareer(data: unknown): Career {
  const { championship, results, drivenOn, race, again, trophies } = (typeof data === 'object' && data !== null ? data : {}) as Partial<Record<keyof Career, unknown>>;
  const kept = CHAMPIONSHIPS.map((c) => c.trophy).filter((metal) => Array.isArray(trophies) && trophies.includes(metal));
  const fresh = newCareer(kept);
  // A championship is open once the ones before it are won.
  if (typeof championship !== 'number' || !CHAMPIONSHIPS[championship] || CHAMPIONSHIPS.slice(0, championship).some((c) => !kept.includes(c.trophy))) return fresh;
  const start: Career = { ...fresh, championship };
  const points = (p: unknown): p is number => typeof p === 'number' && Number.isInteger(p) && p >= 0 && p <= 100;
  if (!Array.isArray(results) || results.length > CHAMPIONSHIPS[championship].races.length || !results.every(points)) return start;
  const career: Career = { ...start, results };
  career.drivenOn = drivenOn === true && repeatable(career);
  // A won season without its trophy: the trophy was earned.
  const { trophy, races } = championshipOf(career);
  if (won(career) && !kept.includes(trophy)) career.trophies = [...kept, trophy];
  const left = parseRace(race);
  const redo = again === true && repeatable(career);
  const index = redo ? results.length - 1 : results.length;
  if (left && races[index]?.track === left.track && (redo || open(career))) return { ...career, race: left, again: redo };
  return career;
}
