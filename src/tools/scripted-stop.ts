import { onShape } from '../cars/current.ts';
import { GLASS_CELLS, cellCentre } from '../dirt/grid.ts';
import type { DirtGrid } from '../dirt/grid.ts';
import { LEVELS } from '../dirt/levels.ts';
import type { Grip } from '../dirt/levels.ts';
import { coverage, quality } from '../dirt/measure.ts';
import type { GlassPoint } from './glass-hit.ts';
import { Tools } from './tools.ts';
import type { Action } from './tools.ts';

/*
 * A player as a script, for tuning and tests: squirts spread over the glass, then the cloth moving at a
 * steady speed (500 mm/s unless told) in rows, back and forth, stepped at 60 Hz like the game.
 */

export const STOP_SECONDS = 25;
const SPEED = 500;
const DT = 1 / 60;
/** Seconds from one squirt to the next: two per second, as fast as the pump allows. */
export const PUMP_PERIOD = 1 / 2;

/** The visible glass of the car there is, and how far up it goes. */
let POINTS: [number, number][];
let TOP: number;
onShape(() => {
  POINTS = Array.from(GLASS_CELLS, cellCentre);
  TOP = Math.max(...POINTS.map((p) => p[1]));
});

/** Corner points of rows `spacing` mm apart over the whole glass, starting at the bottom. */
export function rows(spacing: number): GlassPoint[] {
  const count = Math.ceil(TOP / spacing);
  return Array.from({ length: count }, (_, n) => {
    const y = ((n + 0.5) * TOP) / count;
    const xs = POINTS.filter((p) => Math.abs(p[1] - y) < spacing / 2).map((p) => p[0]);
    // The curved lower corners: reach for the ends of the row's band.
    const [left, right] = [Math.min(...xs) + 40, Math.max(...xs) - 40];
    const ends = [{ x: left, y }, { x: right, y }];
    return n % 2 ? ends.reverse() : ends;
  }).flat();
}

/** Where to pump so that the whole glass gets wet: rows of spots `spacing` mm apart, `down` between rows. */
export function spots(spacing: number, down: number): GlassPoint[] {
  const count = Math.ceil(TOP / down);
  return Array.from({ length: count }, (_, n) => {
    const y = ((n + 0.5) * TOP) / count;
    const xs = POINTS.filter((p) => Math.abs(p[1] - y) < down / 2).map((p) => p[0]);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const across = Math.max(1, Math.ceil((right - left) / spacing));
    const row = Array.from({ length: across }, (_, i) => ({ x: left + ((i + 0.5) * (right - left)) / across, y }));
    return n % 2 ? row.reverse() : row;
  }).flat();
}

/** For 'wipe' the path is the cloth's way; for 'spray' the points are pumped at one after the other. */
export interface Pass {
  action: Action;
  path: GlassPoint[];
}

/** Plays the passes over and over until the time is up. */
export function play(
  grid: DirtGrid,
  passes: Pass[],
  seconds = STOP_SECONDS,
  { speed = SPEED, grip = LEVELS.normal.grip }: { speed?: number; grip?: Readonly<Grip> } = {},
): { coverage: number; quality: number } {
  const tools = new Tools(grid);
  tools.grip = grip;
  let time = 0;
  const step = (wiping: boolean, at: GlassPoint | null = null, strokes: [GlassPoint, GlassPoint][] = []) => {
    tools.step(DT, wiping, at, strokes);
    time += DT;
  };
  for (let n = 0; time < seconds; n++) {
    // Back the other way every second time round, so that there is no jump to the start.
    const { action, path } = passes[n % passes.length]!;
    const way = Math.floor(n / passes.length) % 2 ? [...path].reverse() : path;
    if (action === 'spray') {
      for (const spot of way) {
        if (time >= seconds) break;
        tools.squirt(spot);
        for (let k = 0; k < Math.round(PUMP_PERIOD / DT); k++) step(false);
      }
      continue;
    }
    let at = way[0]!;
    for (const corner of way) {
      while (time < seconds) {
        const d = Math.hypot(corner.x - at.x, corner.y - at.y);
        if (d < 1e-6) break;
        const k = Math.min(1, (speed * DT) / d);
        const next = { x: at.x + (corner.x - at.x) * k, y: at.y + (corner.y - at.y) * k };
        step(true, next, [[at, next]]);
        at = next;
      }
    }
  }
  return { coverage: coverage(grid), quality: quality(grid) };
}

/** Pump over the whole glass, then wipe it, and again for the bugs: laid out on the glass of the car there is. */
export const goodStop = (): Pass[] => [
  { action: 'spray', path: spots(190, 180) },
  { action: 'wipe', path: rows(170) },
];
/** That for the LMP2's glass, as it is when this is loaded. */
export const GOOD_STOP: Pass[] = goodStop();

/** Wiping without ever spraying. */
export const CARELESS_STOP: Pass[] = [{ action: 'wipe', path: rows(170) }];

/**
 * A faster and coarser player: fewer squirts, then the cloth quickly (`BRISK_SPEED`) over the whole glass. The rows of
 * squirts are at most 180 mm apart on every glass, so that a taller glass is sprayed as densely as a lower one.
 */
export const briskStop = (): Pass[] => [
  { action: 'spray', path: spots(240, 180) },
  { action: 'wipe', path: rows(170) },
];
export const BRISK_SPEED = 800;
