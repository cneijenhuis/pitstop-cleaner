import { onShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';
import { CLOSED, CURL, FLARE, GRASP, HAND, HIP, JOINT, LEAN, LOOK, SIDE, SPREAD, STEP, STEP_SIZE, TWIST } from './crew-body.ts';
import { newSurface, surfaceAt } from './glass-surface.ts';
import type { Surface } from './glass-surface.ts';
import { hoodSection } from './hood.ts';
import { topAt } from './loft.ts';
import type { GlassPoint } from '../tools/glass-hit.ts';

/*
 * How the cleaner kneels on the hood and what his hands do there, in the car's coordinates while it stands on its
 * wheels, for `poseBody` with its root at the car's middle: +z is ahead of him, +x his left. Pure.
 */

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const THIGH = JOINT.hip - JOINT.knee;
const SHIN = JOINT.knee - JOINT.ankle;

/** Height of the hood under a point (beside it: at its edge). */
export const hoodTop = (x: number, z: number): number => {
  const section = hoodSection(z);
  return topAt(section, clamp(x, -0.92 * section.hw, 0.92 * section.hw));
};

/** From the joint of a knee down to what its pad rests on, and the same from that of the toes. */
export const KNEE_PAD = 0.099;
const BALL = JOINT.ballY + 0.004;
/** The foot stands on its toes behind him, and those bend up along the hood. */
const TOE = 1.12;
const TOES_UP = 0.02;
/** From the ankle of a foot that stands on its toes to its ball. */
const RISE = (JOINT.ankle - JOINT.ballY) * Math.cos(TOE) + JOINT.ballZ * Math.sin(TOE);
const SLIDE = JOINT.ballZ * (1 - Math.cos(TOE)) + (JOINT.ankle - JOINT.ballY) * Math.sin(TOE);

/** Where the middles of the knees are: this far to the side and this far from the glass. */
export const KNEE = { x: 0.125, z: 0 };
/** How much further back the foot of the glass is than the LMP2's: what is done on the hood moves with it. */
let back = 0;
/** By how much of the way across the glass his trunk follows: less across the wider one of the GT3, or head and hands hurry. */
let follow = 0.66;
/** How far the nozzle is before the glass: a little more where a squarer glass has steep sides. */
let before = 0;
/** How far the cloth lies above the hood beside the glass: more where the bodywork rises beside a squarer glass. */
let rest = 0;
onShape((shape) => {
  back = fitOf(shape).glassZ;
  follow = shape.cleanerPose === 'kneel' ? 0.55 : 0.66;
  rest = (shape.glass.square ?? 2) > 2 ? 0.014 : 0.005;
  before = (shape.glass.square ?? 2) > 2 ? 0.29 : 0.27;
  KNEE.z = -1.4 + back;
});

/** What the trunk does: the middle between the shoulders, seen from above, and where the knees are. */
export interface Trunk {
  x: number;
  z: number;
  /** Turn of the shoulders to the left. */
  twist: number;
  /** Either knee, left and right: across the hood, and how high it is lifted for a step to the side. */
  knees: { x: number; lift: number }[];
}
export const newTrunk = (): Trunk => ({ x: 0, z: -1.35 + back, twist: 0, knees: [{ x: KNEE.x, lift: 0 }, { x: -KNEE.x, lift: 0 }] });

const BACK = 0.455;
const work = newSurface();

/** How he kneels to wipe there (`spray` 0) or to spray there (1), with the arm that he needs near enough. */
export function reachFor(at: GlassPoint, spray: number, o: Trunk): Trunk {
  surfaceAt(at.x, at.y, 0, work);
  const { px, pz } = work;
  const mix = (a: number, b: number) => a + (b - a) * spray;
  o.x = follow * px + mix(0.061, -0.028);
  o.z = back + mix(-1.4 + 0.361 * (pz - back + 1.15), -1.349 + 0.236 * (pz - back + 1.15));
  o.twist = mix(0.559 + 0.105 * px, 0.2 - 0.189 * px);
  o.knees[0]!.x = KNEE.x + 0.345 * px;
  o.knees[1]!.x = -KNEE.x + 0.345 * px;
  return o;
}


/**
 * Kneels him down so that his shoulders are where `trunk` says. Returns the height of the ground that the pose is
 * meant for: what is absolute in it is counted from there.
 */
export function kneel(p: Float64Array, trunk: Trunk): number {
  const [left, right] = [trunk.knees[0]!, trunk.knees[1]!];
  const middle = (left.x + right.x) / 2;
  const cx = middle + 0.272 * (trunk.x - middle);
  // The further he reaches, the more he rises from his heels.
  const reach = clamp((trunk.z - back + 1.42) / 0.4, 0, 1);
  const cz = back - 1.792 + 0.277 * reach;
  const [dx, dz] = [trunk.x - cx, trunk.z - cz];
  const lean = Math.asin(clamp(Math.hypot(dx, dz) / BACK, 0, 0.99));
  const side = Math.atan2(dx, dz);
  const curl = 0.485;
  p[HIP] = cx;
  p[HIP + 2] = cz;
  p[LEAN] = lean;
  p[CURL] = curl;
  p[SIDE] = side;
  p[TWIST] = trunk.twist;
  // The line through both hips, as `poseBody` turns it.
  const [sy, cy] = [Math.sin(side), Math.cos(side)];
  const [sp, cp] = [Math.sin(lean - curl), Math.cos(lean - curl)];
  const turn = trunk.twist * 0.25 - side;
  const [st, ct] = [Math.sin(turn), Math.cos(turn)];
  const ax = (cy * ct - sy * cp * st) * JOINT.hipX;
  const ay = sp * st * JOINT.hipX;
  const az = (-sy * ct - cy * cp * st) * JOINT.hipX;
  let cy0 = 0;
  for (const s of [0, 1] as const) {
    const o = s ? -1 : 1;
    const k = trunk.knees[s]!;
    const ky = hoodTop(k.x, KNEE.z) + KNEE_PAD + k.lift;
    cy0 += (ky + Math.sqrt(Math.max(0.0001, THIGH ** 2 - (cx + o * ax - k.x) ** 2 - (cz + o * az - KNEE.z) ** 2)) - o * ay) / 2;
  }
  let floor = 0;
  for (const s of [0, 1] as const) {
    const o = s ? -1 : 1;
    const k = trunk.knees[s]!;
    const [hx, hy, hz] = [cx + o * ax, cy0 + o * ay, cz + o * az];
    // The knee gives way a little to and from the glass, so that it stays down.
    let kz = KNEE.z;
    let ky = 0;
    for (let n = 0; n < 4; n++) {
      ky = hoodTop(k.x, kz) + KNEE_PAD + k.lift;
      kz = hz + Math.sqrt(Math.max(0.0001, THIGH ** 2 - (hx - k.x) ** 2 - (hy - ky) ** 2));
    }
    // The foot behind it, its toes on the hood.
    const fx = k.x * 0.9;
    let az0 = kz - 0.4;
    let ball = 0;
    for (let n = 0; n < 4; n++) {
      ball = hoodTop(fx, az0 - SLIDE + JOINT.ballZ) + BALL + k.lift * 0.4;
      const y = ball + RISE;
      az0 = kz - Math.sqrt(Math.max(0.0001, SHIN ** 2 - (fx - k.x) ** 2 - (ky - y) ** 2));
    }
    const f = STEP + s * STEP_SIZE;
    p[f] = fx;
    p[f + 1] = ball - JOINT.ballY;
    p[f + 2] = az0 - SLIDE;
    p[f + 3] = TOE;
    p[f + 4] = 0;
    floor += (ball - JOINT.ballY) / 2;
    p[SPREAD + s] = o * bow(hx, hy, hz, fx, ball + RISE, az0, k.x, ky, kz);
  }
  floor += TOES_UP;
  p[HIP + 1] = cy0 - floor;
  for (const s of [0, 1]) p[STEP + s * STEP_SIZE + 1] = p[STEP + s * STEP_SIZE + 1]! - floor;
  return floor;
}

/** How far a knee at k has to point outwards (to +x) between a hip at h and an ankle at a: see the pole of a leg in `poseBody`. */
function bow(hx: number, hy: number, hz: number, ax: number, ay: number, az: number, kx: number, ky: number, kz: number): number {
  let [dx, dy, dz] = [ax - hx, ay - hy, az - hz];
  const l = Math.hypot(dx, dy, dz);
  dx /= l; dy /= l; dz /= l;
  const [wx, wy, wz] = [kx - hx, ky - hy, kz - hz];
  // (out, 0.05, 1) x d has to be across to w: linear in `out`.
  const base = wx * (0.05 * dz - dy) + wy * dx - wz * 0.05 * dx;
  const each = -wy * dz + wz * dy;
  return Math.abs(each) < 1e-6 ? 0 : -base / each;
}

// ---------------------------------------------------------------------------------------------------

/** Where the middle of a palm is, where the fingers point and where the palm looks. */
export interface HandGoal {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  mx: number;
  my: number;
  mz: number;
  closed: number;
}
export const newHand = (): HandGoal => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, mx: 0, my: 0, mz: 0, closed: 0 });

