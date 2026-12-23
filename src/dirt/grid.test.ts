import { describe, expect, it } from 'vitest';
import { GLASS_UV_SIZE, isOnGlass, isOnVisibleGlass } from '../scene/windscreen.ts';
import { generate } from './generate.ts';
import { CELL_COUNT, CELL_MM, DirtGrid, FIELDS, GLASS_CELLS, GLASS_MASK, GRID_H, GRID_W } from './grid.ts';
import { coverage, markStart, quality, weightedDirt } from './measure.ts';

const fresh = () => new DirtGrid(new Float32Array(CELL_COUNT).fill(1));
const offGlass = Array.from(GLASS_MASK.keys()).filter((c) => !GLASS_MASK[c]);

describe('DirtGrid', () => {
  it('has square cells of at most 6 mm over the UV square', () => {
    expect((GLASS_UV_SIZE.u * 1000) / GRID_W).toBeLessThanOrEqual(6);
    expect((GLASS_UV_SIZE.v * 1000) / GRID_H).toBeLessThanOrEqual(6);
    expect(CELL_MM.u / CELL_MM.v).toBeCloseTo(1, 1);
    for (const f of FIELDS) expect(fresh()[f].length).toBe(GRID_W * GRID_H);
  });

  it('masks exactly the cells whose centre is on the visible glass', () => {
    for (let c = 0; c < CELL_COUNT; c++) {
      const [u, v] = [((c % GRID_W) + 0.5) / GRID_W, (Math.floor(c / GRID_W) + 0.5) / GRID_H];
      expect(GLASS_MASK[c] === 1).toBe(isOnVisibleGlass(u, v));
      if (GLASS_MASK[c]) expect(isOnGlass(u, v)).toBe(true);
    }
    expect(Array.from(GLASS_CELLS).every((c) => GLASS_MASK[c] === 1)).toBe(true);
    expect(GLASS_CELLS.length + offGlass.length).toBe(CELL_COUNT);
  });

  it('keeps cells beside the glass empty at the highest dirtiness', () => {
    for (let seed = 0; seed < 10; seed++) {
      const g = generate(seed, 1);
      for (const f of FIELDS) expect(offGlass.every((c) => g[f][c] === 0)).toBe(true);
    }
  });

  it('ignores cells beside the glass when setting and measuring', () => {
    const g = fresh();
    g.set('dust', GLASS_CELLS[0]!, 0.5);
    markStart(g);
    const before = weightedDirt(g);
    for (const f of FIELDS) g.set(f, offGlass[0]!, 1);
    for (const f of FIELDS) expect(g[f][offGlass[0]!]).toBe(0);
    // Even a direct write off the glass must not count.
    for (const c of offGlass) for (const f of FIELDS) g[f][c] = 1;
    expect(weightedDirt(g)).toBe(before);
    expect(coverage(g)).toBe(0);
    expect(quality(g)).toBe(1);
  });

  it('keeps amounts within 0 and 1', () => {
    const g = fresh();
    const c = GLASS_CELLS[100]!;
    for (const f of FIELDS) {
      g.add(f, c, 0.8);
      g.add(f, c, 0.8);
      expect(g[f][c]).toBe(1);
      g.add(f, c, -3);
      expect(g[f][c]).toBe(0);
      g.set(f, c, Number.NaN);
      expect(g[f][c]).toBe(0);
    }
    for (let seed = 0; seed < 10; seed++) {
      const dirty = generate(seed, 1);
      for (const f of FIELDS) expect(dirty[f].every((v) => v >= 0 && v <= 1)).toBe(true);
    }
  });

  it('raises the version on a change only', () => {
    const g = fresh();
    const c = GLASS_CELLS[0]!;
    g.set('bugs', c, 0.3);
    expect(g.version).toBe(1);
    g.set('bugs', c, 0.3);
    g.add('dust', c, -1);
    g.set('bugs', offGlass[0]!, 1);
    expect(g.version).toBe(1);
    g.add('bugs', c, 0.1);
    expect(g.version).toBe(2);
  });
});
