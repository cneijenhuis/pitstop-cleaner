import { carShape } from '../cars/current.ts';
import { describe, expect, it } from 'vitest';
import { DEG } from '../camera/math.ts';
import { hoodSection } from './hood.ts';
import { topAt } from './loft.ts';
import {
  GLASS_UV_SIZE,
  buildWindscreen,
  coneAtZ,
  conePoint,
  glassCenter,
  glassNormal,
  glassPoint,
  glassUv,
  isOnGlass,
} from './windscreen.ts';

const SEG_U = 28;
const SEG_V = 12;

function vertex(d: ReturnType<typeof buildWindscreen>, i: number, j: number) {
  const k = j * (SEG_U + 1) + i;
  return {
    p: [d.positions[k * 3] as number, d.positions[k * 3 + 1] as number, d.positions[k * 3 + 2] as number],
    uv: [d.uvs[k * 2] as number, d.uvs[k * 2 + 1] as number] as [number, number],
  };
}

const dist = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - (b[i] as number)));
const arr = (p: { x: number; y: number; z: number }) => [p.x, p.y, p.z];

describe('buildWindscreen', () => {
  const data = buildWindscreen(SEG_U, SEG_V);
  const us = Array.from(data.uvs).filter((_, i) => i % 2 === 0);
  const vs = Array.from(data.uvs).filter((_, i) => i % 2 === 1);

  it('has UVs within 0 to 1 that reach both ends', () => {
    expect(Math.min(...us)).toBeGreaterThanOrEqual(-1e-6);
    expect(Math.max(...us)).toBeLessThanOrEqual(1 + 1e-6);
    expect(Math.min(...vs)).toBeGreaterThanOrEqual(-1e-6);
    expect(Math.max(...vs)).toBeLessThanOrEqual(1 + 1e-6);
    expect(Math.min(...us)).toBeLessThan(0.005);
    expect(Math.max(...us)).toBeGreaterThan(0.995);
    expect(Math.min(...vs)).toBeLessThan(0.005);
    expect(Math.max(...vs)).toBeGreaterThan(0.995);
  });

  it('centres u on the centreline and stops short of 0 and 1 in the narrower upper rows', () => {
    for (let j = 0; j <= SEG_V; j++) expect(vertex(data, SEG_U / 2, j).uv[0]).toBeCloseTo(0.5, 6);
    // The glass of the GT3, fitted to its model, is nearly as wide at the roof as at the base.
    const narrowing = carShape().cleanerPose === 'kneel' ? 0.05 : 0.1;
    expect(vertex(data, 0, SEG_V).uv[0]).toBeGreaterThan(narrowing);
    expect(vertex(data, SEG_U, SEG_V).uv[0]).toBeLessThan(1 - narrowing);
    for (let j = 0; j <= SEG_V; j++) {
      expect(vertex(data, 0, j).uv[0] + vertex(data, SEG_U, j).uv[0]).toBeCloseTo(1, 5);
    }
  });

  it('runs u left to right on screen from the hood and v from the base to the roof', () => {
    // The hood camera looks along +z, so screen-right is -x.
    for (let j = 0; j <= SEG_V; j++) {
      for (let i = 0; i < SEG_U; i++) {
        const [a, b] = [vertex(data, i, j), vertex(data, i + 1, j)];
        expect(b.uv[0]).toBeGreaterThan(a.uv[0]);
        expect(b.p[0] as number).toBeLessThan(a.p[0] as number);
      }
    }
    const base = vertex(data, SEG_U / 2, 0);
    const roof = vertex(data, SEG_U / 2, SEG_V);
    expect(base.uv[1]).toBeCloseTo(0, 6);
    expect(roof.uv[1]).toBeCloseTo(1, 6);
    expect(roof.p[1] as number).toBeGreaterThan(base.p[1] as number);
    expect(roof.p[2] as number).toBeGreaterThan(base.p[2] as number);
  });

  it('faces outwards with consistent winding and matching normals', () => {
    const p = (v: number) => Array.from(data.positions.slice(v * 3, v * 3 + 3));
    for (let t = 0; t < data.indices.length; t += 3) {
      const ia = data.indices[t] as number;
      const [a, b, c] = [p(ia), p(data.indices[t + 1] as number), p(data.indices[t + 2] as number)];
      const e1 = b.map((v, i) => v - (a[i] as number)) as [number, number, number];
      const e2 = c.map((v, i) => v - (a[i] as number)) as [number, number, number];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const l = Math.hypot(...n);
      const m = Array.from(data.normals.slice(ia * 3, ia * 3 + 3));
      expect(n.reduce((s, v, i) => s + v * (m[i] as number), 0) / l).toBeGreaterThan(0.99);
      expect(n[1] as number).toBeGreaterThan(0);
      expect(n[2] as number).toBeLessThan(0);
    }
  });

  it('keeps the world size of a UV step within 15% across the glass, in both directions', () => {
    // Solve each triangle for the metres per unit of u at constant v, and of v at constant u.
    const du: number[] = [];
    const dv: number[] = [];
    for (let t = 0; t < data.indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => {
        const v = data.indices[t + k] as number;
        return vertex(data, v % (SEG_U + 1), Math.floor(v / (SEG_U + 1)));
      }) as [ReturnType<typeof vertex>, ReturnType<typeof vertex>, ReturnType<typeof vertex>];
      const [u1, v1] = [b.uv[0] - a.uv[0], b.uv[1] - a.uv[1]];
      const [u2, v2] = [c.uv[0] - a.uv[0], c.uv[1] - a.uv[1]];
      const det = u1 * v2 - u2 * v1;
      const e1 = b.p.map((v, i) => v - (a.p[i] as number));
      const e2 = c.p.map((v, i) => v - (a.p[i] as number));
      du.push(Math.hypot(...e1.map((v, i) => (v * v2 - (e2[i] as number) * v1) / det)));
      dv.push(Math.hypot(...e1.map((v, i) => ((e2[i] as number) * u1 - v * u2) / det)));
    }
    for (const [sizes, want] of [[du, GLASS_UV_SIZE.u], [dv, GLASS_UV_SIZE.v]] as const) {
      expect(Math.max(...sizes) / Math.min(...sizes) - 1).toBeLessThanOrEqual(0.15);
      expect(sizes.reduce((s, v) => s + v, 0) / sizes.length).toBeCloseTo(want, 2);
    }
  });

  // The sizes of the two prototypes; those of the GT3 are in its own test.
  it.skipIf(carShape().cleanerPose === 'kneel')('has the size and rake of the real cars', () => {
    const p = (s: number, t: number) => arr(glassPoint(s, t));
    const chord = (t: number) => dist(p(0, t), p(1, t));
    expect(chord(0)).toBeGreaterThanOrEqual(0.75);
    expect(chord(0)).toBeLessThanOrEqual(0.9);
    expect(chord(1)).toBeGreaterThanOrEqual(0.5);
    expect(chord(1)).toBeLessThanOrEqual(0.6);
    const [base, top] = [glassPoint(0.5, 0), glassPoint(0.5, 1)];
    const length = dist(arr(base), arr(top));
    expect(length).toBeGreaterThanOrEqual(0.47);
    expect(length).toBeLessThanOrEqual(0.6);
    const rake = Math.atan2(top.y - base.y, top.z - base.z) / DEG;
    expect(rake).toBeGreaterThanOrEqual(26);
    expect(rake).toBeLessThanOrEqual(32);
    expect(glassCenter().y).toBeGreaterThan(p(0, 0)[1] as number);
  });
});

