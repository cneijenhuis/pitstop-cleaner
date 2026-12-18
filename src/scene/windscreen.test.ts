import { describe, expect, it } from 'vitest';
import { GLASS, buildWindscreen, glassCenter, glassPoint, glassPointAtZ } from './windscreen.ts';

const SEG_U = 24;
const SEG_V = 12;

function vertex(d: ReturnType<typeof buildWindscreen>, i: number, j: number) {
  const k = j * (SEG_U + 1) + i;
  return {
    p: [d.positions[k * 3] as number, d.positions[k * 3 + 1] as number, d.positions[k * 3 + 2] as number],
    uv: [d.uvs[k * 2] as number, d.uvs[k * 2 + 1] as number],
  };
}

const dist = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - (b[i] as number)));

describe('buildWindscreen', () => {
  const data = buildWindscreen(SEG_U, SEG_V);

  it('has UVs spanning exactly 0 to 1 in both directions', () => {
    const us = Array.from(data.uvs).filter((_, i) => i % 2 === 0);
    const vs = Array.from(data.uvs).filter((_, i) => i % 2 === 1);
    expect(Math.min(...us)).toBeCloseTo(0, 6);
    expect(Math.max(...us)).toBeCloseTo(1, 6);
    expect(Math.min(...vs)).toBeCloseTo(0, 6);
    expect(Math.max(...vs)).toBeCloseTo(1, 6);
  });

  it('runs u left to right on screen from the hood and v from the base to the roof', () => {
    // The hood camera looks along +z, so screen-right is -x.
    const left = vertex(data, 0, 6);
    const right = vertex(data, SEG_U, 6);
    expect(left.uv[0]).toBe(0);
    expect(right.uv[0]).toBe(1);
    expect(right.p[0] as number).toBeLessThan(left.p[0] as number);
    const base = vertex(data, 12, 0);
    const roof = vertex(data, 12, SEG_V);
    expect(base.uv[1]).toBe(0);
    expect(roof.uv[1]).toBe(1);
    expect(roof.p[1] as number).toBeGreaterThan(base.p[1] as number);
    expect(roof.p[2] as number).toBeGreaterThan(base.p[2] as number);
  });

  it('faces outwards (up and forward) with consistent winding', () => {
    for (let t = 0; t < data.indices.length; t += 3) {
      const [a, b, c] = [data.indices[t], data.indices[t + 1], data.indices[t + 2]] as number[];
      const p = (v: number) => [data.positions[v * 3], data.positions[v * 3 + 1], data.positions[v * 3 + 2]] as number[];
      const [pa, pb, pc] = [p(a as number), p(b as number), p(c as number)] as [number[], number[], number[]];
      const e1 = pb.map((v, i) => v - (pa[i] as number));
      const e2 = pc.map((v, i) => v - (pa[i] as number));
      const ny = (e1[2] as number) * (e2[0] as number) - (e1[0] as number) * (e2[2] as number);
      const nz = (e1[0] as number) * (e2[1] as number) - (e1[1] as number) * (e2[0] as number);
      expect(ny).toBeGreaterThan(0);
      expect(nz).toBeLessThan(0);
    }
  });

  it('keeps the world size of a UV step within 15% across the glass', () => {
    // Metres per unit of u and of v, measured on every cell of the grid.
    const du: number[] = [];
    const dv: number[] = [];
    for (let j = 0; j < SEG_V; j++) {
      for (let i = 0; i < SEG_U; i++) {
        const a = vertex(data, i, j);
        const b = vertex(data, i + 1, j);
        const c = vertex(data, i, j + 1);
        du.push(dist(a.p, b.p) / ((b.uv[0] as number) - (a.uv[0] as number)));
        dv.push(dist(a.p, c.p) / ((c.uv[1] as number) - (a.uv[1] as number)));
      }
    }
    for (const sizes of [du, dv]) {
      const lo = Math.min(...sizes);
      const hi = Math.max(...sizes);
      expect(hi / lo - 1).toBeLessThanOrEqual(0.15);
    }
  });

  it('is at least 1.1 m wide at the base, 1.0 m at the roof and 0.7 m long', () => {
    const left = vertex(data, 0, 0);
    const right = vertex(data, SEG_U, 0);
    expect(dist(left.p, right.p)).toBeGreaterThan(1.1);
    const topL = vertex(data, 0, SEG_V);
    const topR = vertex(data, SEG_U, SEG_V);
    expect(dist(topL.p, topR.p)).toBeGreaterThan(1.0);
    expect(GLASS.length).toBeGreaterThanOrEqual(0.7);
    expect(glassCenter().y).toBeGreaterThan(GLASS.base.y);
  });

  it('keeps its curvature gentle: the bulge is at most 0.15 m over a 1.16 m chord', () => {
    expect(Math.max(GLASS.sagBottom, GLASS.sagTop) / GLASS.widthBottom).toBeLessThanOrEqual(0.13);
  });
});

describe('glassPointAtZ', () => {
  it('finds the point of the glass surface at a given z', () => {
    for (const [s, t] of [[0, 0], [0.5, 0.5], [0.2, 1], [0.5, 1.3]] as const) {
      const p = glassPoint(s, t);
      const q = glassPointAtZ(s, p.z);
      expect(q.t).toBeCloseTo(t, 6);
      expect(q.y).toBeCloseTo(p.y, 6);
      expect(q.x).toBeCloseTo(p.x, 6);
    }
  });
});
