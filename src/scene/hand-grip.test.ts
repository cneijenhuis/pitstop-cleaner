import { describe, expect, it } from 'vitest';
import { bottleDistance, bottleShell, bottleSolid, headDistance, triggerDistance, triggerMesh, triggerTurn } from './hand-bottle.ts';
import { clothMesh, glassHeight, handAbove } from './hand-cloth.ts';
import { Glove, GloveTrack } from './hand-glove.ts';
import { into } from './hand-mesh.ts';
import type { V3 } from './hand-mesh.ts';
import { BOTTLE_IN_HAND, GRIP_WRIST, WIPE_POSE, WIPE_WRIST, gripPose } from './hand-poses.ts';
import { handCapsules, poseSkeleton } from './hand-skeleton.ts';
import { gloveCage } from './hand-skin.ts';
import { subdivide } from './hand-subdivide.ts';

const DIGITS = ['index', 'middle', 'ring', 'little', 'thumb', 'palm'] as const;
type Digit = (typeof DIGITS)[number];

/** Which digit every skin vertex belongs to: the palm's quads come first, then the digits in turn. */
const owner = (() => {
  const cage = gloveCage();
  const sub = subdivide(cage);
  const perDigit = 9 * 8 + 4;
  const palm = cage.quads.length - 5 * perDigit;
  const of = new Map<number, Digit>();
  sub.quadPoints.forEach((points, q) => {
    const d = q < palm ? 'palm' : DIGITS[Math.floor((q - palm) / perDigit)]!;
    for (const p of points) if (!of.has(p)) of.set(p, d);
  });
  return Array.from(sub.point, (p) => of.get(p)!);
})();

/** Smallest signed gap (mm) of every digit's skin to the bottle and to the trigger. */
function gaps(pull: number) {
  const glove = new Glove(gripPose(pull), GRIP_WRIST);
  const out = Object.fromEntries(DIGITS.map((d) => [d, { bottle: Infinity, trigger: Infinity }])) as Record<Digit, { bottle: number; trigger: number }>;
  owner.forEach((d, i) => {
    const p = into(BOTTLE_IN_HAND, [glove.position[i * 3]!, glove.position[i * 3 + 1]!, glove.position[i * 3 + 2]!] as V3);
    out[d].bottle = Math.min(out[d].bottle, bottleDistance(p), headDistance(p));
    out[d].trigger = Math.min(out[d].trigger, triggerDistance(p, pull));
  });
  return out;
}

describe('grip on the bottle', () => {
  const rest = gaps(0);
  it('touches the neck with thumb, middle, ring and little finger within 2 mm', () => {
    for (const d of ['thumb', 'middle', 'ring', 'little'] as const) expect(Math.abs(rest[d].bottle), d).toBeLessThan(2);
  });
  it('lets the palm rest on the neck, pressed by at most the thickness of the glove', () => {
    expect(rest.palm.bottle).toBeLessThan(0.5);
    expect(rest.palm.bottle).toBeGreaterThan(-3);
  });
  for (const pull of [0, 0.25, 0.5, 0.75, 1]) {
    it(`keeps the index finger on the trigger at a pull of ${pull}`, () => {
      const g = gaps(pull);
      expect(Math.abs(g.index.trigger)).toBeLessThan(2);
      expect(g.index.bottle).toBeGreaterThan(0);
      for (const d of ['middle', 'ring', 'little', 'thumb'] as const) expect(g[d].trigger, d).toBeGreaterThan(-2);
    });
  }
  for (const pull of [0, 0.5, 1]) {
    it(`hooks the index finger over the front of the trigger at a pull of ${pull}`, () => {
      const [x, , z] = into(BOTTLE_IN_HAND, poseSkeleton(gripPose(pull)).fingers[0]!.tip);
      // The hand comes from the far side (-z); the blade is 14 mm wide, so +4 is well past its middle.
      expect(z).toBeGreaterThan(4);
      // In front of the blade as seen from the neck.
      expect(x).toBeGreaterThan(30);
    });
  }
  it('turns the trigger towards the neck', () => {
    const blade = triggerMesh().pos;
    const low = blade.indexOf(Math.min(...blade.filter((_, i) => i % 3 === 1))) - 1;
    const [x, y] = [blade[low]!, blade[low + 1]!];
    const a = triggerTurn(1);
    expect(x * Math.cos(a) - y * Math.sin(a)).toBeLessThan(x - 5);
    expect(triggerTurn(0)).toBeCloseTo(0);
  });
  it('plays the prepared squeeze within half a millimetre of the real pose', () => {
    const exact = new Glove(gripPose(0), GRIP_WRIST);
    const played = new Glove(gripPose(0), GRIP_WRIST);
    const track = new GloveTrack(played, gripPose);
    for (const pull of [0.04, 0.37, 0.71, 1, 0]) {
      exact.setPose(gripPose(pull), false);
      track.play(pull);
      let off = 0;
      exact.position.forEach((v, i) => (off = Math.max(off, Math.abs(v - played.position[i]!))));
      expect(off).toBeLessThan(0.5);
    }
  });
  it('moves only the index finger when the trigger is pulled', () => {
    expect(gripPose(1).fingers.slice(1)).toEqual(gripPose(0).fingers.slice(1));
    expect(gripPose(1).fingers[0].flex[1]).toBeGreaterThan(gripPose(0).fingers[0].flex[1]);
  });
});

