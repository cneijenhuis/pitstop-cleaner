import { describe, expect, it } from 'vitest';
import { DRIVER_EYE } from '../scene/driver-eye.ts';
import { generate, paintSplat } from './generate.ts';
import { CELL_COUNT, CELL_MM, DirtGrid, FIELDS, GLASS_CELLS, GRID_H, GRID_W } from './grid.ts';
import { weightedDirt } from './measure.ts';
import { createSightZone, driverZone } from './sight-zone.ts';

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);
const LEVELS = [0.3, 0.6, 1];
const many = new Map(LEVELS.map((d) => [d, SEEDS.map((s) => generate(s, d))]));
const all = LEVELS.flatMap((d) => many.get(d)!);

/** Connected groups of cells above `threshold`, as their sizes and bounding boxes. */
function blobs(data: Float32Array, threshold: number) {
  const seen = new Uint8Array(CELL_COUNT);
  const found: { cells: number; width: number; height: number }[] = [];
  for (const start of GLASS_CELLS) {
    if (seen[start] || data[start]! <= threshold) continue;
    const stack: number[] = [start];
    seen[start] = 1;
    let cells = 0;
    let [i0, i1, j0, j1] = [GRID_W, 0, GRID_H, 0];
    while (stack.length) {
      const c = stack.pop()!;
      const i = c % GRID_W;
      const j = Math.floor(c / GRID_W);
      cells++;
      [i0, i1, j0, j1] = [Math.min(i0, i), Math.max(i1, i), Math.min(j0, j), Math.max(j1, j)];
      for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]] as const) {
        const n = b * GRID_W + a;
        if (a < 0 || a >= GRID_W || b < 0 || b >= GRID_H || seen[n] || data[n]! <= threshold) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    found.push({ cells, width: (i1 - i0 + 1) * CELL_MM.u, height: (j1 - j0 + 1) * CELL_MM.v });
  }
  return found;
}

/** FNV-1a over all fields in steps of 1/255. */
function checksum(g: DirtGrid): number {
  let h = 0x811c9dc5;
  for (const f of FIELDS) for (const v of g[f]) h = Math.imul(h ^ Math.round(v * 255), 0x01000193);
  return h >>> 0;
}

describe('same stop again', () => {
  it('gives the identical grid for the same seed and dirtiness', () => {
    const [a, b] = [generate(7, 0.6), generate(7, 0.6)];
    for (const f of FIELDS) expect(b[f]).toEqual(a[f]);
    expect(b.startDirt).toBe(a.startDirt);
    expect(checksum(generate(8, 0.6))).not.toBe(checksum(a));
  });

  it('matches the stored checksum, the guard for identical results everywhere', () => {
    // Changing the generator changes this number; update it on purpose only.
    expect(checksum(generate(7, 0.6))).toBe(1952648658);
  });

  it('holds amounts in steps of 1/255', () => {
    const g = generate(7, 0.6);
    for (const f of FIELDS) for (const v of g[f]) expect(Math.abs(v * 255 - Math.round(v * 255))).toBeLessThan(1e-4);
  });
});

describe('fair seeds', () => {
  for (const d of [0.05, 0.25, 0.3, 0.6, 1]) {
    it(`keeps 50 seeds within 15% of their mean at dirtiness ${d}`, () => {
      const totals = SEEDS.map((s) => weightedDirt(generate(s, d)));
      const mean = totals.reduce((s, v) => s + v, 0) / totals.length;
      expect(mean).toBeGreaterThan(0);
      for (const t of totals) expect(Math.abs(t / mean - 1)).toBeLessThanOrEqual(0.15);
    });
  }
});

describe('harder stops', () => {
  it('rises from 0 with every step of 0.25', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const totals = [0, 0.25, 0.5, 0.75, 1].map((d) => weightedDirt(generate(seed, d)));
      expect(totals[0]).toBe(0);
      for (let i = 1; i < totals.length; i++) expect(totals[i]!).toBeGreaterThan(totals[i - 1]!);
    }
  });

  it('gives clean glass at 0', () => {
    const g = generate(3, 0);
    for (const f of FIELDS) expect(g[f].every((v) => v === 0)).toBe(true);
  });
});

