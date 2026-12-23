import { Euler, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bottleShell, bottleSolid } from '../scene/hand-bottle.ts';
import { FIST, clothMesh, hangFor } from '../scene/hand-cloth.ts';
import { Glove } from '../scene/hand-glove.ts';
import { into } from '../scene/hand-mesh.ts';
import type { V3 } from '../scene/hand-mesh.ts';
import { BOTTLE_IN_HAND, GRIP_HEIGHT, GRIP_TURN, GRIP_WRIST, HOLD_POSE, HOLD_TURN, HOLD_WRIST, gripPose } from '../scene/hand-poses.ts';
import { handCapsules, poseSkeleton } from '../scene/hand-skeleton.ts';
import { glassCenter, glassOutline } from '../scene/windscreen.ts';
import { fovFor, hoodPoseFor } from './controller.ts';
import { project } from './framing.ts';
import { HAND_DEPTH, HAND_WIDTH, MAX_REACH, handLayout, restingPlace } from './hand-layout.ts';
import type { HandPlacement } from './hand-layout.ts';
import { MAX_LAG } from './hand-motion.ts';

const VIEWS = [['portrait', 390, 844], ['landscape', 844, 390], ['wide landscape', 852, 340], ['desktop', 1280, 800]] as const;

/** All triangles of a hand with its prop, in mm around its placement point. */
const models = (() => {
  const points = (pos: ArrayLike<number>, idx: ArrayLike<number>, f: (p: V3) => V3): Vector3[] =>
    Array.from(idx, (i) => new Vector3(...f([pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!])));
  const lift = (p: V3): V3 => [p[0], p[1] - GRIP_HEIGHT, p[2]];
  const grip = new Glove(gripPose(0), GRIP_WRIST);
  const wipe = new Glove(HOLD_POSE, HOLD_WRIST, true);
  const solid = bottleSolid();
  const shell = bottleShell();
  const axis = (x: number, y: number, z: number) => new Vector3(x, y, z).applyEuler(new Euler(...HOLD_TURN, 'ZXY')).toArray() as V3;
  const cloth = clothMesh(handCapsules(poseSkeleton(HOLD_POSE)), hangFor(axis(-1, 0, 0), axis(0, 1, 0), axis(0, 0, 1)));
  /** The fist sits in the placement point. */
  const held = (p: V3): V3 => [p[0] + FIST[0], p[1] - FIST[1], p[2] - FIST[2]];
  const sleeve = (g: Glove, f: (p: V3) => V3): Vector3[] =>
    points(g.position, Array.from({ length: g.position.length / 3 - g.movingVertices }, (_, i) => g.movingVertices + i), f);
  return {
    leftSleeve: sleeve(grip, (p) => lift(into(BOTTLE_IN_HAND, p))),
    rightSleeve: sleeve(wipe, held),
    left: [
      ...points(grip.position, grip.index, (p) => lift(into(BOTTLE_IN_HAND, p))),
      ...points(solid.pos, solid.idx, lift),
      ...points(shell.pos, shell.idx, lift),
    ],
    right: [
      ...points(wipe.position, wipe.index, held),
      ...points(cloth.pos, cloth.idx, (p) => held([-p[0], p[1], p[2]])),
    ],
  };
})();

const W = 200;

/** Mark the screen cells covered by a placed model; returns its box in 0..1 of the screen. */
function draw(mask: Uint8Array, H: number, tris: Vector3[], place: HandPlacement, turn: V3, aspect: number, fov: number) {
  const m = new Matrix4().makeRotationFromEuler(new Euler(...turn, 'ZXY'));
  m.scale(new Vector3().setScalar(place.scale * 0.001)).setPosition(place.x, place.y, place.z);
  const k = 1 / Math.tan((fov * Math.PI) / 360);
  const v = tris.map((p) => {
    const q = p.clone().applyMatrix4(m);
    const w = Math.max(0.05, -q.z);
    return [((((q.x * k) / aspect / w) + 1) / 2) * W, ((1 - (q.y * k) / w) / 2) * H] as const;
  });
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity };
  for (let t = 0; t < v.length; t += 3) {
    const [a, b, c] = [v[t]!, v[t + 1]!, v[t + 2]!];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(H - 1, Math.max(a[1], b[1], c[1])); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(W - 1, Math.max(a[0], b[0], c[0])); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const e = (p: readonly [number, number], q: readonly [number, number]) => ((q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0])) / area;
        if (e(a, b) < 0 || e(b, c) < 0 || e(c, a) < 0) continue;
        mask[y * W + x] = 1;
        box.x0 = Math.min(box.x0, x / W);
        box.x1 = Math.max(box.x1, (x + 1) / W);
        box.y0 = Math.min(box.y0, y / H);
      }
    }
  }
  return box;
}

function inside(poly: { x: number; y: number }[], x: number, y: number): boolean {
  let odd = false;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) odd = !odd;
  });
  return odd;
}

