import { setBone } from './bones.ts';

/*
 * How a crew member moves. The body is built standing upright with hanging arms (`crew-shape.ts`), facing +z, left
 * side at +x. `poseBody` bends it: hands and feet are told where to be, elbows and knees follow. Between any two
 * long bones lies one that turns by half as much, so that cloth goes round a bent joint instead of folding flat. Pure.
 */

/** Bones of a body. Those that come in pairs: left, right. */
export const PELVIS = 0;
export const BELLY = 1;
export const CHEST = 2;
export const HEAD = 3;
export const SHOULDER_MID = 4;
export const UPPER_ARM = 6;
export const ELBOW_MID = 8;
export const FOREARM = 10;
export const PALM = 12;
export const FINGERS = 14;
export const TIPS = 16;
export const HIP_MID = 18;
export const THIGH = 20;
export const KNEE_MID = 22;
export const SHIN = 24;
export const FOOT = 26;
export const TOES = 28;
export const BODY_BONES = 30;

type V3 = readonly [number, number, number];
const HIP_Y = 0.96;
const BELLY_Y = 1.07;
const CHEST_Y = 1.24;
const NECK_Y = 1.5;
const SHOULDER: V3 = [0.192, 1.425, -0.012];
/** Upper arm; forearm to the wrist; from there to the middle of the palm. */
const ARM = [0.295, 0.255, 0.085] as const;
const HIP_X = 0.095;
const LEG = [0.45, 0.42] as const;
const ANKLE_Y = 0.09;
const ELBOW_Y = SHOULDER[1] - ARM[0];
const WRIST_Y = ELBOW_Y - ARM[1];
const KNEE_Y = HIP_Y - LEG[0];
/** The ball of the foot, over which it rolls onto the toes: height, and distance before the ankle. */
const BALL_Y = 0.025;
const BALL_Z = 0.125;
/** Knuckles and the middle joints of the fingers, below the wrist. */
const KNUCKLE = 0.092;
const MIDDLE = 0.045;

/** Joints of the body as built, for its shape. */
export const JOINT = { hip: HIP_Y, belly: BELLY_Y, chest: CHEST_Y, neck: NECK_Y, shoulder: SHOULDER, elbow: ELBOW_Y, wrist: WRIST_Y, hipX: HIP_X, knee: KNEE_Y, ankle: ANKLE_Y, ballY: BALL_Y, ballZ: BALL_Z, knuckle: WRIST_Y - KNUCKLE, middle: WRIST_Y - KNUCKLE - MIDDLE, palm: WRIST_Y - ARM[2] } as const;

const pair = (x: number, y: number, z: number): V3[] => [[x, y, z], [-x, y, z]];
/** Where the bones lie in the body as built. */
export const BODY_ORIGINS: readonly V3[] = [
  [0, HIP_Y, 0], [0, BELLY_Y, 0], [0, CHEST_Y, 0], [0, NECK_Y, 0],
  ...pair(...SHOULDER), ...pair(...SHOULDER),
  ...pair(SHOULDER[0], ELBOW_Y, SHOULDER[2]), ...pair(SHOULDER[0], ELBOW_Y, SHOULDER[2]),
  ...pair(SHOULDER[0], WRIST_Y, SHOULDER[2]), ...pair(SHOULDER[0], WRIST_Y - KNUCKLE, SHOULDER[2]), ...pair(SHOULDER[0], WRIST_Y - KNUCKLE - MIDDLE, SHOULDER[2]),
  ...pair(HIP_X, HIP_Y, 0), ...pair(HIP_X, HIP_Y, 0),
  ...pair(HIP_X, KNEE_Y, 0), ...pair(HIP_X, KNEE_Y, 0),
  ...pair(HIP_X, ANKLE_Y, 0), ...pair(HIP_X, BALL_Y, BALL_Z),
];

// ---------------------------------------------------------------------------------------------------

/**
 * Channels of a pose, in the figure's own frame: on the ground below it, facing +z, left at +x (rad, and metres for
 * someone 1.80 m tall). What comes in pairs starts with the left.
 */