describe('dirt types', () => {
  it('has dust on at least 90% of the glass, thin and uneven', () => {
    for (const g of all) {
      const dusty = GLASS_CELLS.filter((c) => g.dust[c]! > 0).length;
      expect(dusty / GLASS_CELLS.length).toBeGreaterThanOrEqual(0.9);
    }
    for (const g of many.get(0.6)!) {
      const values = Array.from(GLASS_CELLS, (c) => g.dust[c]!);
      const mean = values.reduce((s, v) => s + v, 0) / values.length;
      const spread = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
      expect(mean).toBeLessThan(0.4);
      expect(spread / mean).toBeGreaterThan(0.15);
    }
  });

  it('has at least 8 separate dense bug splats', () => {
    for (const g of all) expect(blobs(g.bugs, 0.5).filter((b) => b.cells >= 3).length).toBeGreaterThanOrEqual(8);
  });

  it('has at least 3 rubber streaks running up the glass', () => {
    for (const g of all) {
      const streaks = blobs(g.rubber, 0.12).filter((b) => b.height >= 50 && b.height > 1.5 * b.width);
      expect(streaks.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives a splat a core of its size and a tail towards the roof', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const size of [8, 20, 40]) {
        const out = new Float32Array(CELL_COUNT);
        const [x, y] = [440, 250];
        paintSplat(out, { x, y, size, seed });
        let above = 0;
        let below = 0;
        let top = 0;
        let bottom = 0;
        let dense = 0;
        for (let c = 0; c < CELL_COUNT; c++) {
          if (out[c]! <= 0) continue;
          const dy = (Math.floor(c / GRID_W) + 0.5) * CELL_MM.v - y;
          if (dy > 0) above += out[c]!;
          else below += out[c]!;
          top = Math.max(top, dy);
          bottom = Math.max(bottom, -dy);
          if (out[c]! >= 0.5) dense++;
        }
        expect(above).toBeGreaterThan(1.2 * below);
        expect(top).toBeGreaterThan(1.3 * bottom);
        expect(dense).toBeGreaterThan(0);
        expect(top + bottom).toBeGreaterThanOrEqual(1.5 * size);
      }
    }
  });

  it('keeps the dense part of the splats visible', () => {
    for (const g of all) {
      let max = 0;
      for (const v of g.bugs) max = Math.max(max, v);
      expect(max).toBeGreaterThan(0.9);
    }
  });
});

describe('where the bugs are', () => {
  for (const d of LEVELS) {
    it(`has most bug dirt low and in the middle over 50 seeds at ${d}`, () => {
      const glass = Array.from(GLASS_CELLS);
      // Halves by v, and by the height within each column (the lower edge of the glass is strongly curved).
      const bottom = new Array<number>(GRID_W).fill(GRID_H);
      const top = new Array<number>(GRID_W).fill(0);
      for (const c of glass) {
        const [i, j] = [c % GRID_W, Math.floor(c / GRID_W)];
        bottom[i] = Math.min(bottom[i]!, j);
        top[i] = Math.max(top[i]!, j);
      }
      let [low, high, lowLocal, highLocal, left, middle, right] = [0, 0, 0, 0, 0, 0, 0];
      for (const g of many.get(d)!) {
        for (const c of glass) {
          const v = g.bugs[c]!;
          const [i, j] = [c % GRID_W, Math.floor(c / GRID_W)];
          if ((j + 0.5) / GRID_H < 0.5) low += v;
          else high += v;
          if (j < (bottom[i]! + top[i]! + 1) / 2) lowLocal += v;
          else highLocal += v;
          const u = (i + 0.5) / GRID_W;
          if (u < 1 / 3) left += v;
          else if (u > 2 / 3) right += v;
          else middle += v;
        }
      }
      expect(low).toBeGreaterThan(high);
      expect(lowLocal).toBeGreaterThan(highLocal);
      expect(middle).toBeGreaterThan(left);
      expect(middle).toBeGreaterThan(right);
    });
  }
});

describe('the sight zone stays hidden', () => {
  it('only scales dust and rubber as a whole, with no shape of its own in them', () => {
    const zones = [driverZone(), createSightZone({ ...DRIVER_EYE, x: 0.18 })];
    for (const seed of SEEDS.slice(0, 5)) {
      const [a, b] = zones.map((z) => generate(seed, 0.6, z)) as [DirtGrid, DirtGrid];
      for (const field of ['dust', 'rubber'] as const) {
        const cells = GLASS_CELLS.filter((c) => a[field][c]! > 0.2 && a[field][c]! < 0.8 && b[field][c]! < 1);
        const ratios = Array.from(cells, (c) => b[field][c]! / a[field][c]!);
        expect(cells.length).toBeGreaterThan(300);
        // One factor everywhere, up to the 1/255 steps.
        expect(Math.max(...ratios) - Math.min(...ratios)).toBeLessThan(0.05);
      }
    }
  });
});
