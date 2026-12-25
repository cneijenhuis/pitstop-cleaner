/*
 * The dirt of the Hypercar against the LMP2's, each on its own glass.
 */
import { describe, expect, it } from 'vitest';
import { generate, placeDirt } from '../dirt/generate.ts';
import { GLASS_CELLS, cellCentre } from '../dirt/grid.ts';
import { levelOn, LEVELS } from '../dirt/levels.ts';
import { driverZone } from '../dirt/sight-zone.ts';
import { score } from '../score/score.ts';
import { GLASS_UV_SIZE } from '../scene/windscreen.ts';
import { goodStop, play, rows, spots } from '../tools/scripted-stop.ts';
import type { Pass } from '../tools/scripted-stop.ts';
import { wipe } from '../tools/wipe.ts';
import { useShape } from './current.ts';
import { HYPERCAR_DIRT } from './hypercar-dirt.ts';
import { LMP2 } from './lmp2.ts';
import type { CarShape } from './shape.ts';
import { HYPERCAR } from './hypercar.ts';

const DIRT = levelOn(LEVELS.normal, HYPERCAR_DIRT);

/** Points of a 30 second stop on the car of `shape` with its own dirt. */
function points(shape: CarShape, seed: number, passes: () => Pass[], speed?: number): number {
  useShape(shape);
  const { bugs, grip } = levelOn(LEVELS.normal, shape.dirt);
  return score({ ...play(generate(seed, 0.6, driverZone(), bugs), passes(), 30, { speed, grip }), overrun: 0 }).total;
}

describe('the dirt of the Hypercar', () => {
  it('has a glass to be tried on that is no more than a quarter larger', () => {
    const area = () => GLASS_UV_SIZE.u * GLASS_UV_SIZE.v;
    useShape(LMP2);
    const lmp2 = area();
    useShape(HYPERCAR);
    expect(area()).toBeGreaterThan(lmp2);
    expect(area()).toBeLessThanOrEqual(1.25 * lmp2);
    useShape(LMP2);
  });

  it('brings at least 1.2 times the bugs', () => {
    for (const seed of [1, 2, 7]) expect(placeDirt(seed, 0.6, DIRT.bugs).marks.length).toBeGreaterThanOrEqual(1.2 * placeDirt(seed, 0.6).marks.length);
  });

  it('leaves a visible part of a soaked bug at one pass and nothing to see at three, and takes 90% of soaked dust at one', () => {
    const left = (field: 'bugs' | 'dust', passes: number) => {
      const grid = generate(1, 0.6, driverZone(), DIRT.bugs);
      const cell = GLASS_CELLS.reduce((best, c) => (grid[field][c]! > grid[field][best]! ? c : best), GLASS_CELLS[0]!);
      const was = grid[field][cell]!;
      const [x, y] = cellCentre(cell);
      for (let n = 0; n < passes; n++) {
        grid.set('soak', cell, 1);
        grid.set('fluid', cell, 1);
        wipe(grid, { x: x - 200, y }, { x: x + 200, y }, undefined, DIRT.grip);
      }
      return grid[field][cell]! / was;
    };
    expect(left('bugs', 1)).toBeGreaterThan(0.08);
    // Under 1% of a mark is not to be seen.
    expect(left('bugs', 3)).toBeLessThan(0.01);
    expect(left('dust', 1)).toBeLessThanOrEqual(0.1);
  });

  it('can be cleaned to its edges', () => {
    useShape(HYPERCAR);
    expect(play(generate(1, 0.6, driverZone(), DIRT.bugs), goodStop(), 120, { grip: DIRT.grip }).coverage).toBeGreaterThan(0.999);
    useShape(LMP2);
  }, 60_000);

  it('keeps every kind between Normal and the old Hard', () => {
    const { bugs, grip } = HYPERCAR_DIRT;
    expect(bugs).toBeGreaterThan(1);
    expect(bugs).toBeLessThan(LEVELS.hard.bugs);
    for (const kind of ['dust', 'rubber', 'bugs'] as const) {
      expect(grip[kind]).toBeLessThan(1);
      expect(grip[kind]).toBeGreaterThan(LEVELS.hard.grip[kind]);
    }
  });

  it('gives the good stop at least 4 points fewer on average, and at least 90 to the best one', () => {
    const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
    const mean = (shape: CarShape) => seeds.reduce((sum, seed) => sum + points(shape, seed, goodStop), 0) / seeds.length;
    expect(mean(HYPERCAR)).toBeLessThanOrEqual(mean(LMP2) - 4);
    /** The best script found: pump, then close rows at the arm's full speed. */
    const best = (): Pass[] => [
      { action: 'spray', path: spots(210, 190) },
      { action: 'wipe', path: rows(120) },
    ];
    for (const seed of seeds) expect(points(HYPERCAR, seed, best, 800)).toBeGreaterThanOrEqual(90);
    useShape(LMP2);
  }, 300_000);
});
