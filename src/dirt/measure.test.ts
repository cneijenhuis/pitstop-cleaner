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

/** A cell deep in the direct zone, one in the wider zone only, and one near the passenger's edge. */
const near = Math.round(zone.v * 106 - 0.5) * GRID_W + Math.round(zone.u * GRID_W - 0.5);
const far = GLASS_CELLS.find((c) => Math.floor(c / GRID_W) === Math.floor(near / GRID_W))! + 2;
const mid = Math.floor(near / GRID_W) * GRID_W + Math.round(0.34 * GRID_W);

describe('coverage and quality', () => {
  it('counts dirt three times straight ahead of the driver, twice in the wider zone', () => {
    expect([zone.weight[near], zone.weight[mid], zone.weight[far]]).toEqual([3, 2, 1]);
    const g = new DirtGrid(zone.weight);
    const all = [near, mid, far];
    for (const c of all) g.set('bugs', c, 1);
    markStart(g);
    const gained = all.map((c) => {
      g.set('bugs', c, 0);
      const share = coverage(g);
      g.set('bugs', c, 1);
      return share;
    });
    expect(gained[0]).toBeCloseTo(3 * gained[2]!, 9);
    expect(gained[1]).toBeCloseTo(2 * gained[2]!, 9);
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
    expect(1 - quality(g)).toBeCloseTo(3 * (1 - one), 9);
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
