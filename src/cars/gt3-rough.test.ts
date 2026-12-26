/*
 * The plain model of the GT3: its glass, how it is looked at and its dirt, against the limits of the spec.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fovFor, hoodPoseFor } from '../camera/controller.ts';
import { project } from '../camera/framing.ts';
import { handLayout } from '../camera/hand-layout.ts';
import { generate, soil } from '../dirt/generate.ts';
import { CELL_COUNT, CELL_MM, GLASS_CELLS, cellCentre } from '../dirt/grid.ts';
import { copyDirt } from '../dirt/measure.ts';
import { levelOn, LEVELS } from '../dirt/levels.ts';
import { driverZone } from '../dirt/sight-zone.ts';
import { score } from '../score/score.ts';
import { GLASS_LIFT, buildWindscreen, glassCenter, glassOutline, glassPoint } from '../scene/windscreen.ts';
import { screenToGlass } from '../tools/glass-hit.ts';
import { BRISK_SPEED, briskStop, goodStop, play } from '../tools/scripted-stop.ts';
import type { Pass } from '../tools/scripted-stop.ts';
import { useShape } from './current.ts';
import { GT3_ROUGH } from './gt3-rough.ts';
import { LMP2 } from './lmp2.ts';
import type { CarShape } from './shape.ts';

function glassArea(): number {
  const { positions: p, indices } = buildWindscreen(28, 12);
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((d) => p[indices[i + k]! * 3 + d]!));
    const u = [0, 1, 2].map((d) => b![d]! - a![d]!);
    const v = [0, 1, 2].map((d) => c![d]! - a![d]!);
    area += Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2;
  }
  return area;
}

/** The glass on a screen of this size, seen from the hood. */
function seen(width: number, height: number) {
  const aspect = width / height;
  const fovY = fovFor(aspect);
  const pose = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, aspect);
  const at = glassOutline().map((p) => {
    const q = project({ ...pose, fovY, aspect }, p)!;
    return { x: ((q.x + 1) / 2) * width, y: ((1 - q.y) / 2) * height };
  });
  const xs = at.map((q) => q.x);
  const ys = at.map((q) => q.y);
  return { pose, fovY, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Points of a 30 second stop on the car of `shape` with its own dirt. */
function points(shape: CarShape, seed: number, passes: () => Pass[], speed?: number): number {
  useShape(shape);
  const { bugs, grip } = levelOn(LEVELS.normal, shape.dirt);
  return score({ ...play(generate(seed, 0.6, driverZone(), bugs), passes(), 30, { speed, grip }), overrun: 0 }).total;
}

const SEEDS = Array.from({ length: 20 }, (_, n) => n + 1);
const mean = (shape: CarShape, passes: () => Pass[], speed?: number) => SEEDS.reduce((sum, s) => sum + points(shape, s, passes, speed), 0) / SEEDS.length;

describe('the glass of the plain GT3', () => {
  let lmp2 = 0;
  beforeAll(() => {
    useShape(LMP2);
    lmp2 = glassArea();
    useShape(GT3_ROUGH);
  });
  afterAll(() => useShape(LMP2));

  it('has at least 1.4 times the area of the LMP2 glass', () => {
    expect(glassArea() / lmp2).toBeGreaterThanOrEqual(2);
  });

  it('is at least 45% as high as wide on an upright phone, under the middle of it', () => {
    for (const [w, h] of [[390, 844], [375, 667]] as const) {
      const { left, right, top, bottom } = seen(w, h);
      expect((bottom - top) / (right - left)).toBeGreaterThanOrEqual(0.45);
      expect((right - left) / w).toBeGreaterThanOrEqual(0.85);
      expect((top + bottom) / 2 / h).toBeGreaterThan(0.54);
    }
  });

  it('has cells of at most 6 mm, more of them than on the LMP2, and grids that follow the change of car', () => {
    expect(Math.max(CELL_MM.u, CELL_MM.v)).toBeLessThanOrEqual(6);
    expect(CELL_COUNT).toBeGreaterThan(176 * 106);
    useShape(LMP2);
    const [grid, small] = [generate(1, 0.6), CELL_COUNT];
    const copy = copyDirt(grid);
    useShape(GT3_ROUGH);
    soil(grid, 1, 0.6);
    expect(grid.dust.length).toBe(CELL_COUNT);
    expect(copyDirt(grid, copy).dust).toEqual(grid.dust);
    useShape(LMP2);
    soil(grid, 1, 0.6);
    expect(grid.dust.length).toBe(small);
    useShape(GT3_ROUGH);
  });

  it('can be touched at every point of it, in both formats', () => {
    for (const [width, height] of [[390, 844], [844, 390]] as const) {
      const { pose, fovY } = seen(width, height);
      for (let i = 0; i <= 10; i++) {
        for (let j = 0; j <= 6; j++) {
          // A little inside the edges.
          const p = glassPoint(0.02 + 0.96 * (i / 10), 0.04 + 0.92 * (j / 6), GLASS_LIFT);
          const q = project({ ...pose, fovY, aspect: width / height }, p)!;
          expect(screenToGlass({ pose, fovY, width, height }, { x: ((q.x + 1) / 2) * width, y: ((1 - q.y) / 2) * height }), `${i} ${j}`).not.toBeNull();
        }
      }
    }
  });

  it('has its lower corners clear of the resting hands in landscape', () => {
    const [w, h] = [844, 390];
    const { left, right, fovY } = seen(w, h);
    const { left: l, right: r } = handLayout(w / h, fovY);
    const px = (x: number) => w / 2 + (x / (0.5 * Math.tan((fovY * Math.PI) / 360))) * (h / 2);
    expect(px(l.x)).toBeLessThan(left);
    expect(px(r.x)).toBeGreaterThan(right);
  });
});

describe('the dirt of the plain GT3', () => {
  afterAll(() => useShape(LMP2));

  it('holds less firmly than that of the LMP2, of every kind, with at most 60% of the bugs for its area', () => {
    expect(Math.min(...Object.values(GT3_ROUGH.dirt.grip))).toBeGreaterThan(Math.max(...Object.values(LMP2.dirt.grip)));
    expect(GT3_ROUGH.dirt.bugs).toBeLessThanOrEqual(0.6 * LMP2.dirt.bugs);
  });

  it('is the easiest: at least 97 points for the good stop, and 4 more than on the LMP2 for the brisk one', () => {
    const good = mean(GT3_ROUGH, goodStop);
    expect(good).toBeGreaterThanOrEqual(97);
    expect(mean(GT3_ROUGH, briskStop, BRISK_SPEED)).toBeGreaterThanOrEqual(mean(LMP2, briskStop, BRISK_SPEED) + 4);
  }, 120000);

  it('gives more for the whole glass than for the sight zone alone', () => {
    useShape(GT3_ROUGH);
    const zone = (): Pass[] => {
      const { inside } = driverZone();
      const cells = Array.from(GLASS_CELLS).filter((c) => inside[c] === 1).map(cellCentre);
      const [x0, x1] = [Math.min(...cells.map((c) => c[0])), Math.max(...cells.map((c) => c[0]))];
      const [y0, y1] = [Math.min(...cells.map((c) => c[1])), Math.max(...cells.map((c) => c[1]))];
      const path = [0.25, 0.75].flatMap((s, n) => {
        const y = y0 + s * (y1 - y0);
        const ends = [{ x: x0, y }, { x: x1, y }];
        return n % 2 ? ends.reverse() : ends;
      });
      return [{ action: 'spray', path: [{ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, ...path] }, { action: 'wipe', path }];
    };
    for (const seed of [1, 2, 7]) expect(points(GT3_ROUGH, seed, zone)).toBeLessThan(points(GT3_ROUGH, seed, goodStop));
  });
});
