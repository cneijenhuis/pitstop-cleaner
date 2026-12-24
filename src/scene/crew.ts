import { CylinderGeometry, MeshStandardMaterial } from 'three';
import type { BufferGeometry } from 'three';
import type { RoundPhase } from '../round/phase.ts';
import { patHeight, through } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import { boneMesh, setBone } from './bones.ts';
import type { BoneMesh } from './bones.ts';
import { BODY_BONES, BODY_ORIGINS, CHANNELS, HAND, HIP, LEAN, LOOK, STEP, TWIST, bodyGeometry, mirrorPose, onBone, poseBody } from './crew-body.ts';
import { FUEL_PAT, FUEL_WAIT, NEW_END, OLD_END, PAT_POINT, POSES, REACH, besideWheel, fuelKeys, mechanicKeys } from './crew-plan.ts';
import type { Grip, GunAt, Key, NozzleAt, WheelAt } from './crew-plan.ts';
import { box, colored, limb, merge } from './geo.ts';
import { CORNERS, facing } from './wheels.ts';
import { GARAGE } from '../sides.ts';
import type { WheelPlace, Wheels } from './wheels.ts';

/*
 * The crew as one mesh: four wheel mechanics, the fuel man, an engineer and a helper before the garage, with their air guns, the fuel nozzle and its hose. `show` draws any moment of a stop directly.
 */

const MECHANICS = 4;
const FUEL_MAN = 4;
/** Those who only watch: place, heading and pose. */
export const WATCHERS = [
  { x: GARAGE * 4.1, z: -1.1, yaw: GARAGE * -1.15, pose: POSES.watch },
  { x: GARAGE * 3.1, z: 4.5, yaw: GARAGE * -1.9, pose: POSES.wait },
];
const FIGURES = MECHANICS + 1 + WATCHERS.length;
const GUN = FIGURES * BODY_BONES;
const NOZZLE = GUN + MECHANICS;
const HOSE = NOZZLE + 1;
const HOSE_BONES = 14;
/** The chest of the first watcher, who holds a clipboard. */
const ENGINEER_CHEST = (FUEL_MAN + 1) * BODY_BONES + 1;

/**
 * The fuel man, his nozzle and the hose are worked out as if the garages were on the left of the car (-x), and
 * turned over (1) or not (-1) when they are drawn.
 */
const OVER = GARAGE as number;
/** The hose hangs from the arm of the fuel rig. */
const HOSE_FROM = [-2.0, 2.4, 0.3] as const;
export const HOSE_TOP: readonly [number, number, number] = [-OVER * HOSE_FROM[0], HOSE_FROM[1], HOSE_FROM[2]];

const DARK = 0x20262b;
const STEEL = 0x858e93;
const YELLOW = 0xf0b020;
const PAPER = 0xd8d8d0;

/** An air gun around the tip of its socket, pointing along +z, with a grip below. */
const gunGeometry = (): BufferGeometry[] => [
  colored(limb([0, 0, -0.1], [0, 0, 0], 0.03, 10), YELLOW),
  colored(limb([0, 0, -0.17], [0, 0, -0.1], 0.042, 10), STEEL),
  colored(limb([0, 0, -0.34], [0, 0, -0.17], 0.06, 10), DARK),
  colored(limb([0, 0, -0.37], [0, 0, -0.34], 0.045, 10), YELLOW),
  colored(box(0.036, 0.15, 0.052, 0, -0.105, -0.28), DARK),
  colored(box(0.05, 0.02, 0.09, 0, -0.18, -0.28), STEEL),
];

/** The nozzle around its tip, pointing along +z. */
const nozzleGeometry = (): BufferGeometry[] => [
  colored(limb([0, 0, -0.16], [0, 0, 0], 0.042, 12), STEEL),
  colored(limb([0, 0, -0.24], [0, 0, -0.16], 0.062, 12), YELLOW),
  colored(limb([0, 0, -0.62], [0, 0, -0.24], 0.034, 10), DARK),
  colored(limb([-0.09, 0, -0.33], [0.09, 0, -0.33], 0.014, 6), STEEL),
];

/** A straight tube whose rings each follow a bone of their own. */
function hoseGeometry(): BufferGeometry {
  const length = HOSE_BONES - 1;
  const g = onBone(colored(new CylinderGeometry(0.034, 0.034, length, 8, length, true).translate(0, length / 2, 0), DARK), 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) g.getAttribute('skinIndex').setX(i, HOSE + Math.round(p.getY(i)));
  return g;
}

