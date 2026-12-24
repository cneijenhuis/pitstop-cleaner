/*
 * The course of a 24-hour race: five stops at their times of day, a windscreen for each, their points and the
 * result. Pure: a race is its track, its seed and the points so far, so it can be kept and continued.
 */
import { isTrack } from '../track/list.ts';
import type { TrackId } from '../track/list.ts';

/** What stands beside a stop's time: the sun high, the sun at the horizon, or the moon. */
export type Sign = 'sun' | 'low' | 'moon';

export interface RaceStop {
  /** Time of day in hours. */
  time: number;
  word: string;
  sign: Sign;
}

/** The race starts at 16:00; these are its stops. */
export const STOPS: readonly RaceStop[] = [
  { time: 18, word: 'Afternoon', sign: 'sun' },
  { time: 21.75, word: 'Dusk', sign: 'low' },
  { time: 1.5, word: 'Night', sign: 'moon' },
  { time: 6 + 1 / 3, word: 'Dawn', sign: 'low' },
  { time: 12.5, word: 'Noon', sign: 'sun' },
];

export interface Race {
  /** All its stops are driven there. */
  track: TrackId;
  seed: number;
  /** Of the stops finished, in order. */
  points: readonly number[];
  /** Whether its result may be a best: false once the address has changed one of its stops. */
  counts: boolean;
}

export const startRace = (seed: number, counts = true, track: TrackId = 'lons'): Race => ({ track, seed: seed >>> 0, points: [], counts });

export const finished = (race: Race): boolean => race.points.length >= STOPS.length;

/** The index of the stop that is due, the first one not finished. */
export const dueStop = (race: Race): number => Math.min(race.points.length, STOPS.length - 1);

/**
 * The windscreen of a stop: the same however often the stop is broken off, and another one for every stop
 * (a mix of the race's seed and the index that is one-to-one in the index).
 */
export function windscreen({ seed }: Race, index: number): number {
  let x = (seed + Math.imul(index, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}

/** The race after the stop `index` gave `points`; the same race if that stop is not the one that is due. */
export function recordStop(race: Race, index: number, points: number): Race {
  if (finished(race) || index !== race.points.length) return race;
  return { ...race, points: [...race.points, points] };
}

/** The average of the stops, so that 0 to 100 means what it means for one. */
export const raceResult = (points: readonly number[]): number => (points.length ? Math.round(points.reduce((a, b) => a + b, 0) / points.length) : 0);

/** A time of day as "6:20". */
export function clockText(time: number): string {
  const minutes = Math.round(time * 60) % (24 * 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "Stop 2 of 5". */
export const stopName = (index: number): string => `Stop ${index + 1} of ${STOPS.length}`;

/** An unfinished race out of what was kept, or null if it is none. */
export function parseRace(data: unknown): Race | null {
  if (typeof data !== 'object' || data === null) return null;
  const { track, seed, points, counts } = data as Partial<Record<keyof Race, unknown>>;
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return null;
  if (!Array.isArray(points) || points.length >= STOPS.length) return null;
  if (!points.every((p): p is number => typeof p === 'number' && p >= 0 && p <= 100)) return null;
  // Without a track it is from the time with one. A track that is not there leaves a race that sets no best.
  const known = track === undefined || isTrack(track);
  return { track: isTrack(track) ? track : 'lons', seed, points, counts: known && counts === true };
}