const place = newSurface();
/** Palm above the glass: glove and folded cloth. */
const PALM_UP = 0.043;
/** The hand presses with its fingers, its heel is off the glass. */
const HEEL = 0.5;

/** How far the fingers point from straight up the glass to his left: more on its left half, where the arm crosses over. */
const clothTurn = (s: Surface) => clamp(0.952 + 4.829 * s.px - 0.321 * (s.pz + 0.9), -0.6, 1.5);

/** The right hand flat on a cloth on the glass, `lift` metres above it. */
export function handOnCloth(at: GlassPoint, lift: number, o: HandGoal): Surface {
  surfaceAt(at.x, at.y, 0, place);
  const s = place;
  // To the right of him, across the glass: up x normal.
  const [rx, ry, rz] = [s.uy * s.nz - s.uz * s.ny, s.uz * s.nx - s.ux * s.nz, s.ux * s.ny - s.uy * s.nx];
  const turn = clothTurn(s);
  const [c, d] = [Math.cos(turn), -Math.sin(turn)];
  const [fx, fy, fz] = [s.ux * c + rx * d, s.uy * c + ry * d, s.uz * c + rz * d];
  const [ch, sh] = [Math.cos(HEEL), Math.sin(HEEL)];
  o.dx = fx * ch - s.nx * sh;
  o.dy = fy * ch - s.ny * sh;
  o.dz = fz * ch - s.nz * sh;
  o.mx = -s.nx * ch - fx * sh;
  o.my = -s.ny * ch - fy * sh;
  o.mz = -s.nz * ch - fz * sh;
  o.x = s.px + s.nx * (PALM_UP + lift);
  o.y = s.py + s.ny * (PALM_UP + lift);
  o.z = s.pz + s.nz * (PALM_UP + lift);
  // Fingers over the edge of the glass, or the heel: above the hood.
  for (const far of [0.1, -0.06]) {
    const under = hoodTop(o.x + o.dx * far, o.z + o.dz * far) + 0.03 - (o.y + o.dy * far);
    if (under > 0) o.y += under;
  }
  o.closed = -0.4;
  return s;
}