describe('handLayout', () => {
  for (const [name, w, h] of VIEWS) {
    const aspect = w / h;
    const fov = fovFor(aspect);
    const l = handLayout(aspect, fov);

    it(`puts the hands in the lower corners and inside the screen (${name})`, () => {
      const halfW = HAND_DEPTH * Math.tan((fov * Math.PI) / 360) * aspect;
      expect(l.left.x).toBeLessThan(0);
      expect(l.right.x).toBeGreaterThan(0);
      expect(l.left.y).toBeLessThan(0);
      expect(l.right.y).toBeLessThan(0);
      expect(l.left.z).toBe(-HAND_DEPTH);
      for (const p of [l.left, l.right]) expect(Math.abs(p.x) + (HAND_WIDTH * p.scale) / 4).toBeLessThanOrEqual(halfW);
    });

    it(`shows cuff and sleeve on both arms (${name})`, () => {
      const halfH = Math.tan((fov * Math.PI) / 360);
      for (const [points, place, turn] of [[models.leftSleeve, l.left, GRIP_TURN], [models.rightSleeve, l.right, HOLD_TURN]] as const) {
        const m = new Matrix4().makeRotationFromEuler(new Euler(...turn, 'ZXY'));
        m.scale(new Vector3().setScalar(place.scale * 0.001)).setPosition(place.x, place.y, place.z);
        const seen = points.filter((p) => {
          const q = p.clone().applyMatrix4(m);
          return Math.abs(q.x) < -q.z * halfH * aspect && Math.abs(q.y) < -q.z * halfH;
        });
        expect(seen.length / points.length).toBeGreaterThan(0.35);
      }
    });

    for (const [held, chosen, limit] of [['no tool shown', 0, 0.05], ['cloth active', 1, 0.2], ['bottle active', -1, 0.2]] as const)
    it(`keeps the drawn hands low, apart and off the windscreen (${name}, ${held})`, () => {
      const H = Math.round(W / aspect);
      const [pl, pr] = [{ ...l.left }, { ...l.right }];
      restingPlace(l.left, -chosen, pl);
      restingPlace(l.right, chosen, pr);
      const mask = new Uint8Array(W * H);
      const left = draw(mask, H, models.left, pl, GRIP_TURN, aspect, fov);
      const right = draw(mask, H, models.right, pr, HOLD_TURN, aspect, fov);
      // The same hands at their largest lag towards the glass must not hide it either.
      const lag = MAX_LAG * l.left.scale;
      draw(mask, H, models.left, { ...pl, x: pl.x + lag, y: pl.y + lag }, GRIP_TURN, aspect, fov);
      draw(mask, H, models.right, { ...pr, x: pr.x - lag, y: pr.y + lag }, HOLD_TURN, aspect, fov);
      // Both can be seen well, the active one higher.
      expect(Math.max(left.y0, right.y0)).toBeLessThan(0.85);
      if (chosen) expect((left.y0 - right.y0) * chosen).toBeGreaterThan(0.03);
      expect(left.x1).toBeLessThan(0.45);
      expect(right.x0).toBeGreaterThan(0.55);
      expect(Math.min(left.y0, right.y0)).toBeGreaterThan(0.5);

      const pose = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, aspect);
      const glass = glassOutline().map((p) => project({ ...pose, fovY: fov, aspect }, p)!);
      const span = (v: number[]) => ({ mid: (Math.min(...v) + Math.max(...v)) / 2, half: (Math.max(...v) - Math.min(...v)) / 2 });
      const sx = span(glass.map((p) => p.x));
      const sy = span(glass.map((p) => p.y));
      let total = 0;
      let hidden = 0;
      let middle = 0;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const nx = ((x + 0.5) / W) * 2 - 1;
          const ny = 1 - ((y + 0.5) / H) * 2;
          if (!inside(glass, nx, ny)) continue;
          total++;
          if (!mask[y * W + x]) continue;
          hidden++;
          // The middle: up to half the way from the centre to the edges of the glass.
          if (Math.abs(nx - sx.mid) < sx.half / 2 && Math.abs(ny - sy.mid) < sy.half / 2) middle++;
        }
      }
      expect(total).toBeGreaterThan(1000);
      expect(hidden / total).toBeLessThan(limit);
      expect(middle).toBe(0);
    });
  }

  it('keeps the hands a body width apart however wide the screen is', () => {
    for (const aspect of [1.6, 844 / 390, 852 / 340, 3.5]) {
      const l = handLayout(aspect, 60);
      expect(l.right.x - l.left.x).toBeCloseTo(2 * MAX_REACH);
    }
  });

  it('shrinks the hands on narrow screens', () => {
    expect(handLayout(390 / 844, 60).left.scale).toBeLessThan(handLayout(844 / 390, 60).left.scale);
  });
});
