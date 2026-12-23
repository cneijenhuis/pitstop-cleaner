import { describe, expect, it } from 'vitest';
import { bottleDistance, bottleShell, bottleSolid, headDistance, triggerDistance, triggerMesh } from './hand-bottle.ts';
import { clothMesh, glassHeight, handAbove } from './hand-cloth.ts';
import { Glove } from './hand-glove.ts';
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
  it('moves only the index finger when the trigger is pulled', () => {
    expect(gripPose(1).fingers.slice(1)).toEqual(gripPose(0).fingers.slice(1));
    expect(gripPose(1).fingers[0].flex[1]).toBeGreaterThan(gripPose(0).fingers[0].flex[1]);
  });
});

describe('cloth under the hand', () => {
  const hand = handCapsules(poseSkeleton(WIPE_POSE));
  const cloth = clothMesh(hand);
  it('never comes up through the hand by more than 2 mm', () => {
    for (let i = 0; i < cloth.pos.length; i += 3) {
      const { low } = handAbove(cloth.pos[i]!, cloth.pos[i + 1]!, hand);
      if (low !== null && low > glassHeight(cloth.pos[i]!, cloth.pos[i + 1]!) + 6) expect(cloth.pos[i + 2]!).toBeLessThan(low + 2);
    }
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
