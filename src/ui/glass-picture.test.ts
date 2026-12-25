import { describe, expect, it } from 'vitest';
import { useShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { TEST_SHAPE } from '../cars/test-shape.ts';
import { isOnVisibleGlass } from '../scene/windscreen.ts';
import { generate } from '../dirt/generate.ts';
import { CELL_COUNT, GLASS_CELLS, GRID_H, GRID_W } from '../dirt/grid.ts';
import { PICTURE_COLORS, PICTURE_H, PICTURE_W, glassPixels } from './glass-picture.ts';
import type { PictureCells } from './glass-picture.ts';

const empty = (): Required<PictureCells> => ({
  dust: new Float32Array(CELL_COUNT),
  bugs: new Float32Array(CELL_COUNT),
  rubber: new Float32Array(CELL_COUNT),
  smear: new Float32Array(CELL_COUNT),
  strokeX: new Float32Array(CELL_COUNT).fill(1),
  strokeY: new Float32Array(CELL_COUNT).fill(0.5),
});

/** Pixels that differ between two pictures, with their bounds. */
function changed(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let [count, x0, x1, y0, y1] = [0, PICTURE_W, 0, PICTURE_H, 0];
  for (let p = 0; p < a.length / 4; p++) {
    if (a[p * 4] === b[p * 4] && a[p * 4 + 1] === b[p * 4 + 1] && a[p * 4 + 2] === b[p * 4 + 2]) continue;
    const [x, y] = [p % PICTURE_W, Math.floor(p / PICTURE_W)];
    [count, x0, x1, y0, y1] = [count + 1, Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }
  return { count, width: x1 - x0 + 1, height: y1 - y0 + 1, x: (x0 + x1) / 2 / PICTURE_W, y: (y0 + y1) / 2 / PICTURE_H };
}

const clean = glassPixels(empty());
const cellIn = (u: number, v: number) => Math.floor(v * GRID_H) * GRID_W + Math.floor(u * GRID_W);

describe('the picture of the windscreen', () => {
  it('is the glass, clear around it', () => {
    const at = (u: number, v: number) => [...clean.slice((Math.floor((1 - v) * PICTURE_H) * PICTURE_W + Math.floor(u * PICTURE_W)) * 4).slice(0, 4)];
    expect(at(0.5, 0.5)).toEqual([...PICTURE_COLORS.glass, 255]);
    expect(at(0.01, 0.99)[3]).toBe(0);
  });

  it('shows one cell of bugs or rubber where it is, large enough to find at 300 px', () => {
    for (const field of ['bugs', 'rubber'] as const) {
      const cells = empty();
      cells[field][cellIn(0.25, 0.3)] = 0.2;
      const mark = changed(clean, glassPixels(cells));
      expect(mark.x).toBeCloseTo(0.25, 1);
      // Upwards on the glass is upwards in the picture.
      expect(mark.y).toBeCloseTo(0.7, 1);
      expect((mark.width * 300) / PICTURE_W).toBeGreaterThanOrEqual(4);
      expect((mark.height * 300) / PICTURE_W).toBeGreaterThanOrEqual(4);
    }
  });

  it('shows dust and smears, and nothing for nothing', () => {
    for (const field of ['dust', 'smear'] as const) {
      const cells = empty();
      for (const c of GLASS_CELLS) if (c % GRID_W < 20) cells[field][c] = 0.15;
      expect(changed(clean, glassPixels(cells)).count, field).toBeGreaterThan(1000);
    }
    expect(changed(clean, glassPixels(empty())).count).toBe(0);
  });

  it('shows a windscreen as made, without smears', () => {
    const { dust, bugs, rubber } = generate(7, 0.6);
    expect(changed(clean, glassPixels({ dust, bugs, rubber })).count).toBeGreaterThan(20000);
  });
});

describe('the picture of another glass', () => {
  it('has its height and its outline, and those of the former one again', () => {
    const was = { height: PICTURE_H, pixels: glassPixels(empty()) };
    useShape(TEST_SHAPE);
    const pixels = glassPixels(empty());
    expect(PICTURE_H).not.toBe(was.height);
    expect(pixels.length).toBe(PICTURE_W * PICTURE_H * 4);
    // Glass is where this glass is, not where the former was.
    let astray = 0;
    for (let y = 2; y < PICTURE_H; y += 5) for (let x = 2; x < PICTURE_W; x += 5) {
      if (pixels[(y * PICTURE_W + x) * 4 + 3] !== (isOnVisibleGlass((x + 0.5) / PICTURE_W, 1 - (y + 0.5) / PICTURE_H) ? 255 : 0)) astray++;
    }
    expect(astray).toBe(0);
    useShape(LMP2);
    expect([PICTURE_H, glassPixels(empty())]).toEqual([was.height, was.pixels]);
  });
});