export const HIP = 0; // x, y, z
export const LEAN = 3; // of the chest, forward
export const CURL = 4; // how much of that the back is rounded, instead of the hips being tilted
export const TWIST = 5; // of the chest, to the left
export const SIDE = 6; // which way the lean goes: 0 forward, positive to the left
export const LOOK = 7; // heading of the head to the left, against the figure's own; then downwards
export const HAND = 9; // x, y, z of either palm
export const FLARE = 15; // how far either elbow is lifted outwards, 0 to 1
export const SPREAD = 17; // how far either knee points outwards
export const STEP = 19; // of either foot: x, lift, z, tilt onto the toes, heading outwards
export const STEP_SIZE = 5;
export const GRASP = 29; // of either hand: where the fingers point, then where the palm looks; 0: as the arm goes
export const CLOSED = 41; // how far the fingers are closed, 0 to 1
export const CHANNELS = 43;

/** Rotation columns that `basis` leaves behind. */
const R = new Float64Array(9);
const ankles = new Float64Array(6);

/** Frame turned by `yaw`, then `pitch` forward, then `turn` about its own upright axis. */
function basis(yaw: number, pitch: number, turn: number): void {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const st = Math.sin(turn);
  const ct = Math.cos(turn);
  R[3] = sy * sp; R[4] = cp; R[5] = cy * sp;
  const bx = sy * cp;
  const by = -sp;
  const bz = cy * cp;
  R[0] = cy * ct - bx * st; R[1] = -by * st; R[2] = -sy * ct - bz * st;
  R[6] = cy * st + bx * ct; R[7] = by * ct; R[8] = -sy * st + bz * ct;
}

/** All axes of a bone are as long as the figure is large. */
let size = 1;
function put(m: number[], x: number, y: number, z: number): void {
  const s = size;
  setBone(m, x, y, z, R[0]! * s, R[1]! * s, R[2]! * s, R[3]! * s, R[4]! * s, R[5]! * s, R[6]! * s, R[7]! * s, R[8]! * s);
}

/** Bone at (x, y, z) from its hinge and its upright axis, both of length one and across each other. */
function frame(m: number[], x: number, y: number, z: number, hx: number, hy: number, hz: number, ux: number, uy: number, uz: number): void {
  const s = size;
  setBone(m, x, y, z, hx * s, hy * s, hz * s, ux * s, uy * s, uz * s, (hy * uz - hz * uy) * s, (hz * ux - hx * uz) * s, (hx * uy - hy * ux) * s);
}

/** Bone from its joint towards (x, y, z), with its hinge along `h`. */
function along(m: number[], jx: number, jy: number, jz: number, x: number, y: number, z: number, hx: number, hy: number, hz: number): void {
  const l = Math.hypot(jx - x, jy - y, jz - z) || 1;
  frame(m, jx, jy, jz, hx, hy, hz, (jx - x) / l, (jy - y) / l, (jz - z) / l);
}

/** Upper and lower bone from joint `a` to `b`; the middle joint gives way towards (px, py, pz). `flip`: a knee. */
function bend(upper: number[], lower: number[], ax: number, ay: number, az: number, bx: number, by: number, bz: number, l1: number, l2: number, px: number, py: number, pz: number, flip: 1 | -1): void {
  let dx = bx - ax;
  let dy = by - ay;
  let dz = bz - az;
  const real = Math.hypot(dx, dy, dz) || 1e-6;
  dx /= real; dy /= real; dz /= real;
  const d = Math.max(Math.min(real, (l1 + l2) * 0.998), Math.abs(l1 - l2) * 1.02);
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  const dot = px * dx + py * dy + pz * dz;
  px -= dot * dx; py -= dot * dy; pz -= dot * dz;
  const pl = Math.hypot(px, py, pz) || 1;
  px /= pl; py /= pl; pz /= pl;
  const mx = ax + dx * k + px * h;
  const my = ay + dy * k + py * h;
  const mz = az + dz * k + pz * h;
  const hx = flip * (dy * pz - dz * py);
  const hy = flip * (dz * px - dx * pz);
  const hz = flip * (dx * py - dy * px);
  along(upper, ax, ay, az, mx, my, mz, hx, hy, hz);
  along(lower, mx, my, mz, ax + dx * d, ay + dy * d, az + dz * d, hx, hy, hz);
}

/**
 * The bone halfway between two others, at the joint of the second one. It is a little deeper than they are where the
 * joint is bent, as cloth bunches there. (bx, by, bz) settles which way round it goes if they point apart.
 */
