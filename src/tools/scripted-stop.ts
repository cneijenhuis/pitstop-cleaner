import { GLASS_CELLS, cellCentre } from '../dirt/grid.ts';
import type { DirtGrid } from '../dirt/grid.ts';
import { coverage, quality } from '../dirt/measure.ts';
import type { GlassPoint } from './glass-hit.ts';
import { Tools } from './tools.ts';
import type { Action } from './tools.ts';

/*
 * A player as a script, for tuning and tests: the pointer moves over the glass at a steady speed in
 * rows, back and forth, stepped at 60 Hz like the game.
 */

export const STOP_SECONDS = 25;
const SPEED = 500;
const DT = 1 / 60;

const POINTS = Array.from(GLASS_CELLS, cellCentre);
const TOP = Math.max(...POINTS.map((p) => p[1]));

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

export interface Pass {
  action: Action;
  path: GlassPoint[];
}

/** Plays the passes over and over until the time is up. */
export function play(grid: DirtGrid, passes: Pass[], seconds = STOP_SECONDS): { coverage: number; quality: number } {
  const tools = new Tools(grid);
  let time = 0;
  let at = passes[0]!.path[0]!;
  for (let n = 0; time < seconds; n++) {
    // Back the other way every second time round, so that there is no jump to the start.
    const { action, path } = passes[n % passes.length]!;
    const way = Math.floor(n / passes.length) % 2 ? [...path].reverse() : path;
    at = way[0]!;
    for (const corner of way) {
      while (time < seconds) {
        const d = Math.hypot(corner.x - at.x, corner.y - at.y);
        if (d < 1e-6) break;
        const k = Math.min(1, (SPEED * DT) / d);
        const next = { x: at.x + (corner.x - at.x) * k, y: at.y + (corner.y - at.y) * k };
        tools.step(DT, action, next, [[at, next]]);
        at = next;
        time += DT;
      }
    }
  }
  return { coverage: coverage(grid), quality: quality(grid) };
}

/** Spray the whole glass, then wipe it, and again for the bugs. */
export const GOOD_STOP: Pass[] = [
  { action: 'spray', path: rows(130) },
  { action: 'wipe', path: rows(170) },
];

/** Wiping without ever spraying. */
export const CARELESS_STOP: Pass[] = [{ action: 'wipe', path: rows(170) }];