function buildCrew(): BoneMesh {
  const parts: BufferGeometry[] = [];
  const origins: (readonly [number, number, number])[] = [];
  for (let i = 0; i < FIGURES; i++) {
    parts.push(...bodyGeometry(i * BODY_BONES));
    origins.push(...BODY_ORIGINS);
  }
  for (let i = 0; i < MECHANICS; i++) for (const g of gunGeometry()) parts.push(onBone(g, GUN + i));
  for (const g of nozzleGeometry()) parts.push(onBone(g, NOZZLE));
  parts.push(hoseGeometry(), onBone(colored(box(0.24, 0.02, 0.32, -0.01, 1.19, 0.4), PAPER), ENGINEER_CHEST));
  for (let i = 0; i <= MECHANICS; i++) origins.push([0, 0, 0]);
  for (let i = 0; i < HOSE_BONES; i++) origins.push([0, i, 0]);
  return boneMesh('crew', merge(parts), new MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.05 }), origins);
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const eased = (k: number) => k * k * (3 - 2 * k);
const smooth = (a: number, b: number, v: number) => eased(clamp((v - a) / (b - a), 0, 1));

/** A tool: its tip and where that points. */
interface Tool {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}
const tool = (): Tool => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
const wheelPlace = (): WheelPlace => ({ x: 0, y: 0, z: 0, yaw: 0, tilt: 0 });

/** What the crew has to know about the car. */
export interface CarNow {
  z: number;
  /** Centre height of the four wheels while they are mounted. */
  wheelY: Float64Array;
  /** The fuel port in the world. */
  port: { x: number; y: number; z: number };
}

const SIDES = [0, 1] as const;
/** Where the figures stand to put wheels down and to pick them up, per corner. */
const SPOTS = CORNERS.map((_, i) => ({ old: besideWheel(i, OLD_END), new: besideWheel(i, NEW_END) }));