/** The bottle: its nozzle, and the directions of its spray, up and right. */
export interface BottleGoal {
  tx: number;
  ty: number;
  tz: number;
  ax: number;
  ay: number;
  az: number;
}
export const newBottle = (): BottleGoal => ({ tx: 0, ty: 0, tz: 0, ax: 0, ay: 0, az: 1 });

/** Nozzle and grip in the bottle, whose base is at 0 and which sprays along +x (m, see `hand-bottle.ts`). */
export const NOZZLE = [0.058, 0.257] as const;
const GRIP = [0.004, 0.196, -0.04] as const;

/** The bottle before a place on the glass, aimed at it. */
export function aimBottle(at: GlassPoint, o: BottleGoal): void {
  surfaceAt(at.x, at.y, 0, place);
  const [x, y, z] = [place.nx + 0.8 - 2 * place.px, place.ny + 0.928, place.nz - 0.253];
  const l = Math.hypot(x, y, z) / before;
  o.tx = place.px + x / l;
  o.ty = place.py + y / l;
  o.tz = place.pz + z / l;
  o.ax = -x; o.ay = -y; o.az = -z;
}

/** Frame of the bottle: origin at its base, then its axes x (spray), y (up) and z (right). */
export function bottleFrame(b: BottleGoal, o: Float64Array): void {
  const l = Math.hypot(b.ax, b.ay, b.az);
  const [ax, ay, az] = [b.ax / l, b.ay / l, b.az / l];
  let [ux, uy, uz] = [-ay * ax, 1 - ay * ay, -ay * az];
  const ul = Math.hypot(ux, uy, uz);
  ux /= ul; uy /= ul; uz /= ul;
  o[3] = ax; o[4] = ay; o[5] = az;
  o[6] = ux; o[7] = uy; o[8] = uz;
  o[9] = ay * uz - az * uy; o[10] = az * ux - ax * uz; o[11] = ax * uy - ay * ux;
  o[0] = b.tx - ax * NOZZLE[0] - ux * NOZZLE[1];
  o[1] = b.ty - ay * NOZZLE[0] - uy * NOZZLE[1];
  o[2] = b.tz - az * NOZZLE[0] - uz * NOZZLE[1];
}

/** The left hand around the neck of the bottle. */
export function handOnBottle(f: Float64Array, o: HandGoal): void {
  const [gx, gy, gz] = GRIP;
  o.x = f[0]! + f[3]! * gx + f[6]! * gy + f[9]! * gz;
  o.y = f[1]! + f[4]! * gx + f[7]! * gy + f[10]! * gz;
  o.z = f[2]! + f[5]! * gx + f[8]! * gy + f[11]! * gz;
  o.dx = f[3]!; o.dy = f[4]!; o.dz = f[5]!;
  o.mx = f[9]!; o.my = f[10]!; o.mz = f[11]!;
  o.closed = 0.72;
}

