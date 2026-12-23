import { describe, expect, it } from 'vitest';
import { generate } from './generate.ts';
import { CELL_COUNT, DirtGrid, GLASS_CELLS, GRID_W } from './grid.ts';
import { cleanedShares, copyDirt, coverage, markStart, quality, weightedDirt } from './measure.ts';
import { driverZone } from './sight-zone.ts';

const zone = driverZone();
const DIRT = ['dust', 'bugs', 'rubber'] as const;
const clean = (g: DirtGrid) => {
  for (const c of GLASS_CELLS) for (const f of DIRT) g.set(f, c, 0);
};

/** A cell deep inside the zone and one near the opposite edge of the glass. */
const near = Math.round(zone.v * 106 - 0.5) * GRID_W + Math.round(zone.u * GRID_W - 0.5);
const far = GLASS_CELLS.find((c) => Math.floor(c / GRID_W) === Math.floor(near / GRID_W))! + 2;

describe('coverage and quality', () => {
  it('counts dirt in front of the driver twice', () => {
    expect(zone.weight[near]).toBe(2);
    expect(zone.weight[far]).toBe(1);
    const g = new DirtGrid(zone.weight);
    g.set('bugs', near, 1);
    g.set('bugs', far, 1);
    markStart(g);
    g.set('bugs', near, 0);
    const inside = coverage(g);
    g.set('bugs', near, 1);
    g.set('bugs', far, 0);
    expect(inside).toBeCloseTo(2 * coverage(g), 9);
    expect(inside).toBeCloseTo(2 / 3, 9);
  });

  it('counts each type by how much it blocks the view', () => {
    const g = new DirtGrid(new Float32Array(CELL_COUNT).fill(1));
    const c = GLASS_CELLS[0]!;
    for (const [field, want] of [['dust', 0.35], ['rubber', 0.7], ['bugs', 1]] as const) {
      g.set(field, c, 1);
      expect(weightedDirt(g)).toBeCloseTo(want, 9);
      g.set(field, c, 0);
    }
  });

  it('is 0 untouched and 1 spotless', () => {
    const g = generate(5, 0.6);
    expect(coverage(g)).toBe(0);
    clean(g);
    expect(coverage(g)).toBe(1);
  });

  it('ignores fluid and soaking', () => {
    const g = generate(5, 0.6);
    for (const c of GLASS_CELLS) g.set('bugs', c, 0);
    g.set('smear', near, 1);
    const before = [coverage(g), quality(g)];
    for (const c of GLASS_CELLS) {
      g.set('fluid', c, 1);
      g.set('soak', c, 1);
    }
    expect([coverage(g), quality(g)]).toEqual(before);
  });

  it('lowers only quality when smeared', () => {
    const g = generate(5, 0.6);
    expect(quality(g)).toBe(1);
    g.set('smear', far, 1);
    const one = quality(g);
    expect(one).toBeLessThan(1);
    g.set('smear', far, 0);
    g.set('smear', near, 1);
    expect(1 - quality(g)).toBeCloseTo(2 * (1 - one), 9);
    for (const c of GLASS_CELLS) g.set('smear', c, 1);
    expect(quality(g)).toBeCloseTo(0, 9);
    expect(coverage(g)).toBe(0);
  });

  it('counts a clean start as done, without an error', () => {
    const g = generate(5, 0);
    expect(coverage(g)).toBe(1);
    expect(quality(g)).toBe(1);
  });
});

describe('the sight zone and the rest by themselves', () => {
  it('says what share of each was cleaned', () => {
    const g = generate(5, 0.6);
    const start = copyDirt(g);
    expect(cleanedShares(start, g, zone.inside)).toEqual({ zoneCoverage: 0, restCoverage: 0 });
    for (const c of GLASS_CELLS) if (zone.inside[c] !== 1) for (const f of DIRT) g.set(f, c, 0);
    expect(cleanedShares(start, g, zone.inside)).toEqual({ zoneCoverage: 0, restCoverage: 1 });
    clean(g);
    expect(cleanedShares(start, g, zone.inside)).toEqual({ zoneCoverage: 1, restCoverage: 1 });
    // A copy taken again follows the windscreen; a clean start counts as done.
    copyDirt(g, start);
    expect(cleanedShares(start, g, zone.inside)).toEqual({ zoneCoverage: 1, restCoverage: 1 });
  });
});
