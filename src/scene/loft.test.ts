import { describe, expect, it } from 'vitest';
import { archBottom, cutBelow, loft, resample, roundedPath, samples, sectionProfile, sectionTrack, topAt, track } from './loft.ts';
import type { LoftStation } from './loft.ts';

describe('track', () => {
  it('passes through its keys and holds the end values outside', () => {
    const f = track([[0, 1], [1, 3], [2, 2]]);
    expect(f(0)).toBeCloseTo(1);
    expect(f(1)).toBeCloseTo(3);
    expect(f(2)).toBeCloseTo(2);
    expect(f(-5)).toBe(1);
    expect(f(9)).toBe(2);
  });
  it('does not overshoot between keys', () => {
    const f = track([[0, 0], [1, 1], [2, 1], [3, 0]]);
    for (let z = 0; z <= 3; z += 0.01) {
      expect(f(z)).toBeGreaterThanOrEqual(-1e-9);
      expect(f(z)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});

describe('sectionProfile', () => {
  it('runs from the bottom centre around +x to the top centre', () => {
    const p = sectionProfile({ cx: 0, hw: 0.5, yb: 0.1, yt: 0.7, n: 4 });
    expect(p[0]).toEqual([0, 0.1]);
    expect(p[p.length - 1]).toEqual([0, 0.7]);
    const maxX = Math.max(...p.map((q) => q[0]));
    expect(maxX).toBeCloseTo(0.5, 3);
    expect(Math.min(...p.map((q) => q[0]))).toBeGreaterThanOrEqual(0);
  });
  it('narrows towards the bottom with a tumblehome', () => {
    const p = sectionProfile({ cx: 0, hw: 0.5, hwb: 0.3, yb: 0, yt: 1, n: 4 }, 200);
    const low = p.filter((q) => q[1] < 0.1);
    expect(Math.max(...low.map((q) => q[0]))).toBeLessThan(0.42);
  });
});

describe('resample', () => {
  it('keeps the ends and spaces points evenly', () => {
    const r = resample([[0, 0], [1, 0], [1, 3]], 5);
    expect(r[0]).toEqual([0, 0]);
    expect(r[4]![0]).toBeCloseTo(1);
    expect(r[4]![1]).toBeCloseTo(3);
    expect(r[1]![0]).toBeCloseTo(1);
    expect(r[1]![1]).toBeCloseTo(0);
    expect(r[2]![1]).toBeCloseTo(1);
  });
});

describe('loft', () => {
  const stations: LoftStation[] = [-1, 0, 1].map((z) => ({
    z,
    cx: 0,
    profile: sectionProfile({ cx: 0, hw: 0.5, yb: 0, yt: 1, n: 3 }),
  }));
  const s = loft(stations, { half: 9, capStart: true, capEnd: true });
  const P = (i: number) => [s.positions[i * 3]!, s.positions[i * 3 + 1]!, s.positions[i * 3 + 2]!];

  it('faces outwards everywhere', () => {
    const centre = [0, 0.5, 0];
    for (let t = 0; t < s.indices.length; t += 3) {
      const [a, b, c] = [P(s.indices[t]!), P(s.indices[t + 1]!), P(s.indices[t + 2]!)];
      const e1 = b.map((v, i) => v - a[i]!);
      const e2 = c.map((v, i) => v - a[i]!);
      const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
      const mid = [0, 1, 2].map((i) => (a[i]! + b[i]! + c[i]!) / 3);
      const out = mid.map((v, i) => v - centre[i]!);
      const area = Math.hypot(...n);
      if (area < 1e-9) continue;
      expect(n[0]! * out[0]! + n[1]! * out[1]! + n[2]! * out[2]!).toBeGreaterThan(0);
    }
  });

  it('measures girth from the top centre, positive on the +x side', () => {
    const R = 17;
    const top = s.uvs[8 * 2]!;
    expect(top).toBeCloseTo(0, 6);
    expect(s.uvs[0]).toBeGreaterThan(1); // bottom centre on +x: half the girth
    expect(s.uvs[(R - 1) * 2]).toBeCloseTo(-s.uvs[0]!, 6);
    expect(s.uvs[1]).toBe(-1);
  });
});

describe('archBottom and samples', () => {
  it('opens the arch over the axle and keeps the floor elsewhere', () => {
    const a = archBottom(0, 0.34, 0.38, 0.1);
    expect(a.at(0)).toBeCloseTo(0.72);
    expect(a.at(0.5)).toBe(0.1);
    expect(a.at(0.379)).toBeGreaterThan(0.34);
    const z = samples(-1, 1, 0.25, a.breaks);
    expect(z[0]).toBe(-1);
    expect(z[z.length - 1]).toBe(1);
    for (const b of a.breaks) expect(z).toContain(+b.toFixed(5));
    expect([...z].sort((p, q) => p - q)).toEqual(z);
  });
});

describe('elliptical arches, cut profiles and section heights', () => {
  it('can be lower than it is long', () => {
    const a = archBottom(1, 0.3, 0.38, 0.1, 0.3);
    expect(a.at(1)).toBeCloseTo(0.6);
    expect(a.at(1.37)).toBeGreaterThan(0.3);
    expect(a.at(1.39)).toBe(0.1);
  });

  it('cuts the bottom off without changing the surface above', () => {
    const s = { cx: 0, hw: 0.2, yb: 0.1, yt: 0.7, ym: 0.5, n: 5, nb: 14 };
    const full = sectionProfile(s, 48);
    const { profile, splits } = cutBelow(full, 0.62);
    expect(Math.min(...profile.map((p) => p[1]))).toBeCloseTo(0.62);
    expect(profile[splits[0]]![1]).toBeCloseTo(0.62);
    expect(profile.slice(2)).toEqual(full.filter((p) => p[1] > 0.62));
    expect(cutBelow(full, 0.05).profile).toEqual(full);
  });

  it('keeps the upper vertices of a loft where the lower edge jumps', () => {
    const s = { cx: 0, hw: 0.2, yb: 0.1, yt: 0.7, ym: 0.5, n: 5, nb: 14 };
    const st = [0.1, 0.33].map((yb, i) => ({ z: i, cx: 0, ...cutBelow(sectionProfile(s, 48), yb) }));
    const half = 18;
    const d = loft(st, { half });
    const ring = 2 * half - 1;
    for (let k = 8; k < half; k++) {
      expect(d.positions[k * 3]!).toBeCloseTo(d.positions[(ring + k) * 3]!, 6);
      expect(d.positions[k * 3 + 1]!).toBeCloseTo(d.positions[(ring + k) * 3 + 1]!, 6);
    }
  });

  it('gives the height of the upper surface', () => {
    const s = sectionTrack({ hw: [[0, 0.4]], yb: [[0, 0]], yt: [[0, 1]], n: [[0, 2]] })(0);
    expect(topAt(s, 0)).toBeCloseTo(1);
    expect(topAt(s, 0.4)).toBe(-Infinity);
    expect(topAt(s, 0.2)).toBeCloseTo(0.5 + 0.5 * Math.sqrt(0.75));
  });
});

describe('roundedPath', () => {
  const L = [{ x: 0, y: 0 }, { x: 1, y: 0, r: 0.1, n: 5 }, { x: 1, y: 1 }];
  it('rounds a corner with an arc tangent to both edges', () => {
    const p = roundedPath(L);
    expect(p).toHaveLength(7);
    expect(p[1]![0]).toBeCloseTo(0.9);
    expect(p[1]![1]).toBeCloseTo(0);
    expect(p[5]![0]).toBeCloseTo(1);
    expect(p[5]![1]).toBeCloseTo(0.1);
    for (const q of p.slice(1, 6)) expect(Math.hypot(q[0] - 0.9, q[1] - 0.1)).toBeCloseTo(0.1);
  });
  it('shrinks a radius that does not fit', () => {
    const p = roundedPath([L[0]!, { x: 1, y: 0, r: 5, n: 3 }, L[2]!]);
    expect(p[1]![0]).toBeGreaterThan(0.5);
  });
});

describe('loft of full rings', () => {
  it('keeps left and right different and measures girth from the top', () => {
    const ring: [number, number][] = [[0, 0.5], [1, 0.5], [1, 1], [0, 1], [-1, 1], [-1, 0], [0, 0.5]];
    const d = loft([0, 1].map((z) => ({ z, cx: 2, ring, profile: ring.slice(0, 4) })), { half: 4 });
    expect(d.positions.slice(3, 6)).toEqual([3, 0.5, 0]);
    expect(d.positions.slice(15, 18)).toEqual([1, 0, 0]);
    expect(d.uvs[6]).toBeCloseTo(0);
    expect(d.uvs[4]).toBeCloseTo(1);
    expect(d.uvs[8]).toBeCloseTo(-1);
  });
});
