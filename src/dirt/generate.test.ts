import { describe, expect, it, vi } from 'vitest';
import { DRIVER_EYE } from '../scene/driver-eye.ts';
import { generate, paintMark, paintSmudge, placeDirt } from './generate.ts';
import { CELL_COUNT, CELL_MM, DirtGrid, FIELDS, GLASS_CELLS, GRID_H, GRID_W } from './grid.ts';
import { BLOCKING, weightedDirt } from './measure.ts';
import { createSightZone, driverZone } from './sight-zone.ts';

// These tests generate hundreds of windscreens; slow build machines need the room.
vi.setConfig({ testTimeout: 60_000 });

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

/** FNV-1a over the dirt, smears and fluid in steps of 1/255. */
function checksum(g: DirtGrid): number {
  let h = 0x811c9dc5;
  for (const f of ['dust', 'bugs', 'rubber', 'smear', 'fluid'] as const) for (const v of g[f]) h = Math.imul(h ^ Math.round(v * 255), 0x01000193);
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
    // Every cell weighing the same, so that moving the driver or the zone does not change the number.
    const zone = { weight: new Float32Array(CELL_COUNT).fill(1) };
    expect(checksum(generate(7, 0.6, zone))).toBe(1685327663);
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

/** Limits of the spec, written out so that the generator's own constants cannot loosen them. */
const [MARK_MAX, SMUDGE_MAX] = [20, 40];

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

  it('has at least 8 separate bug marks and 20 separate rubber specks', () => {
    for (const g of all) {
      expect(blobs(g.bugs, 0.3).length).toBeGreaterThanOrEqual(8);
      expect(blobs(g.rubber, 0.2).length).toBeGreaterThanOrEqual(20);
    }
  });

  /** Largest distance between the centres of two cells that show something, across and up the glass. */
  const extent = (data: Float32Array): [number, number] => {
    const at = Array.from(data.keys()).filter((c) => data[c]! > 0.05);
    const [i, j] = [at.map((c) => c % GRID_W), at.map((c) => Math.floor(c / GRID_W))];
    if (at.length === 0) return [0, 0];
    return [(Math.max(...i) - Math.min(...i)) * CELL_MM.u, (Math.max(...j) - Math.min(...j)) * CELL_MM.v];
  };

  it('paints no bug mark wider than 20 mm without its trace and no rubber smudge longer than 40 mm', () => {
    for (const seed of SEEDS) {
      const { marks, smudges } = placeDirt(seed, 1);
      for (const m of marks.filter((m) => m.size > 12)) {
        const out = new Float32Array(CELL_COUNT);
        paintMark(out, { ...m, trace: 0 });
        expect(Math.max(...extent(out))).toBeLessThanOrEqual(MARK_MAX);
      }
      for (const m of smudges.filter((m) => m.length > 28)) {
        const out = new Float32Array(CELL_COUNT);
        paintSmudge(out, m);
        expect(Math.hypot(...extent(out))).toBeLessThanOrEqual(SMUDGE_MAX);
      }
      expect(marks.every((m) => m.size <= MARK_MAX)).toBe(true);
      expect(smudges.every((m) => m.length <= SMUDGE_MAX)).toBe(true);
    }
  });

  it('lets no marks grow together into a big blob or a stripe', () => {
    for (const g of many.get(1)!) {
      // Cells are counted whole; upwards a mark may have its trace.
      for (const b of blobs(g.bugs, 0.4)) {
        expect(b.width).toBeLessThanOrEqual(MARK_MAX + 2 * CELL_MM.u);
        expect(b.height).toBeLessThanOrEqual(65);
      }
      for (const b of blobs(g.rubber, 0.2)) expect(b.height).toBeLessThan(80);
    }
  });

  it('has mostly bug marks under 10 mm, some with a trace, leaning outwards', () => {
    for (const d of LEVELS) {
      const marks = SEEDS.flatMap((seed) => placeDirt(seed, d).marks);
      const share = (f: (m: (typeof marks)[number]) => boolean) => marks.filter(f).length / marks.length;
      expect(share((m) => m.size < 10)).toBeGreaterThan(0.6);
      expect(share((m) => m.size > 12)).toBeGreaterThan(0.05);
      expect(share((m) => m.trace > 0)).toBeGreaterThan(0.2);
      expect(share((m) => m.trace > 0)).toBeLessThan(0.6);
      expect(share((m) => Math.abs(m.lean) <= 0.27)).toBe(1);
      const mean = (side: typeof marks) => side.reduce((sum, m) => sum + m.lean, 0) / side.length;
      // Outwards: towards -x on the left of the screen, towards +x on the right.
      expect(mean(marks.filter((m) => m.x < 250))).toBeLessThan(-0.04);
      expect(mean(marks.filter((m) => m.x > 630))).toBeGreaterThan(0.04);
    }
  });

  it('puts the trace of a mark above it, fainter than the mark', () => {
    const mark = { x: 440, y: 250, size: 10, seed: 3, lean: 0, trace: 25 };
    const [bare, traced] = [new Float32Array(CELL_COUNT), new Float32Array(CELL_COUNT)];
    paintMark(bare, { ...mark, trace: 0 });
    paintMark(traced, mark);
    const added = Array.from(traced.keys()).filter((c) => traced[c]! > bare[c]!);
    expect(added.length).toBeGreaterThan(2);
    for (const c of added) {
      expect((Math.floor(c / GRID_W) + 1) * CELL_MM.v).toBeGreaterThan(mark.y);
      expect(traced[c]!).toBeLessThan(0.6);
    }
  });

  it('scatters the rubber over the whole glass, not in stripes', () => {
    const sixths = new Array<number>(6).fill(0);
    const columns = new Array<number>(6).fill(0);
    for (const c of GLASS_CELLS) columns[Math.floor(((c % GRID_W) * 6) / GRID_W)]!++;
    for (const g of many.get(0.6)!) for (const c of GLASS_CELLS) sixths[Math.floor(((c % GRID_W) * 6) / GRID_W)]! += g.rubber[c]!;
    const density = sixths.map((v, i) => v / columns[i]!);
    expect(Math.max(...density) / Math.min(...density)).toBeLessThan(1.4);
  });

  it('has clearly more bugs and rubber at dirtiness 1 than at 0.3', () => {
    for (const seed of SEEDS) {
      const [less, more] = [placeDirt(seed, 0.3), placeDirt(seed, 1)];
      expect(more.marks.length).toBeGreaterThan(2 * less.marks.length);
      expect(more.smudges.length).toBeGreaterThan(2 * less.smudges.length);
    }
  });

  it('gives every type a part of the total that matters', () => {
    for (const d of LEVELS) {
      const [sum, total] = [{ dust: 0, bugs: 0, rubber: 0 }, many.get(d)!.reduce((s, g) => s + weightedDirt(g), 0)];
      for (const g of many.get(d)!) {
        for (const c of GLASS_CELLS) for (const f of ['dust', 'bugs', 'rubber'] as const) sum[f] += g.weight[c]! * BLOCKING[f] * g[f][c]!;
      }
      expect(sum.bugs / total).toBeGreaterThan(0.1);
      expect(sum.rubber / total).toBeGreaterThan(0.06);
      expect(sum.dust / total).toBeLessThan(0.85);
    }
  });

  it('keeps the middle of the marks visible', () => {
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
  it('only scales each type as a whole, with no shape of its own in them', () => {
    const zones = [driverZone(), createSightZone({ ...DRIVER_EYE, x: 0.18 })];
    for (const seed of SEEDS.slice(0, 5)) {
      const [a, b] = zones.map((z) => generate(seed, 0.6, z)) as [DirtGrid, DirtGrid];
      for (const field of ['dust', 'bugs', 'rubber'] as const) {
        const cells = GLASS_CELLS.filter((c) => a[field][c]! > 0.2 && a[field][c]! < 0.8 && b[field][c]! < 1);
        const ratios = Array.from(cells, (c) => b[field][c]! / a[field][c]!);
        expect(cells.length).toBeGreaterThan(field === 'dust' ? 300 : 100);
        // One factor everywhere, up to the 1/255 steps.
        expect(Math.max(...ratios) - Math.min(...ratios)).toBeLessThan(0.05);
      }
    }
  });

  it('has as much of each type in the zone as in its mirror image, over 100 seeds', () => {
    const zone = driverZone();
    const inside = Array.from(GLASS_CELLS).filter((c) => zone.inside[c] === 1);
    const mirrored = inside.map((c) => c + GRID_W - 1 - 2 * (c % GRID_W));
    const sums = { dust: [0, 0], bugs: [0, 0], rubber: [0, 0] };
    for (let seed = 1; seed <= 100; seed++) {
      const g = generate(seed, 1);
      for (const field of ['dust', 'bugs', 'rubber'] as const) {
        for (const c of inside) sums[field][0]! += g[field][c]!;
        for (const c of mirrored) sums[field][1]! += g[field][c]!;
      }
    }
    for (const [inZone, inMirror] of Object.values(sums)) {
      expect(inZone! / inMirror!).toBeGreaterThan(0.85);
      expect(inZone! / inMirror!).toBeLessThan(1.18);
    }
  });
});