export function createCrew(wheels: Wheels) {
  const { mesh, bones } = buildCrew();
  let plan: StopPlan;
  let keys: Key[][] = [];

  // Scratch, so that nothing is allocated per frame.
  const channels = new Float64Array(CHANNELS);
  const root = { x: 0, z: 0, yaw: 0 };
  const [oldWheel, newWheel, wheelA] = [wheelPlace(), wheelPlace(), wheelPlace()];
  const [gun, nozzle, toolA] = [tool(), tool(), tool()];
  const hand = { x: 0, y: 0, z: 0 };
  let corner = 0;
  let car: CarNow;

  /** Puts a point of the figure's own frame into `o`. */
  function local(o: { x: number; y: number; z: number }, x: number, y: number, z: number): void {
    const s = Math.sin(root.yaw);
    const c = Math.cos(root.yaw);
    o.x = root.x + x * c + z * s;
    o.y = y;
    o.z = root.z - x * s + z * c;
  }

  function gunAt(where: GunAt, o: Tool): void {
    const { axle, side } = CORNERS[corner]!;
    o.yaw = facing(side);
    o.pitch = 0;
    if (where === 'carry') {
      local(o, -0.06, 0.12 + channels[HIP + 1]!, 0.44 + 0.3 * channels[LEAN]!);
      o.yaw = root.yaw + 0.25;
      o.pitch = 0.5;
    } else if (where === 'ground') {
      // Standing on its grip beside the front foot.
      o.x = side * 1.46;
      o.y = 0.19;
      o.z = axle.z - side * 0.3;
      o.yaw += side * 0.1;
    } else {
      o.x = side * (axle.x + axle.w / 2 - 0.012 + (where === 'near' ? 0.09 : 0));
      o.y = car.wheelY[corner]!;
      o.z = axle.z;
    }
  }

  function nozzleAt(where: NozzleAt, o: Tool): void {
    if (where === 'carry') {
      // At his right side, where the hose passes his arm.
      local(o, -0.02, 0.88, 0.62);
      o.yaw = root.yaw + 0.58;
      o.pitch = 0.4;
      return;
    }
    const back = where === 'near' ? 0.16 : 0;
    o.yaw = Math.PI / 2 - 0.06;
    o.pitch = 0.3;
    o.x = -OVER * car.port.x - Math.sin(o.yaw) * Math.cos(o.pitch) * back;
    o.y = car.port.y + Math.sin(o.pitch) * back;
    o.z = car.port.z - Math.cos(o.yaw) * Math.cos(o.pitch) * back;
  }

  function wheelAt(where: WheelAt, which: 'old' | 'new', o: WheelPlace): void {
    const { axle, side } = CORNERS[corner]!;
    o.tilt = 0;
    if (where === 'car') {
      o.x = side * axle.x;
      o.y = car.wheelY[corner]!;
      o.z = axle.z;
      o.yaw = facing(side);
    } else if (where === 'held') {
      local(o, 0, axle.y + 0.08, REACH);
      o.yaw = root.yaw;
      o.tilt = 0.12;
    } else {
      const spot = SPOTS[corner]![which];
      o.x = spot.x + Math.sin(spot.yaw) * REACH;
      o.y = axle.w / 2 + 0.004;
      o.z = spot.z + Math.cos(spot.yaw) * REACH;
      o.yaw = spot.yaw;
      o.tilt = Math.PI / 2;
    }
  }

  function mixTool(o: Tool, a: Tool, k: number): void {
    o.x = a.x + (o.x - a.x) * k;
    o.y = a.y + (o.y - a.y) * k;
    o.z = a.z + (o.z - a.z) * k;
    o.yaw = a.yaw + (o.yaw - a.yaw) * k;
    o.pitch = a.pitch + (o.pitch - a.pitch) * k;
  }
  function mixWheel(o: WheelPlace, a: WheelPlace, k: number): void {
    o.x = a.x + (o.x - a.x) * k;
    o.y = a.y + (o.y - a.y) * k;
    o.z = a.z + (o.z - a.z) * k;
    o.yaw = a.yaw + (o.yaw - a.yaw) * k;
    o.tilt = a.tilt + (o.tilt - a.tilt) * k;
  }

  /** Where a hand (0 left, 1 right) has to be to hold something, in the figure's own frame. */
  function grip(what: Grip, side: 0 | 1): void {
    if (what === 'pose') {
      const h = HAND + side * 3;
      hand.x = channels[h]!;
      hand.y = channels[h + 1]!;
      hand.z = channels[h + 2]!;
      return;
    }
    let x = 0;
    let y = 0;
    let z = 0;
    if (what === 'old' || what === 'new') {
      const w = what === 'old' ? oldWheel : newWheel;
      // At ten and two while it stands, at nine and three while it lies.
      const up = Math.cos(w.tilt);
      const out = (side ? -1 : 1) * (CORNERS[corner]!.axle.r + 0.02) * (1 - 0.13 * up);
      const face = 0.05 * up;
      const s = Math.sin(w.yaw);
      const c = Math.cos(w.yaw);
      x = w.x + c * out - s * face;
      y = w.y + 0.17 * up + 0.04;
      z = w.z - s * out - c * face;
    } else {
      const isGun = what === 'gun';
      const o = isGun ? gun : nozzle;
      const back = isGun ? (side ? 0.28 : 0.15) : side ? 0.52 : 0.4;
      const down = isGun ? (side ? 0.09 : 0.05) : 0.01;
      const aside = isGun ? (side ? -0.02 : 0.06) : side ? -0.03 : 0.05;
      const s = Math.sin(o.yaw);
      const c = Math.cos(o.yaw);
      const sp = Math.sin(o.pitch);
      const cp = Math.cos(o.pitch);
      x = o.x - s * cp * back - s * sp * down + c * aside;
      y = o.y + sp * back - cp * down;
      z = o.z - c * cp * back - c * sp * down - s * aside;
    }
    const s = Math.sin(root.yaw);
    const c = Math.cos(root.yaw);
    hand.x = (x - root.x) * c - (z - root.z) * s;
    hand.y = y;
    hand.z = (x - root.x) * s + (z - root.z) * c;
  }

  function placeTool(bone: number, o: Tool, roll: number): void {
    const turn = bone === NOZZLE ? -OVER : 1;
    const s = turn * Math.sin(o.yaw);
    const c = Math.cos(o.yaw);
    const sp = Math.sin(o.pitch);
    const cp = Math.cos(o.pitch);
    const sr = Math.sin(roll);
    const cr = Math.cos(roll);
    setBone(bones[bone]!, turn * o.x, o.y, o.z, c * cr + s * sp * sr, cp * sr, -s * cr + c * sp * sr, s * sp * cr - c * sr, cp * cr, c * sp * cr + s * sr, s * cp, -sp, c * cp);
  }

  /** Steps: each foot stays where it is for half of the time, and swings ahead in the other half. */
  function walk(dx: number, dz: number, turn: number, u: number): void {
    const way = Math.hypot(dx, dz);
    const effort = way + Math.abs(turn) * 0.22;
    if (effort < 0.05) return;
    const cycles = Math.max(1, Math.round(effort / 0.95));
    const stride = way / cycles;
    const swell = Math.min(1, 6 * u * (1 - u));
    // Soft knees: a leg that is stretched fully would snap.
    channels[HIP + 1] = channels[HIP + 1]! - 0.05 * swell;
    const s = Math.sin(root.yaw);
    const c = Math.cos(root.yaw);
    const lx = way > 0 ? (dx * c - dz * s) / way : 0;
    const lz = way > 0 ? (dx * s + dz * c) / way : 0;
    for (const foot of SIDES) {
      const p = (eased(u) * cycles + (foot ? 0.5 : 0) + 0.25) % 1;
      const swing = p < 0.5 ? 0 : (p - 0.5) * 2;
      const along = stride * 0.5 * swell * (p < 0.5 ? 0.5 - 2 * p : swing - 0.5);
      const lifted = swell * Math.sin(Math.PI * swing);
      const f = STEP + foot * 4;
      channels[f] = channels[f]! + lx * along;
      channels[f + 1] = channels[f + 1]! + 0.15 * lifted;
      channels[f + 2] = channels[f + 2]! + lz * along;
      channels[f + 3] = channels[f + 3]! + 0.25 * lifted;
    }
  }

  /** Nobody stands perfectly still. */
  function breathe(i: number, idle: number): void {
    const f = idle * (0.9 + 0.07 * i) + i * 2.1;
    channels[HIP] = channels[HIP]! + 0.008 * Math.sin(f * 0.5);
    channels[HIP + 1] = channels[HIP + 1]! + 0.003 * Math.sin(f * 1.6) - 0.003;
    channels[LEAN] = channels[LEAN]! + 0.012 * Math.sin(f * 1.6 + 0.6);
    channels[TWIST] = channels[TWIST]! + 0.03 * Math.sin(f * 0.41 + 1);
    channels[LOOK] = channels[LOOK]! + 0.12 * Math.sin(f * 0.37) * Math.sin(f * 0.23 + 2);
  }

  /** Turns the head towards a point on the car, as far as a neck goes. */
  function lookAt(z: number, amount: number): void {
    let a = Math.atan2(-root.x, z - root.z) - root.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const down = Math.atan2(0.8, Math.hypot(root.x, z - root.z));
    channels[LOOK] = channels[LOOK]! + (clamp(a, -1.25, 1.25) - channels[LOOK]!) * amount;
    channels[LOOK + 1] = channels[LOOK + 1]! + (down - channels[LOOK + 1]!) * amount;
  }

  /**
   * One figure at `t` seconds of the stop. `calm` lowers the raised arm again, `watch` turns the head to the car.
   * The fuel man is `pat` of the way to where he pats the car, and raises his arm by `raise`.
   */
  function figure(i: number, t: number, idle: number, calm: number, watch: number, pat: number, raise: number): void {
    const list = keys[i]!;
    let k = 0;
    while (k < list.length - 2 && list[k + 1]!.t <= t) k++;
    const a = list[k]!;
    const b = list[k + 1]!;
    const u = clamp((t - a.t) / (b.t - a.t), 0, 1);
    const e = eased(u);
    corner = i;
    root.x = a.x + (b.x - a.x) * e;
    root.z = a.z + (b.z - a.z) * e;
    root.yaw = a.yaw + (b.yaw - a.yaw) * e;
    const pa = POSES[a.pose];
    const pb = POSES[b.pose];
    for (let n = 0; n < CHANNELS; n++) {
      const v = pa[n]! + (pb[n]! - pa[n]!) * e;
      channels[n] = v + (POSES.stand[n]! - v) * calm;
    }
    walk(b.x - a.x, b.z - a.z, b.yaw - a.yaw, u);
    const near = eased(pat);
    if (pat > 0) {
      root.x += (FUEL_PAT.x - root.x) * near;
      root.z += (FUEL_PAT.z - root.z) * near;
      for (let n = 0; n < CHANNELS; n++) channels[n] = channels[n]! + (POSES.pat[n]! - channels[n]!) * near;
      walk(FUEL_PAT.x - FUEL_WAIT.x, FUEL_PAT.z - FUEL_WAIT.z, 0, pat);
    }
    breathe(i, idle);

    if (i === FUEL_MAN) {
      nozzleAt(a.nozzle, toolA);
      nozzleAt(b.nozzle, nozzle);
      mixTool(nozzle, toolA, e);
      if (pat > 0) {
        // Held beside him, out of the car's way.
        local(toolA, -0.32, 0.72, 0.2);
        toolA.yaw = root.yaw - 0.5;
        toolA.pitch = 1.05;
        mixTool(toolA, nozzle, near);
        mixTool(nozzle, toolA, 0);
      }
      placeTool(NOZZLE, nozzle, 0);
    } else {
      gunAt(a.gun, toolA);
      gunAt(b.gun, gun);
      mixTool(gun, toolA, e);
      wheelAt(a.old, 'old', wheelA);
      wheelAt(b.old, 'old', oldWheel);
      mixWheel(oldWheel, wheelA, e);
      wheelAt(a.new, 'new', wheelA);
      wheelAt(b.new, 'new', newWheel);
      mixWheel(newWheel, wheelA, e);
      // The gun shakes exactly while it turns the nut.
      const w = plan.wheels[i]!;
      const shake = (t > w.loosen.from && t < w.loosen.to) || (t > w.tighten.from && t < w.tighten.to) ? 1 : 0;
      gun.y += shake * 0.004 * Math.sin(t * 131);
      gun.z += shake * 0.003 * Math.sin(t * 97 + 1);
      channels[LEAN] = channels[LEAN]! + shake * 0.012 * Math.sin(t * 83);
      placeTool(GUN + i, gun, shake * 0.09 * Math.sin(t * 109));
    }

    for (const side of SIDES) {
      const h = HAND + side * 3;
      grip(side ? a.right : a.left, side);
      const x = hand.x;
      const y = hand.y;
      const z = hand.z;
      grip(side ? b.right : b.left, side);
      channels[h] = x + (hand.x - x) * e;
      channels[h + 1] = y + (hand.y - y) * e;
      channels[h + 2] = z + (hand.z - z) * e;
    }
    // A free hand that wipes, in small circles.
    const rub = a.rub + (b.rub - a.rub) * e;
    if (rub !== 0) {
      const h = rub > 0 ? HAND + 3 : HAND;
      const f = t * (4.6 + 0.3 * i);
      channels[h] = channels[h]! + 0.05 * Math.abs(rub) * Math.sin(f);
      channels[h + 1] = channels[h + 1]! + 0.05 * Math.abs(rub) * Math.cos(f);
    }
    if (pat > 0) {
      const s = Math.sin(root.yaw);
      const c = Math.cos(root.yaw);
      const y = PAT_POINT.y + 0.1 * patHeight(t - plan.done);
      channels[HAND] = channels[HAND]! + ((PAT_POINT.x - root.x) * c - (PAT_POINT.z - root.z) * s - channels[HAND]!) * near;
      channels[HAND + 1] = channels[HAND + 1]! + (y - channels[HAND + 1]!) * near;
      channels[HAND + 2] = channels[HAND + 2]! + ((PAT_POINT.x - root.x) * s + (PAT_POINT.z - root.z) * c - channels[HAND + 2]!) * near;
    }
    if (raise > 0) {
      for (let k = 0; k < 3; k++) channels[HAND + k] = channels[HAND + k]! + (POSES.signal[HAND + k]! - channels[HAND + k]!) * raise;
      // In a bow before him, so that the elbow swings instead of snapping over.
      channels[HAND + 2] = channels[HAND + 2]! + 1.2 * raise * (1 - raise);
    }
    if (watch > 0) lookAt(car.z - 0.6, watch);
    const over = i === FUEL_MAN && OVER > 0;
    if (over) mirrorPose(channels);
    poseBody(bones, i * BODY_BONES, channels, over ? -root.x : root.x, root.z, over ? -root.yaw : root.yaw);
  }

  /** The hose hangs from the rig's arm and ends at the back of the nozzle. */
  function hose(): void {
    const s = Math.sin(nozzle.yaw) * Math.cos(nozzle.pitch);
    const c = Math.cos(nozzle.yaw) * Math.cos(nozzle.pitch);
    const sp = Math.sin(nozzle.pitch);
    const [ax, ay, az] = HOSE_FROM;
    const ex = nozzle.x - s * 0.6;
    const ey = nozzle.y + sp * 0.6;
    const ez = nozzle.z - c * 0.6;
    // A cubic curve: straight down from the top, and into the nozzle from behind, sagging a little.
    const by = ay - 0.95;
    const dx = ex - s * 0.5;
    const dy = ey + sp * 0.5 - 0.28;
    const dz = ez - c * 0.5;
    for (let k = 0; k < HOSE_BONES; k++) {
      const t = k / (HOSE_BONES - 1);
      const q = 1 - t;
      const w0 = q * q * q + 3 * q * q * t;
      const w2 = 3 * q * t * t;
      const w3 = t * t * t;
      let tx = -OVER * (2 * q * t * (dx - ax) + t * t * (ex - dx));
      let ty = q * q * (by - ay) + 2 * q * t * (dy - by) + t * t * (ey - dy);
      let tz = 2 * q * t * (dz - az) + t * t * (ez - dz);
      const l = Math.hypot(tx, ty, tz) || 1;
      tx /= l;
      ty /= l;
      tz /= l;
      // Any two directions across it: the one along the car, straightened.
      const n = Math.sqrt(Math.max(0.01, 1 - tz * tz));
      const zx = (-tz * tx) / n;
      const zy = (-tz * ty) / n;
      const zz = (1 - tz * tz) / n;
      setBone(
        bones[HOSE + k]!,
        -OVER * (w0 * ax + w2 * dx + w3 * ex), q * q * q * ay + 3 * q * q * t * by + w2 * dy + w3 * ey, w0 * az + w2 * dz + w3 * ez,
        ty * zz - tz * zy, tz * zx - tx * zz, tx * zy - ty * zx, tx, ty, tz, zx, zy, zz,
      );
    }
  }

  return {
    mesh,
    setPlan(next: StopPlan): void {
      plan = next;
      keys = [...CORNERS.map((_, i) => mechanicKeys(i, plan)), fuelKeys(plan)];
    },
    /**
     * Draws a moment: `t` seconds into its phase, `since` seconds after the car stood still (also while it leaves; 0
     * before). `pat`: how near the fuel man is to the car he pats. `idle` runs on all the time, for the small motion of people who wait.
     */
    show(phase: RoundPhase, t: number, since: number, now: CarNow, idle: number, pat: number): void {
      car = now;
      for (let i = 0; i <= FUEL_MAN; i++) {
        // After the car has gone the arms come down again, one after the other.
        const calm = phase === 'over' ? 1 : phase === 'leaving' ? smooth(1.1 + 0.13 * i, 1.8 + 0.13 * i, t) : 0;
        let watch = 0;
        if (phase === 'arriving') watch = smooth(0.2, 1 + 0.1 * i, t);
        else if (phase === 'stopped') watch = Math.min(1, 1 - smooth(0, 0.5, t) + through(plan.down, t) * (i === FUEL_MAN ? 0.8 : 0) + smooth(plan.done, plan.done + 0.6, t) * 0.8);
        else if (phase === 'leaving') watch = 1 - smooth(2.2, 3, t);
        const fuelling = i === FUEL_MAN;
        figure(i, since, idle, calm, watch, fuelling ? pat : 0, fuelling && phase === 'leaving' ? smooth(0, 0.8, t) * (1 - calm) : 0);
        if (i === FUEL_MAN) continue;
        // While it is on the car, the car moves it.
        if (since > plan.wheels[i]!.off.from) wheels.place(i, oldWheel);
        if (since < plan.wheels[i]!.tighten.to) wheels.place(i + 4, newWheel);
      }
      for (let w = 0; w < WATCHERS.length; w++) {
        const { x, z, yaw, pose } = WATCHERS[w]!;
        const i = FUEL_MAN + 1 + w;
        channels.set(pose);
        root.x = x;
        root.z = z;
        root.yaw = yaw;
        breathe(i, idle);
        lookAt(phase === 'arriving' || phase === 'leaving' ? car.z : 0, 0.7);
        poseBody(bones, i * BODY_BONES, channels, x, z, yaw);
      }
      hose();
    },
  };
}
