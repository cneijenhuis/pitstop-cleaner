import { carShape } from '../cars/current.ts';
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { fovFor, hoodPoseFor } from '../camera/controller.ts';
import { handLayout } from '../camera/hand-layout.ts';
import { project } from '../camera/framing.ts';
import { Lean } from '../camera/lean.ts';
import { CameraRig } from '../camera/rig.ts';
import { screenToGlass } from '../tools/glass-hit.ts';
import { underCloth } from '../tools/wipe.ts';
import { newSurface, surfaceAt } from './glass-surface.ts';
import { NOZZLE_TIP, bottleShell, bottleSolid } from './hand-bottle.ts';
import { clothMesh, flatHalf } from './hand-cloth.ts';
import { Glove } from './hand-glove.ts';
import { into } from './hand-mesh.ts';
import type { V3 } from './hand-mesh.ts';
import { BOTTLE_IN_HAND, GRIP_HEIGHT, GRIP_WRIST, HOLD_POSE, WIPE_CENTRE, WIPE_POSE, WIPE_WRIST, gripPose } from './hand-poses.ts';
import { clothScale, newHandPose, sprayingHand, wipingHand } from './hand-reach.ts';
import type { HandPose } from './hand-reach.ts';
import { ClothSheet } from './hand-sheet.ts';
import { handCapsules, poseSkeleton } from './hand-skeleton.ts';
import { glassCenter, glassOutline } from './windscreen.ts';

const SIZES = [[390, 844], [844, 390], [1280, 800]] as const;
const glass = { outline: glassOutline(), center: glassCenter() };