/** Writes a hand into a pose whose ground is at `floor`. */
export function setHand(p: Float64Array, side: 0 | 1, h: HandGoal, floor: number, flare: number): void {
  const [at, g] = [HAND + side * 3, GRASP + side * 6];
  p[at] = h.x; p[at + 1] = h.y - floor; p[at + 2] = h.z;
  p[g] = h.dx; p[g + 1] = h.dy; p[g + 2] = h.dz;
  p[g + 3] = h.mx; p[g + 4] = h.my; p[g + 5] = h.mz;
  p[CLOSED + side] = h.closed;
  p[FLARE + side] = flare;
}

export const setLook = (p: Float64Array, yaw: number, pitch: number) => { p[LOOK] = yaw; p[LOOK + 1] = pitch; };

// ---------------------------------------------------------------------------------------------------

/**
 * The cloth follows nine bones, three across and three along: each with its place and its axes, to the right of the
 * hand, out of the cloth and towards the wrist.
 */
export const CLOTH_BONES = 9;
export const CLOTH_REACH = 0.085;
const spot = newSurface();
const axes = new Float64Array(12);

/** The cloth under the hand `h`: flat on the glass at `at`, `lift` above it, or hanging from the hand (`hang` 1). */
export function clothFrames(at: GlassPoint, lift: number, hang: number, h: HandGoal, o: Float64Array): void {
  surfaceAt(at.x, at.y, 0, spot);
  const turn = clothTurn(spot);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  // Held: its middle in the hand, the rest hangs down around it.
  const [sx, sy, sz] = [h.dy * h.mz - h.dz * h.my, h.dz * h.mx - h.dx * h.mz, h.dx * h.my - h.dy * h.mx];
  for (let k = 0; k < CLOTH_BONES; k++) {
    const [a, b] = [(k % 3) - 1, Math.floor(k / 3) - 1];
    // Along the glass in mm: to the right, and up, which is away from the wrist.
    const [across, up] = [a * CLOTH_REACH * 1000, -b * CLOTH_REACH * 1000];
    surfaceAt(at.x + across * c - up * s, at.y + across * s + up * c, 5 + lift * 1000, spot);
    const { ux, uy, uz, nx, ny, nz } = spot;
    const [rx, ry, rz] = [uy * nz - uz * ny, uz * nx - ux * nz, ux * ny - uy * nx];
    // Over the edge of the glass it lies on the hood, which rises from there.
    axes[0] = spot.px; axes[1] = Math.max(spot.py, hoodTop(spot.px, spot.pz) + rest + lift); axes[2] = spot.pz;
    axes[3] = rx * c + ux * s; axes[4] = ry * c + uy * s; axes[5] = rz * c + uz * s;
    axes[6] = nx; axes[7] = ny; axes[8] = nz;
    axes[9] = -ux * c + rx * s; axes[10] = -uy * c + ry * s; axes[11] = -uz * c + rz * s;
    const f = k * 12;
    if (hang > 0) {
      const [wide, fall] = [0.042, 0.052];
      const g = [
        h.x + h.dx * 0.03 + h.mx * 0.03 + sx * a * wide - h.dx * b * wide, h.y + h.dy * 0.03 + h.my * 0.03 + sy * a * wide - h.dy * b * wide - fall * (Math.abs(a) + Math.abs(b)), h.z + h.dz * 0.03 + h.mz * 0.03 + sz * a * wide - h.dz * b * wide,
        sx * 0.6, sy * 0.6 - 0.8 * a, sz * 0.6, 0, 0, 0, -h.dx * 0.6, -h.dy * 0.6 - 0.8 * b, -h.dz * 0.6,
      ];
      for (const i of [3, 9]) {
        const l = Math.hypot(g[i]!, g[i + 1]!, g[i + 2]!) || 1;
        for (let n = 0; n < 3; n++) g[i + n] = g[i + n]! / l;
      }
      g[6] = g[10]! * g[5]! - g[11]! * g[4]!;
      g[7] = g[11]! * g[3]! - g[9]! * g[5]!;
      g[8] = g[9]! * g[4]! - g[10]! * g[3]!;
      for (let n = 0; n < 12; n++) o[f + n] = axes[n]! + (g[n]! - axes[n]!) * hang;
    } else for (let n = 0; n < 12; n++) o[f + n] = axes[n]!;
  }
}
