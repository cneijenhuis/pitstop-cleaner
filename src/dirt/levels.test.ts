import { describe, expect, it } from 'vitest';
import { score } from '../score/score.ts';
import { CARELESS_STOP, GOOD_STOP, play, rows, spots } from '../tools/scripted-stop.ts';
import type { Pass } from '../tools/scripted-stop.ts';
import { wipe } from '../tools/wipe.ts';
import { generate, placeDirt } from './generate.ts';
import { GLASS_CELLS, cellCentre } from './grid.ts';
import { LEVELS } from './levels.ts';
import type { Level } from './levels.ts';
import { driverZone } from './sight-zone.ts';

const SEEDS = [1, 2, 7];
const windscreen = (seed: number, level: Level) => generate(seed, 0.6, driverZone(), LEVELS[level].bugs);
/** Points of a 30 second stop with these passes. */
const points = (seed: number, level: Level, passes: Pass[], speed?: number) =>
  score({ ...play(windscreen(seed, level), passes, 30, { speed, grip: LEVELS[level].grip }), overrun: 0 }).total;

/** The best script found: pump, then close rows at the arm's full speed. */
const BEST: Pass[] = [
  { action: 'spray', path: spots(210, 190) },
  { action: 'wipe', path: rows(120) },
];

/* Taken before there was a second difficulty: Normal must stay as it was, to the last bit. */
const BEFORE = [
  { seed: 1, checksum: -1519358780, coverage: 0.9996005190867693, quality: 0.999889787837669 },
  { seed: 2, checksum: -311334383, coverage: 0.9989567561021805, quality: 0.9998847111754351 },
  { seed: 7, checksum: 70556275, coverage: 0.9994859048529753, quality: 0.9998366636009458 },
];

describe('Normal', () => {
  it('makes the same dirt and cleans it the same way as before', () => {
    for (const before of BEFORE) {
      const grid = windscreen(before.seed, 'normal');
      let checksum = 0;
      for (const field of [grid.dust, grid.bugs, grid.rubber]) for (const v of field) checksum = (Math.imul(checksum, 31) + Math.round(v * 255)) | 0;
      expect(checksum).toBe(before.checksum);
      // One stop played is enough, and they are slow.
      if (before.seed !== 7) continue;
      const result = play(grid, GOOD_STOP, 30, { grip: LEVELS.normal.grip });
      expect(result.coverage).toBe(before.coverage);
      expect(result.quality).toBe(before.quality);
      const careless = play(windscreen(before.seed, 'normal'), CARELESS_STOP, 30);
      expect(careless.coverage).toBeGreaterThan(0.86);
      expect(careless.coverage).toBeLessThan(0.87);
    }
  }, 60_000);
});

describe('Hard', () => {
  it('has at least one and a half times the bugs', () => {
    for (const seed of SEEDS) {
      expect(placeDirt(seed, 0.6, LEVELS.hard.bugs).marks.length).toBeGreaterThanOrEqual(1.5 * placeDirt(seed, 0.6).marks.length);
    }
  });

  it('leaves a visible part of a soaked bug at one pass, and nothing at last', () => {
    const grid = windscreen(1, 'hard');
    const cell = GLASS_CELLS.reduce((best, c) => (grid.bugs[c]! > grid.bugs[best]! ? c : best), GLASS_CELLS[0]!);
    const was = grid.bugs[cell]!;
    const soaked = () => {
      grid.set('soak', cell, 1);
      const [x, y] = cellCentre(cell);
      wipe(grid, { x: x - 200, y }, { x: x + 200, y }, undefined, LEVELS.hard.grip);
      return grid.bugs[cell]! / was;
    };
    const once = soaked();
    expect(once).toBeGreaterThan(0.2);
    expect(once).toBeLessThan(0.45);
    expect(soaked()).toBeLessThan(0.15);
    for (let i = 0; i < 4; i++) soaked();
    expect(grid.bugs[cell]).toBe(0);
  });

  it('gives the good stop clearly fewer points, at least 50, and still an A for the best one', () => {
    for (const seed of SEEDS) {
      const normal = points(seed, 'normal', GOOD_STOP);
      const hard = points(seed, 'hard', GOOD_STOP);
      expect(hard).toBeGreaterThanOrEqual(50);
      expect(hard).toBeLessThanOrEqual(normal - 12);
      expect(points(seed, 'hard', BEST, 800)).toBeGreaterThanOrEqual(85);
    }
  }, 60_000);
});
