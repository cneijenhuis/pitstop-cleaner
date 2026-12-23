import { describe, expect, it } from 'vitest';
import { bottleDistance, bottleShell, bottleSolid, headDistance, triggerDistance, triggerMesh, triggerTurn } from './hand-bottle.ts';
import { CLOTH, FIST, clothMesh, inHollow } from './hand-cloth.ts';
import { Glove, GloveTrack } from './hand-glove.ts';
import { cross, dot, into, norm, sub, toSegment } from './hand-mesh.ts';
import type { V3 } from './hand-mesh.ts';
import { BOTTLE_IN_HAND, GRIP_WRIST, HOLD_POSE, HOLD_WRIST, WIPE_POSE, WIPE_WRIST, gripPose, openPose } from './hand-poses.ts';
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
      for (const d of ['ring', 'little', 'thumb'] as const) expect(g[d].trigger, d).toBeGreaterThan(-2);
      // The end of the blade sinks a little into the padding of the glove's middle finger as it passes.
      expect(g.middle.trigger).toBeGreaterThan(-3.5);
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

const down = { down: [0.3, -0.8, -0.5] as V3, eye: [0, 0.3, 1] as V3 };

describe('cloth in the fist', () => {
  const hand = handCapsules(poseSkeleton(HOLD_POSE));
  const cloth = clothMesh(hand, down);
  const vertices = Array.from({ length: cloth.pos.length / 3 }, (_, i) => cloth.pos.slice(i * 3, i * 3 + 3) as V3);

  it('is closed round by the palm, all fingers and the thumb', () => {
    const glove = new Glove(HOLD_POSE, HOLD_WRIST);
    const near = Object.fromEntries(DIGITS.map((d) => [d, Infinity])) as Record<Digit, number>;
    owner.forEach((d, i) => {
      const { along, radius } = inHollow([glove.position[i * 3]!, glove.position[i * 3 + 1]!, glove.position[i * 3 + 2]!]);
      if (along > -56 && along < 34) near[d] = Math.min(near[d], radius);
    });
    const core = vertices.map(inHollow).filter((q) => q.along > -45 && q.along < 25 && q.radius < 30);
    const size = Math.max(...core.map((q) => q.radius));
    expect(size).toBeGreaterThan(12);
    // Pressed by a few millimetres at most, and no hole between hand and cloth.
    for (const d of DIGITS) expect(Math.abs(near[d] - size), d).toBeLessThan(6);
  });

  it('comes nowhere up through the hand', () => {
    for (const p of vertices) {
      if (inHollow(p).radius < 20) continue;
      for (const c of hand) {
        const s = toSegment(p, c.a, c.b);
        expect(s.d - (c.ra + (c.rb - c.ra) * s.t)).toBeGreaterThan(-6);
      }
    }
  });

  it('hangs out on both sides, the tail lower than the fist', () => {
    const height = (p: V3) => -dot(sub(p, FIST), norm(down.down));
    expect(Math.max(...vertices.map((p) => inHollow(p).along))).toBeGreaterThan(50);
    expect(Math.min(...vertices.map(height))).toBeLessThan(-80);
  });

  it('is one closed skin in both shapes, so that no tilt shows a gap', () => {
    for (const pos of [cloth.pos, cloth.flat]) {
      const ids = new Map<string, number>();
      const id = Array.from({ length: pos.length / 3 }, (_, i) => {
        const key = [0, 1, 2].map((c) => Math.round(cloth.pos[i * 3 + c]! * 100)).join();
        if (!ids.has(key)) ids.set(key, i);
        return ids.get(key)!;
      });
      const edges = new Set<string>();
      let volume = 0;
      for (let t = 0; t < cloth.idx.length; t += 3) {
        const v = [0, 1, 2].map((k) => cloth.idx[t + k]!);
        v.forEach((a, k) => edges.add(`${id[a]}>${id[v[(k + 1) % 3]!]}`));
        const [a, b, c] = v.map((i) => pos.slice(i * 3, i * 3 + 3) as V3) as [V3, V3, V3];
        volume += dot(a, cross(b, c)) / 6;
      }
      for (const e of edges) expect(edges.has(e.split('>').reverse().join('>')), e).toBe(true);
      if (pos === cloth.flat) expect(volume).toBeGreaterThan(200 * 140 * 4);
    }
  });
});

describe('flat hand on the glass', () => {
  const glass = (y: number) => CLOTH.glass + CLOTH.slope * y;
  it('presses the cloth with every finger and the palm, and nothing goes through the glass', () => {
    const glove = new Glove(WIPE_POSE, WIPE_WRIST);
    const gap = Object.fromEntries(DIGITS.map((d) => [d, Infinity])) as Record<Digit, number>;
    owner.forEach((d, i) => (gap[d] = Math.min(gap[d], glove.position[i * 3 + 2]! - glass(glove.position[i * 3 + 1]!))));
    for (const d of DIGITS) {
      expect(gap[d], d).toBeGreaterThan(0);
      expect(gap[d], d).toBeLessThan(10);
    }
    for (let i = 0; i < glove.position.length; i += 3) expect(glove.position[i + 2]!).toBeGreaterThan(glass(glove.position[i + 1]!));
  });

  it('knows how far a hand that still opens has to stay off the glass', () => {
    const glove = new Glove(HOLD_POSE, HOLD_WRIST, true);
    const track = new GloveTrack(glove, openPose, 12, true);
    for (const t of [0, 0.3, 0.55, 0.8, 1]) {
      track.play(t);
      const lift = Math.max(0, track.low(1) - track.low(t));
      for (let i = 0; i < glove.movingVertices * 3; i += 3) {
        expect(glove.position[i + 2]! + lift).toBeGreaterThan(glass(glove.position[i + 1]!) - 3);
      }
    }
  });
});

it('stays within 18000 triangles for both hands with props and sleeves', () => {
  const count = [
    new Glove(gripPose(0), GRIP_WRIST).index,
    new Glove(HOLD_POSE, HOLD_WRIST, true).index,
    bottleSolid().idx,
    bottleShell().idx,
    triggerMesh().idx,
    clothMesh(handCapsules(poseSkeleton(HOLD_POSE)), down).idx,
  ].reduce((n, i) => n + i.length / 3, 0);
  expect(count).toBeLessThanOrEqual(18_000);
});