/** The hood's view, as the pure code and as the drawing camera have it; with `at`, once the player leans to work there. */
function hood(width: number, height: number, at?: { x: number; y: number }, action: 'wipe' | 'spray' = 'wipe') {
  const aspect = width / height;
  const fovY = fovFor(aspect);
  let pose = hoodPoseFor(glass, aspect);
  if (at) {
    const lean = new Lean();
    lean.reset(pose);
    for (let i = 0; i < 40; i++) {
      lean.work({ action, aim: at, finger: null, under: null }, 1);
      lean.step(0.05, pose, aspect >= 1, false);
    }
    pose = lean.pose;
  }
  const { camera } = new CameraRig(glass);
  camera.position.set(pose.position.x, pose.position.y, pose.position.z);
  camera.rotation.set(pose.pitch, Math.PI - pose.yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  const tan = Math.tan((fovY * Math.PI) / 360);
  return {
    aspect, fovY, pose, tan, view: camera.matrixWorldInverse, screen: { pose, fovY, width, height },
    /** Camera space to canvas pixels. */
    pixel: (p: Vector3) => ({ x: ((p.x / (-p.z * tan * aspect) + 1) / 2) * width, y: ((1 - p.y / (-p.z * tan)) / 2) * height }),
  };
}

/** Aims all over the glass, up to its edges. */
function aims(h: ReturnType<typeof hood>) {
  const out: { x: number; y: number }[] = [];
  const { width, height } = h.screen;
  for (let j = 0; j <= 16; j++) {
    for (let i = 0; i <= 16; i++) {
      const p = screenToGlass(h.screen, { x: (i / 16) * width, y: (j / 16) * height });
      if (p) out.push(p);
    }
  }
  return out;
}

const matrix = (p: HandPose) => new Matrix4().compose(p.position, p.turn, new Vector3().setScalar(p.scale));
const wipe = new Glove(WIPE_POSE, WIPE_WRIST, true);
const grip = new Glove(gripPose(0), GRIP_WRIST);
const hand = handCapsules(poseSkeleton(WIPE_POSE));
const folded = clothMesh(handCapsules(poseSkeleton(HOLD_POSE)), { down: [0, -1, 0], eye: [0, 0, 1] });
const points = (a: ArrayLike<number>, from: number, f: (p: V3) => V3, m: Matrix4): Vector3[] =>
  Array.from({ length: a.length / 3 - from }, (_, k) => {
    const i = (from + k) * 3;
    return new Vector3(...f([a[i]!, a[i + 1]!, a[i + 2]!])).multiplyScalar(0.001).applyMatrix4(m);
  });

/*
 * The GT3's glass is a quarter wider than the LMP2's and higher up: the player steps back to 1.8 m from it to have it
 * all in view (1 m for the LMP2), and reaches that much further.
 */
const tall = (): boolean => carShape().id === 'gt3';

describe('glass surface', () => {
  it('finds the way back from millimetres on the glass to the point the finger touched', () => {
    for (const [w, height] of SIZES) {
      const h = hood(w, height);
      const s = newSurface();
      const list = aims(h);
      // On an upright phone the glass seen from further back covers less of the grid of aims.
      expect(list.length).toBeGreaterThan(tall() ? 35 : 40);
      for (const p of list) {
        surfaceAt(p.x, p.y, 0, s);
        const q = project({ ...h.pose, fovY: h.fovY, aspect: h.aspect }, { x: s.px, y: s.py, z: s.pz })!;
        const back = screenToGlass(h.screen, { x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * height });
        // At the very edge the way back may miss the glass by a hair.
        if (back) expect(Math.hypot(back.x - p.x, back.y - p.y)).toBeLessThan(0.5);
      }
    }
  });
});

describe('wiping hand', () => {
  it('has a cloth with the outline that the wipe cleans', () => {
    for (let along = -99; along <= 99; along += 3) {
      const half = flatHalf(along);
      // The stroke runs across the long side.
      expect(underCloth({ x: 0, y: 0 }, { x: 1, y: 0 }, half - 0.01, along)).toBe(true);
      expect(underCloth({ x: 0, y: 0 }, { x: 1, y: 0 }, half + 0.01, along)).toBe(false);
    }
    const flat = folded.flat;
    const reach = (c: number) => Math.max(...flat.filter((_, i) => i % 3 === c).map(Math.abs));
    expect(reach(0)).toBeCloseTo(70);
    expect(reach(1)).toBeCloseTo(100);
  });

  it('lays the drawn cloth on the millimetres that are wiped, also at the curved sides', () => {
    const sheet = new ClothSheet(folded, hand);
    let worst = 0;
    const s = newSurface();
    for (const [w, height] of SIZES) {
      const h = hood(w, height);
      for (const aim of aims(h)) {
        const turn = 0.7;
        const scale = clothScale(h.aspect);
        sheet.lay(h.view, new Matrix4(), new Matrix4(), { x: aim.x, y: aim.y, turn, handTurn: 0.3, way: 1, spread: 1, scale });
        let seen = 0;
        for (let i = 0; i < sheet.position.length; i += 3 * 37) {
          const at = screenToGlass(h.screen, h.pixel(new Vector3(sheet.position[i], sheet.position[i + 1], sheet.position[i + 2])));
          if (!at) continue;
          seen++;
          // Where this vertex belongs: mirrored for the right hand, turned with the cloth.
          const [a, b] = [-folded.flat[i]! * scale, folded.flat[i + 1]! * scale];
          surfaceAt(aim.x + a * Math.cos(turn) - b * Math.sin(turn), aim.y + a * Math.sin(turn) + b * Math.cos(turn), 0, s);
          const edge = new Vector3(s.px, s.py, s.pz).applyMatrix4(h.view);
          const [p, q] = [h.pixel(edge), h.pixel(new Vector3(sheet.position[i], sheet.position[i + 1], sheet.position[i + 2]))];
          // On screen, in millimetres at the distance of the glass.
          worst = Math.max(worst, (Math.hypot(p.x - q.x, p.y - q.y) / (height / 2 / h.tan / -edge.z)) * 1000);
        }
        expect(seen).toBeGreaterThan(3);
      }
    }
    // The cloth is a few millimetres thick, which shows at the sides where the glass turns away.
    expect(worst).toBeLessThan(tall() ? 9 : 8);
  });

  it('starts from the bunched cloth in the fist, with its ends swung aside, and moves without jumps', () => {
    const h = hood(390, 844);
    const sheet = new ClothSheet(folded, hand);
    const held = new Matrix4().makeScale(0.001, 0.001, 0.001).setPosition(0.1, -0.2, -0.5);
    sheet.swing(new Vector3(5, 0, 0));
    sheet.hang();
    const start = points(sheet.position, 0, (p) => p, new Matrix4().setPosition(0.1, -0.2, -0.5));
    let last: Float32Array | null = null;
    let largest = 0;
    for (let k = 0; k <= 1.0001; k += 0.05) {
      sheet.lay(h.view, held, held, { x: 400, y: 250, turn: 0.4, handTurn: 0.4, way: k, spread: k, scale: clothScale(h.aspect) });
      if (k === 0) for (let i = 0; i < start.length; i++) expect(start[i]!.x).toBeCloseTo(sheet.position[i * 3]!, 5);
      const before = last;
      if (before) sheet.position.forEach((v, i) => (largest = Math.max(largest, Math.abs(v - before[i]!))));
      last = sheet.position.slice();
    }
    // From the fist to the glass is twice as far.
    expect(largest).toBeLessThan(tall() ? 0.1 : 0.05);
  });

  it('puts the palm on the aimed point, the arm above the glass and out of the picture at the lower edge', () => {
    for (const [w, height] of SIZES) {
      const upright = hood(w, height);
      const out = newHandPose();
      for (const aim of aims(upright)) for (const h of [upright, hood(w, height, aim)]) {
        for (const cloth of [0, 0.8, 1.57]) {
          const turn = wipingHand(h.view, aim.x, aim.y, cloth, h, out);
          expect(turn).toBeGreaterThan(-0.4);
          expect(turn).toBeLessThan(1.2);
          wipe.bendArm(out);
          const m = matrix(out);
          const place = (p: V3): V3 => [p[0], p[1] - WIPE_CENTRE, p[2]];
          const palm = h.pixel(out.position);
          const s = newSurface();
          surfaceAt(aim.x, aim.y, 0, s);
          const wanted = h.pixel(new Vector3(s.px, s.py, s.pz).applyMatrix4(h.view));
          // The knuckles stand 4 cm above the glass; the hand is 10 cm wide.
          const mm = Math.hypot(palm.x - wanted.x, palm.y - wanted.y) / (height / 2 / h.tan / -out.position.z / 1000);
          expect(mm).toBeLessThan(50);

          const sleeve = points(wipe.position, wipe.movingVertices, place, m);
          for (let i = 0; i < sleeve.length; i += 5) {
            const p = sleeve[i]!;
            if (p.z > -0.05) continue;
            const at = screenToGlass(h.screen, h.pixel(p));
            if (!at) continue;
            surfaceAt(at.x, at.y, 0, s);
            expect(p.z).toBeGreaterThan(new Vector3(s.px, s.py, s.pz).applyMatrix4(h.view).z - 0.004);
          }
          // The open end of the sleeve is never seen.
          const end = sleeve.slice(-19);
          for (const p of end) if (p.z < -0.05) expect(Math.abs(p.y) < -p.z * h.tan && Math.abs(p.x) < -p.z * h.tan * h.aspect).toBe(false);
        }
      }
    }
  });
});

describe('spraying hand', () => {
  it('points the nozzle at the aim from 15 to 45 cm, keeps the aim free and hides the end of the sleeve', () => {
    const solid = bottleSolid().pos;
    const shell = bottleShell().pos;
    const lift = (p: V3): V3 => [p[0], p[1] - GRIP_HEIGHT, p[2]];
    for (const [w, height] of SIZES) {
      const upright = hood(w, height);
      const out = newHandPose();
      const scale = handLayout(upright.aspect, upright.fovY).left.scale;
      for (const aim of aims(upright)) for (const h of [upright, hood(w, height, aim, 'spray')]) {
        sprayingHand(h.view, aim.x, aim.y, aim.x, aim.y, h, scale, out);
        grip.bendArm(out);
        const m = matrix(out);
        const s = newSurface();
        surfaceAt(aim.x, aim.y, 0, s);
        const target = new Vector3(s.px, s.py, s.pz).applyMatrix4(h.view);
        const nozzle = new Vector3(NOZZLE_TIP[0], NOZZLE_TIP[1] - GRIP_HEIGHT, 0).multiplyScalar(0.001).applyMatrix4(m);
        const axis = new Vector3(1, 0, 0).transformDirection(m);
        const way = target.clone().sub(nozzle);
        expect(way.length()).toBeGreaterThan(0.15);
        // A squirt from 80 cm, from where the player stands.
        expect(way.length()).toBeLessThan(tall() ? 0.8 : 0.45);
        expect(axis.dot(way.normalize())).toBeGreaterThan(0.9999);

        const wanted = h.pixel(target);
        const all = [
          ...points(solid, 0, lift, m),
          ...points(shell, 0, lift, m),
          ...points(grip.position, 0, (p) => lift(into(BOTTLE_IN_HAND, p)), m),
        ];
        const perMetre = height / 2 / h.tan / -target.z;
        const free = Math.min(...all.filter((p) => p.z < -0.05).map((p) => Math.hypot(h.pixel(p).x - wanted.x, h.pixel(p).y - wanted.y)));
        expect(free / perMetre).toBeGreaterThan(0.05);
        const fist = h.pixel(out.position);
        // At the sides of the wide glass, the wrist may be just outside a wide picture.
        expect(fist.x).toBeGreaterThan(tall() ? -0.05 * w : 0);
        expect(fist.y).toBeLessThan(height);
        for (const p of all.slice(-19)) if (p.z < -0.05) expect(Math.abs(p.y) < -p.z * h.tan && Math.abs(p.x) < -p.z * h.tan * h.aspect).toBe(false);
      }
    }
  });
});

// A straight arm to a far corner looks like a pole across half the picture.
describe('the arm on an upright phone', () => {
  const h = hood(390, 844);
  const out = newHandPose();
  /** The rings of the sleeve from the cuff to the end, on the picture: middle and largest width. */
  const rings = (glove: Glove, place: (p: V3) => V3) => {
    const sleeve = points(glove.position, glove.position.length / 3 - 16 * 19, place, matrix(out));
    return Array.from({ length: 16 }, (_, r) => {
      const ring = sleeve.slice(r * 19, r * 19 + 19).map(h.pixel);
      const [x, y] = [ring.reduce((n, p) => n + p.x, 0) / 19, ring.reduce((n, p) => n + p.y, 0) / 19];
      return { x, y, wide: Math.max(...ring.map((a) => Math.max(...ring.map((b) => Math.hypot(a.x - b.x, a.y - b.y))))) };
    });
  };
  /** An elbow in the picture and over the hood, an arm that grows towards the eye and leaves at its own side. */
  const natural = (arm: ReturnType<typeof rings>, side: -1 | 1) => {
    const elbow = arm[11]!;
    expect(elbow.y).toBeGreaterThan(arm[0]!.y + 50);
    // Below a hand that works low the elbow of the larger arms is just out of it.
    if (tall() || arm[0]!.y < 560) expect(elbow.y).toBeLessThan(844);
    expect(elbow.wide).toBeGreaterThan(arm[3]!.wide * (tall() ? 1.3 : 1.2));
    expect(arm[14]!.wide).toBeGreaterThan(elbow.wide * (tall() ? 1 : 0.98));
    const last = arm.at(-1)!;
    // The shoulder of the wiping arm comes along to the other side: there it ends below the picture, still on its own half.
    expect((last.x - 195) * side).toBeGreaterThan(side > 0 ? 140 : 195);
    if ((last.x - 195) * side < 195) expect(last.y).toBeGreaterThan(844);
    // Where it crosses the lower edge or the side: never in the middle.
    const below = arm.findIndex((ring) => ring.y > 844);
    const [a, b] = below > 0 ? [arm[below - 1]!, arm[below]!] : [arm[14]!, last];
    const t = below > 0 ? (844 - a.y) / (b.y - a.y) : 1;
    // The larger hand at the very edge of the other side is nearly below its own elbow: there the arm comes up from the middle.
    if (tall() || (arm[0]!.x - 195) * side > -135) expect((a.x + (b.x - a.x) * t - 195) * side).toBeGreaterThan(side < 0 ? (tall() ? 40 : 10) : 5);
  };

  it('bends the wiping arm over the hood and brings it in from the lower right', () => {
    for (const aim of aims(h)) {
      wipingHand(h.view, aim.x, aim.y, 0.4, h, out);
      wipe.bendArm(out);
      natural(rings(wipe, (p) => [p[0], p[1] - WIPE_CENTRE, p[2]]), 1);
    }
  });

  it('bends the spraying arm too, from the lower left', () => {
    for (const aim of aims(h)) {
      sprayingHand(h.view, aim.x, aim.y, aim.x, aim.y, h, handLayout(h.aspect, h.fovY).left.scale, out);
      grip.bendArm(out);
      natural(rings(grip, (p) => { const q = into(BOTTLE_IN_HAND, p); return [q[0], q[1] - GRIP_HEIGHT, q[2]]; }), -1);
    }
  });

  it('draws the cloth larger than what is wiped by no more than a player can tell', () => {
    const perMetre = 844 / 2 / h.tan / 1.7;
    expect((clothScale(h.aspect) - 1) * 0.07 * perMetre).toBeLessThan(5);
    expect((clothScale(h.aspect) - 1) * 0.1 * perMetre).toBeLessThan(7);
    for (const [w, height] of SIZES.slice(1)) expect(clothScale(w / height)).toBe(1);
  });
});