/** Height of the upper face of a mesh at (x, y), or -Infinity beside it. */
function topOf(m: { pos: number[]; idx: number[] }, x: number, y: number): number {
  let top = -Infinity;
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.pos.slice(m.idx[t + k]! * 3, m.idx[t + k]! * 3 + 3)) as [V3, V3, V3];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) continue;
    const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
    const v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
    if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]));
  }
  return top;
}

describe('cloth under the hand', () => {
  const hand = handCapsules(poseSkeleton(WIPE_POSE));
  const cloth = clothMesh(hand);
  it('never comes up through the hand by more than 2 mm', () => {
    for (let i = 0; i < cloth.pos.length; i += 3) {
      const { low } = handAbove(cloth.pos[i]!, cloth.pos[i + 1]!, hand);
      if (low !== null && low > glassHeight(cloth.pos[i]!, cloth.pos[i + 1]!) + 6) expect(cloth.pos[i + 2]!).toBeLessThan(low + 2);
    }
  });
  it('is touched by every fingertip and the palm within 2 mm', () => {
    const glove = new Glove(WIPE_POSE, WIPE_WRIST);
    const gap = Object.fromEntries(DIGITS.map((d) => [d, Infinity])) as Record<Digit, number>;
    owner.forEach((d, i) => {
      const [x, y, z] = [glove.position[i * 3]!, glove.position[i * 3 + 1]!, glove.position[i * 3 + 2]!];
      gap[d] = Math.min(gap[d], z - topOf(cloth, x, y));
    });
    for (const d of DIGITS) expect(Math.abs(gap[d]), d).toBeLessThan(2);
  });
  it('keeps the wrist and sleeve above the glass', () => {
    const glove = new Glove(WIPE_POSE, WIPE_WRIST, true);
    for (let i = 0; i < glove.position.length; i += 3) {
      const [x, y, z] = [glove.position[i]!, glove.position[i + 1]!, glove.position[i + 2]!];
      expect(z).toBeGreaterThan(glassHeight(x, y));
    }
  });
  it('shows no inner layer through the top layer', () => {
    const top = { pos: cloth.pos, idx: cloth.idx.slice(0, cloth.topTriangles * 3) };
    let checked = 0;
    for (let t = cloth.topTriangles * 3; t < cloth.idx.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => cloth.pos.slice(cloth.idx[t + k]! * 3, cloth.idx[t + k]! * 3 + 3)) as [V3, V3, V3];
      const m = [0, 1, 2].map((k) => (a[k]! + b[k]! + c[k]!) / 3) as V3;
      const above = topOf(top, m[0], m[1]);
      if (above === -Infinity) continue;
      checked++;
      expect(m[2]).toBeLessThan(above + 0.6);
    }
    expect(checked).toBeGreaterThan(100);
  });
  it('shows 20 to 50 mm beyond the longest finger', () => {
    const ys = cloth.pos.filter((_, i) => i % 3 === 1);
    const beyond = Math.max(...ys) - Math.max(...poseSkeleton(WIPE_POSE).fingers.map((f) => f.tip[1]));
    expect(beyond).toBeGreaterThan(20);
    expect(beyond).toBeLessThan(50);
  });
});

it('stays within 14000 triangles for both hands with props and sleeves', () => {
  const count = [
    new Glove(gripPose(0), GRIP_WRIST).index,
    new Glove(WIPE_POSE, WIPE_WRIST, true).index,
    bottleSolid().idx,
    bottleShell().idx,
    triggerMesh().idx,
    clothMesh(handCapsules(poseSkeleton(WIPE_POSE))).idx,
  ].reduce((n, i) => n + i.length / 3, 0);
  expect(count).toBeLessThanOrEqual(14_000);
});