describe('fit with the bodywork', () => {
  it('meets the hood along the whole lower edge', () => {
    for (let s = 0; s <= 1.0001; s += 0.05) {
      const p = glassPoint(Math.min(1, s), 0);
      expect(p.y).toBeCloseTo(topAt(hoodSection(p.z), p.x), 3);
    }
  });

  it('meets the hood almost level from corner to corner', () => {
    const ys = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((s) => glassPoint(s, 0).y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.025);
  });

  it('finds the cone at a given z and lifts points along the normal', () => {
    for (const phi of [0, 0.4, 1]) {
      const p = conePoint(phi, 0.9);
      expect(coneAtZ(phi, p.z)).toBeCloseTo(0.9, 9);
      const n = glassNormal(phi);
      expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 9);
    }
    expect(dist(arr(glassPoint(0.3, 0.4, 0.02)), arr(glassPoint(0.3, 0.4)))).toBeCloseTo(0.02, 9);
  });
});

describe('isOnGlass', () => {
  it('accepts points of the glass and rejects points just past its edges', () => {
    for (let t = 0.02; t < 1; t += 0.08) {
      for (let s = 0.02; s < 1; s += 0.08) expect(isOnGlass(...glassUv(s, t))).toBe(true);
      const [left, v] = glassUv(0, t);
      const [right] = glassUv(1, t);
      expect(isOnGlass(left - 0.01, v)).toBe(false);
      expect(isOnGlass(right + 0.01, v)).toBe(false);
    }
    for (let s = 0.05; s < 1; s += 0.1) {
      const [u0, v0] = glassUv(s, 0);
      const [u1, v1] = glassUv(s, 1);
      expect(isOnGlass(u0, v0 - 0.01)).toBe(false);
      expect(isOnGlass(u1, v1 + 0.01)).toBe(false);
    }
  });

  it('masks out the corners of the UV square and is symmetric', () => {
    for (const [u, v] of [[0.01, 0.01], [0.99, 0.01], [0.01, 0.99], [0.99, 0.99], [-0.1, 0.5], [0.5, 1.1]] as const) {
      expect(isOnGlass(u, v)).toBe(false);
    }
    expect(isOnGlass(0.5, 0.5)).toBe(true);
    let n = 0;
    for (let i = 0; i < 50; i++) {
      for (let j = 0; j < 50; j++) {
        const [u, v] = [(i + 0.5) / 50, (j + 0.5) / 50];
        expect(isOnGlass(u, v)).toBe(isOnGlass(1 - u, v));
        if (isOnGlass(u, v)) n++;
      }
    }
    expect(n / 2500).toBeGreaterThan(0.55);
    expect(n / 2500).toBeLessThan(0.9);
  });
});