function between(m: number[], a: number[], b: number[], bx: number, by: number, bz: number): void {
  const q = 1 / size;
  let ux = (a[4]! + b[4]!) * q + bx;
  let uy = (a[5]! + b[5]!) * q + by;
  let uz = (a[6]! + b[6]!) * q + bz;
  const l = Math.hypot(ux, uy, uz) || 1;
  ux /= l; uy /= l; uz /= l;
  let hx = a[0]! + b[0]!;
  let hy = a[1]! + b[1]!;
  let hz = a[2]! + b[2]!;
  const dot = hx * ux + hy * uy + hz * uz;
  hx -= dot * ux; hy -= dot * uy; hz -= dot * uz;
  const w = Math.hypot(hx, hy, hz) || 1;
  hx /= w; hy /= w; hz /= w;
  const s = size;
  const deep = s * (1.05 - 0.05 * (a[4]! * b[4]! + a[5]! * b[5]! + a[6]! * b[6]!) * q * q);
  setBone(m, b[12]!, b[13]!, b[14]!, hx * s, hy * s, hz * s, ux * s, uy * s, uz * s, (hy * uz - hz * uy) * deep, (hz * ux - hx * uz) * deep, (hx * uy - hy * ux) * deep);
}

/** Turns a pose over: left becomes right. */
export function mirrorPose(p: Float64Array): void {
  p[HIP] = -p[HIP]!;
  p[TWIST] = -p[TWIST]!;
  p[SIDE] = -p[SIDE]!;
  p[LOOK] = -p[LOOK]!;
  swap(p, HAND, 3, true);
  swap(p, FLARE, 1, false);
  swap(p, SPREAD, 1, false);
  swap(p, STEP, STEP_SIZE, true);
  swap(p, GRASP, 6, true);
  p[GRASP + 3] = -p[GRASP + 3]!;
  p[GRASP + 9] = -p[GRASP + 9]!;
  swap(p, CLOSED, 1, false);
}
function swap(p: Float64Array, at: number, n: number, sideways: boolean): void {
  for (let k = 0; k < n; k++) {
    const sign = sideways && k === 0 ? -1 : 1;
    const v = p[at + k]!;
    p[at + k] = sign * p[at + n + k]!;
    p[at + n + k] = sign * v;
  }
}

/**
 * Bends the body with bones from `base` into a pose at (x, z) with heading `yaw`. `large`: its size, 1 for 1.80 m; the
 * pose is meant for that size, only the hands are where they are.
 */
