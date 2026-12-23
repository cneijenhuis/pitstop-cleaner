import { describe, expect, it } from 'vitest';
import { Glove, openness } from './hand-glove.ts';
import { GRIP_POSE, WIPE_POSE } from './hand-poses.ts';
import { REST_POSE } from './hand-skeleton.ts';
import { gloveCage } from './hand-skin.ts';
import { applySubdivision, subdivide } from './hand-subdivide.ts';

const STRAIGHT = { side: 0, back: 0 };

describe('subdivide', () => {
  it('keeps every weight set summing to one, so the skin moves with the cage', () => {
    const cage = gloveCage();
    const s = subdivide(cage);
    const out = new Float32Array(s.count * 3);
    applySubdivision(s, new Float32Array(cage.count * 3).fill(7), out);
    for (const v of out) expect(v).toBeCloseTo(7, 3);
  });
});

describe('glove skin', () => {
  it('is one closed surface that is open only at the wrist', () => {
    const { quads } = gloveCage();
    const edges = new Map<string, number>();
    for (const q of quads) {
      q.forEach((a, k) => {
        const b = q[(k + 1) % 4]!;
        const id = `${a}>${b}`;
        // Every directed edge once: faces agree on what is outside.
        expect(edges.has(id)).toBe(false);
        edges.set(id, 1);
      });
    }
    const open = [...edges.keys()].filter((id) => !edges.has(id.split('>').reverse().join('>')));
    expect(open).toHaveLength(20);
  });

  for (const [name, pose] of [['rest', REST_POSE], ['grip', GRIP_POSE], ['wipe', WIPE_POSE]] as const) {
    it(`has finite points and unit normals (${name})`, () => {
      const g = new Glove(pose, STRAIGHT);
      expect(g.position.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < g.normal.length; i += 3) {
        expect(Math.hypot(g.normal[i]!, g.normal[i + 1]!, g.normal[i + 2]!)).toBeCloseTo(1, 3);
      }
    });
  }

  it('faces outwards: the enclosed volume is positive for both hands', () => {
    for (const mirror of [false, true]) {
      const g = new Glove(REST_POSE, STRAIGHT, mirror);
      let volume = 0;
      const p = (i: number, c: number) => g.position[i * 3 + c]!;
      for (let t = 0; t < g.index.length; t += 3) {
        const [a, b, c] = [g.index[t]!, g.index[t + 1]!, g.index[t + 2]!];
        if (a >= g.movingVertices) continue;
        volume +=
          (p(a, 0) * (p(b, 1) * p(c, 2) - p(b, 2) * p(c, 1)) - p(a, 1) * (p(b, 0) * p(c, 2) - p(b, 2) * p(c, 0)) + p(a, 2) * (p(b, 0) * p(c, 1) - p(b, 1) * p(c, 0))) / 6;
      }
      // A gloved adult hand is roughly 0.35 to 0.6 litre.
      expect(volume).toBeGreaterThan(300_000);
      expect(volume).toBeLessThan(650_000);
    }
  });

  it('mirrors the left hand into a right hand', () => {
    const l = new Glove(WIPE_POSE, STRAIGHT);
    const r = new Glove(WIPE_POSE, STRAIGHT, true);
    for (let i = 0; i < l.position.length; i += 3) {
      expect(r.position[i]).toBeCloseTo(-l.position[i]!, 4);
      expect(r.position[i + 1]).toBeCloseTo(l.position[i + 1]!, 4);
    }
  });

  it('has the breadth of a gloved hand', () => {
    const g = new Glove(REST_POSE, STRAIGHT);
    let min = 0;
    let max = 0;
    for (let i = 0; i < g.movingVertices; i++) {
      if (Math.abs(g.position[i * 3 + 1]! - 88) > 8 || g.position[i * 3 + 2]! < -10) continue;
      min = Math.min(min, g.position[i * 3]!);
      max = Math.max(max, g.position[i * 3]!);
    }
    expect(max - min).toBeGreaterThan(80);
    expect(max - min).toBeLessThan(95);
  });
});

describe('openness', () => {
  const finger = [{ a: [0, 0, 0] as [number, number, number], b: [0, 40, 0] as [number, number, number], ra: 10, rb: 10 }];
  it('darkens what faces a nearby finger and leaves the rest', () => {
    expect(openness([12, 20, 0], [-1, 0, 0], finger)).toBeLessThan(0.6);
    expect(openness([12, 20, 0], [1, 0, 0], finger)).toBe(1);
    expect(openness([200, 20, 0], [-1, 0, 0], finger)).toBeGreaterThan(0.95);
  });
});