export function poseBody(bones: ArrayLike<number[]>, base: number, p: Float64Array, x: number, z: number, yaw: number, large = 1): void {
  size = large;
  const S = large;
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const hx = x + S * (p[HIP]! * cy + p[HIP + 2]! * sy);
  const hz = z + S * (-p[HIP]! * sy + p[HIP + 2]! * cy);
  const lean = p[LEAN]!;
  const curl = p[CURL]!;
  const side = p[SIDE]!;
  const twist = p[TWIST]!;

  basis(yaw + side, lean - curl, twist * 0.25 - side);
  // Ankles first: the foot rolls over its ball, which stays on the ground. The hip sinks as far as the legs need.
  let hy = S * p[HIP + 1]!;
  for (let s = 0; s < 2; s++) {
    const f = STEP + s * STEP_SIZE;
    const tilt = p[f + 3]!;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const heading = yaw + (s ? -p[f + 4]! : p[f + 4]!);
    const slide = S * (BALL_Z - BALL_Z * ct + (ANKLE_Y - BALL_Y) * st);
    const ax = (ankles[s * 3] = x + S * (p[f]! * cy + p[f + 2]! * sy) + Math.sin(heading) * slide);
    const ay = (ankles[s * 3 + 1] = S * (p[f + 1]! + BALL_Y + (ANKLE_Y - BALL_Y) * ct + BALL_Z * st));
    const az = (ankles[s * 3 + 2] = z + S * (-p[f]! * sy + p[f + 2]! * cy) + Math.cos(heading) * slide);
    const o = S * (s ? -HIP_X : HIP_X);
    const reach = S * (LEG[0] + LEG[1]) * 0.995;
    const far = (hx + R[0]! * o - ax) ** 2 + (hz + R[2]! * o - az) ** 2;
    hy = Math.min(hy, ay - R[1]! * o + Math.sqrt(Math.max(0, reach * reach - far)));
  }
  put(bones[base + PELVIS]!, hx, hy, hz);
  const rx = R[0]!;
  const ry = R[1]!;
  const rz = R[2]!;
  const fx = R[6]!;
  const fy = R[7]!;
  const fz = R[8]!;
  let up = S * (BELLY_Y - HIP_Y);
  let ox = hx + R[3]! * up;
  let oy = hy + R[4]! * up;
  let oz = hz + R[5]! * up;
  for (let s = 0; s < 2; s++) {
    const o = S * (s ? -HIP_X : HIP_X);
    const f = STEP + s * STEP_SIZE;
    const tilt = p[f + 3]!;
    const heading = yaw + (s ? -p[f + 4]! : p[f + 4]!);
    const ax = ankles[s * 3]!;
    const ay = ankles[s * 3 + 1]!;
    const az = ankles[s * 3 + 2]!;
    const out = (s ? -1 : 1) * p[SPREAD + s]!;
    const thigh = bones[base + THIGH + s]!;
    const shin = bones[base + SHIN + s]!;
    bend(thigh, shin, hx + rx * o, hy + ry * o, hz + rz * o, ax, ay, az, S * LEG[0], S * LEG[1], out * cy + sy, 0.05, -out * sy + cy, -1);
    between(bones[base + HIP_MID + s]!, bones[base + PELVIS]!, thigh, 0.1 * fx, 0.1 * fy, 0.1 * fz);
    between(bones[base + KNEE_MID + s]!, thigh, shin, 0, 0, 0);
    basis(heading, tilt, 0);
    put(bones[base + FOOT + s]!, ax, ay, az);
    const drop = S * (BALL_Y - ANKLE_Y);
    const ahead = S * BALL_Z;
    const tx = ax + R[3]! * drop + R[6]! * ahead;
    const ty = ay + R[4]! * drop + R[7]! * ahead;
    const tz = az + R[5]! * drop + R[8]! * ahead;
    // Toes stay flat as long as the foot is on the ground, and follow it in the air.
    basis(heading, tilt * Math.min(1, p[f + 1]! * 12), 0);
    put(bones[base + TOES + s]!, tx, ty, tz);
  }

  basis(yaw + side, lean - curl * 0.45, twist * 0.6 - side);
  put(bones[base + BELLY]!, ox, oy, oz);
  up = S * (CHEST_Y - BELLY_Y);
  ox += R[3]! * up;
  oy += R[4]! * up;
  oz += R[5]! * up;
  basis(yaw + side, lean + curl * 0.12, twist - side);
  const chest = bones[base + CHEST]!;
  put(chest, ox, oy, oz);
  const neck = S * (NECK_Y - CHEST_Y);
  const nx = ox + R[3]! * neck;
  const ny = oy + R[4]! * neck;
  const nz = oz + R[5]! * neck;
  const rise = S * (SHOULDER[1] - CHEST_Y);
  const fwd = S * SHOULDER[2];
  const ux = R[0]!;
  const uy = R[1]!;
  const uz = R[2]!;
  const jx = ox + R[3]! * rise + R[6]! * fwd;
  const jy = oy + R[4]! * rise + R[7]! * fwd;
  const jz = oz + R[5]! * rise + R[8]! * fwd;
  for (let s = 0; s < 2; s++) {
    const o = S * (s ? -SHOULDER[0] : SHOULDER[0]);
    const h = HAND + s * 3;
    const px = x + p[h]! * cy + p[h + 2]! * sy;
    const py = p[h + 1]!;
    const pz = z - p[h]! * sy + p[h + 2]! * cy;
    let ax = jx + ux * o;
    let ay = jy + uy * o;
    let az = jz + uz * o;
    // The shoulder goes along with a hand that reaches far.
    const far = Math.hypot(px - ax, py - ay, pz - az);
    const give = (S * 0.055 * Math.min(1, Math.max(0, far / (S * 0.62) - 0.35) / 0.65)) / (far || 1);
    ax += (px - ax) * give;
    ay += (py - ay) * give;
    az += (pz - az) * give;
    const sign = s ? -1 : 1;
    const flare = p[FLARE + s]!;
    const out = sign * (0.55 + 1.2 * flare);
    const down = -0.7 + 0.75 * flare;
    const back = -0.45 + 0.3 * flare;
    const ex = out * cy + back * sy;
    const ez = -out * sy + back * cy;
    const upper = bones[base + UPPER_ARM + s]!;
    const fore = bones[base + FOREARM + s]!;
    // First as if the hand went straight on from the forearm, then to the wrist it really needs.
    bend(upper, fore, ax, ay, az, px, py, pz, S * ARM[0], S * (ARM[1] + ARM[2]), ex, down, ez, 1);
    const g = GRASP + s * 6;
    const gx = p[g]! * cy + p[g + 2]! * sy;
    const gz = -p[g]! * sy + p[g + 2]! * cy;
    const free = Math.max(0, 1 - Math.hypot(p[g]!, p[g + 1]!, p[g + 2]!)) / S;
    let dx = gx - fore[4]! * free;
    let dy = p[g + 1]! - fore[5]! * free;
    let dz = gz - fore[6]! * free;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;
    const loose = Math.max(0, 1 - Math.hypot(p[g + 3]!, p[g + 4]!, p[g + 5]!)) / S;
    let mx = -sign * (p[g + 3]! * cy + p[g + 5]! * sy) + fore[0]! * loose;
    let my = -sign * p[g + 4]! + fore[1]! * loose;
    let mz = -sign * (-p[g + 3]! * sy + p[g + 5]! * cy) + fore[2]! * loose;
    const dot = mx * dx + my * dy + mz * dz;
    mx -= dot * dx; my -= dot * dy; mz -= dot * dz;
    const ml = Math.hypot(mx, my, mz) || 1;
    mx /= ml; my /= ml; mz /= ml;
    const reach = S * ARM[2];
    const wx = px - dx * reach;
    const wy = py - dy * reach;
    const wz = pz - dz * reach;
    bend(upper, fore, ax, ay, az, wx, wy, wz, S * ARM[0], S * ARM[1], ex, down, ez, 1);
    between(bones[base + SHOULDER_MID + s]!, chest, upper, 0.12 * sign * ux, 0.12 * sign * uy, 0.12 * sign * uz);
    between(bones[base + ELBOW_MID + s]!, upper, fore, 0, 0, 0);
    // From where the forearm really ends, in case it does not get that far.
    const qx = fore[12]! - fore[4]! * ARM[1];
    const qy = fore[13]! - fore[5]! * ARM[1];
    const qz = fore[14]! - fore[6]! * ARM[1];
    frame(bones[base + PALM + s]!, qx, qy, qz, mx, my, mz, -dx, -dy, -dz);
    // The fingers close towards the palm, joint by joint.
    const closed = p[CLOSED + s]!;
    let kx = qx + dx * S * KNUCKLE;
    let ky = qy + dy * S * KNUCKLE;
    let kz = qz + dz * S * KNUCKLE;
    finger(bones[base + FINGERS + s]!, kx, ky, kz, mx, my, mz, dx, dy, dz, sign, 0.15 + 1.15 * closed);
    const mid = bones[base + FINGERS + s]!;
    kx -= mid[4]! * MIDDLE;
    ky -= mid[5]! * MIDDLE;
    kz -= mid[6]! * MIDDLE;
    finger(bones[base + TIPS + s]!, kx, ky, kz, mx, my, mz, dx, dy, dz, sign, 0.3 + 2.25 * closed);
  }
  basis(yaw + p[LOOK]!, p[LOOK + 1]!, 0);
  put(bones[base + HEAD]!, nx, ny, nz);
}

/** Part of the fingers, turned by `a` from the direction `d` of the hand towards its palm, which looks against `m` for a left hand. */
function finger(bone: number[], x: number, y: number, z: number, mx: number, my: number, mz: number, dx: number, dy: number, dz: number, sign: number, a: number): void {
  const c = Math.cos(a);
  const s = Math.sin(a) * sign;
  frame(bone, x, y, z, mx * c + dx * s, my * c + dy * s, mz * c + dz * s, -dx * c + mx * s, -dy * c + my * s, -dz * c + mz * s);
}
