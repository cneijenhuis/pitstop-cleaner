import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { setBone } from './bones.ts';

/*
 * A crew member: helmet with visor, balaclava, race suit in the team's colours, gloves and boots. The body is
 * built standing upright with hanging arms, facing +z, left side at +x, and follows 11 bones. `poseBody` bends
 * it: the hands and feet are told where to be, elbows and knees follow.
 */

const SUIT = 0x12858d;
const SUIT_DARK = 0x263036;
const YELLOW = 0xf0b020;
const WHITE = 0xe4e2da;
const TEAL = 0x0fa3a8;
const VISOR = 0x0c1418;
const GLINT = 0x5f8794;
const GLOVE = 0x3a4247;
const BOOT = 0x15191b;

/** Bones of a body. The arms and legs come in pairs: left, right. */
const PELVIS = 0;
const CHEST = 1;
const HEAD = 2;
const UPPER_ARM = 3;
const FOREARM = 5;
const THIGH = 7;
const SHIN = 9;
const FOOT = 11;
export const BODY_BONES = 13;

type V3 = [number, number, number];
const HIP_Y = 0.95;
const WAIST_Y = 1.1;
const NECK_Y = 1.5;
const SHOULDER: V3 = [0.195, 1.42, -0.01];
const ARM = [0.29, 0.33] as const; // the lower part to the middle of the palm
const HIP_X = 0.095;
const LEG = [0.44, 0.42] as const;
const ELBOW_Y = SHOULDER[1] - ARM[0];
const KNEE_Y = HIP_Y - LEG[0];
const ANKLE_Y = KNEE_Y - LEG[1];

/** Where the bones lie in the body as built. */
export const BODY_ORIGINS: readonly V3[] = [
  [0, HIP_Y, 0], [0, WAIST_Y, 0], [0, NECK_Y, 0],
  SHOULDER, [-SHOULDER[0], SHOULDER[1], SHOULDER[2]],
  [SHOULDER[0], ELBOW_Y, SHOULDER[2]], [-SHOULDER[0], ELBOW_Y, SHOULDER[2]],
  [HIP_X, HIP_Y, 0], [-HIP_X, HIP_Y, 0], [HIP_X, KNEE_Y, 0], [-HIP_X, KNEE_Y, 0], [HIP_X, ANKLE_Y, 0], [-HIP_X, ANKLE_Y, 0],
];

/** A horizontal ring: height, half width and depth, middle, and how far it already follows the second bone. */
interface Ring {
  y: number;
  rx: number;
  rz: number;
  x?: number;
  z?: number;
  w?: number;
}

/** Body parts are stacks of rings from top to bottom, closed at both ends. */
function stack(rings: Ring[], bones: [number, number], seg: number, paint: (ring: number, angle: number) => number, n = 2.3): BufferGeometry {
  const closed = [{ ...rings[0]!, rx: 0, rz: 0 }, ...rings, { ...rings.at(-1)!, rx: 0, rz: 0 }];
  const pos: number[] = [];
  for (const { y, rx, rz, x = 0, z = 0 } of closed) {
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2; // 0 in front, a quarter turn to the left side
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const r = (Math.abs(s) ** n + Math.abs(c) ** n) ** (-1 / n);
      pos.push(x + rx * s * r, y, z + rz * c * r);
    }
  }
  const faces: { ids: [number, number, number]; hex: number }[] = [];
  for (let i = 0; i < closed.length - 1; i++) {
    for (let k = 0; k < seg; k++) {
      const [a, b] = [i * seg + k, i * seg + ((k + 1) % seg)];
      const hex = paint(Math.min(rings.length - 2, Math.max(0, i - 1)), ((k + 0.5) / seg) * Math.PI * 2);
      if (i > 0) faces.push({ ids: [a, a + seg, b], hex });
      if (i < closed.length - 2) faces.push({ ids: [b, a + seg, b + seg], hex });
    }
  }
  const smooth = new BufferGeometry();
  smooth.setAttribute('position', new Float32BufferAttribute(pos, 3));
  smooth.setIndex(faces.flatMap((f) => f.ids));
  smooth.computeVertexNormals();
  const normal = smooth.getAttribute('normal');
  // Corners are shared within a colour only, so that colours meet at a sharp line.
  const out = { p: [] as number[], n: [] as number[], c: [] as number[], si: [] as number[], sw: [] as number[], idx: [] as number[] };
  const seen = new Map<string, number>();
  const col = new Color();
  for (const { ids, hex } of faces) {
    for (const id of ids) {
      const key = `${id}/${hex}`;
      let at = seen.get(key);
      if (at === undefined) {
        at = out.p.length / 3;
        seen.set(key, at);
        out.p.push(...pos.slice(id * 3, id * 3 + 3));
        out.n.push(normal.getX(id), normal.getY(id), normal.getZ(id));
        col.set(hex);
        out.c.push(col.r, col.g, col.b);
        const w = closed[Math.floor(id / seg)]!.w ?? 0;
        out.si.push(bones[0], bones[1], 0, 0);
        out.sw.push(1 - w, w, 0, 0);
      }
      out.idx.push(at);
    }
  }
  return rigged(out.p, out.n, out.c, out.si, out.sw, out.idx);
}

function rigged(p: number[], n: number[], c: number[], si: number[], sw: number[], idx: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new Float32BufferAttribute(n, 3));
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(si), 4));
  g.setAttribute('skinWeight', new Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  return g;
}

/** Lets a finished part follow one bone. */
export function onBone(g: BufferGeometry, bone: number): BufferGeometry {
  const count = g.getAttribute('position').count;
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    si[i * 4] = bone;
    sw[i * 4] = 1;
  }
  g.setAttribute('skinIndex', new BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new BufferAttribute(sw, 4));
  if (!g.index) g.setIndex(Array.from({ length: count }, (_, i) => i));
  return g;
}

/** Angle from the front, 0 to half a turn. */
const off = (a: number) => Math.min(a, Math.PI * 2 - a);

/** The body, its bones counted from `base`. */
export function bodyGeometry(base: number): BufferGeometry[] {
  const b = (i: number, j = i): [number, number] => [base + i, base + j];
  const parts: BufferGeometry[] = [
    // Torso with a belt, dark flanks and a yellow line across the chest.
    stack([
      { y: 1.53, rx: 0.062, rz: 0.066, w: 1 }, { y: 1.49, rx: 0.08, rz: 0.076, w: 1 }, { y: 1.465, rx: 0.15, rz: 0.092, z: -0.01, w: 1 },
      { y: 1.41, rx: 0.196, rz: 0.115, z: -0.008, w: 1 }, { y: 1.34, rx: 0.198, rz: 0.13, w: 1 }, { y: 1.31, rx: 0.194, rz: 0.132, w: 1 }, { y: 1.2, rx: 0.172, rz: 0.122, w: 1 },
      { y: 1.1, rx: 0.158, rz: 0.114, w: 0.55 }, { y: 1.045, rx: 0.16, rz: 0.116, w: 0.2 }, { y: 1.0, rx: 0.164, rz: 0.12 }, { y: 0.92, rx: 0.172, rz: 0.128 }, { y: 0.85, rx: 0.135, rz: 0.11 },
    ], b(PELVIS, CHEST), 14, (i, a) => {
      if (i === 4) return YELLOW;
      if (i === 8) return SUIT_DARK;
      return i > 0 && i < 8 && Math.abs(off(a) - Math.PI / 2) < 0.45 ? SUIT_DARK : SUIT;
    }),
    // Helmet over a dark balaclava.
    stack([{ y: 1.6, rx: 0.068, rz: 0.075 }, { y: 1.52, rx: 0.06, rz: 0.068 }, { y: 1.44, rx: 0.058, rz: 0.064 }], b(HEAD), 10, () => SUIT_DARK),
    stack([
      { y: 1.797, rx: 0.041, rz: 0.05, z: -0.011 }, { y: 1.782, rx: 0.077, rz: 0.09, z: -0.009 }, { y: 1.748, rx: 0.104, rz: 0.121, z: -0.004 }, { y: 1.707, rx: 0.114, rz: 0.135, z: 0.002 },
      { y: 1.692, rx: 0.116, rz: 0.138, z: 0.003 }, { y: 1.635, rx: 0.115, rz: 0.14, z: 0.005 }, { y: 1.617, rx: 0.112, rz: 0.139, z: 0.009 }, { y: 1.572, rx: 0.101, rz: 0.133, z: 0.013 }, { y: 1.545, rx: 0.083, rz: 0.108, z: 0.011 },
    ], b(HEAD), 20, (i, a) => {
      const front = off(a) < 1.27;
      if (front && i === 3) return GLINT;
      if (front && (i === 4 || i === 5)) return VISOR;
      if (i >= 6) return TEAL;
      return i < 4 && off(a) > 1.27 && (a < Math.PI ? a : a - Math.PI) > 1.88 && off(a) < 2.6 ? WHITE : i < 3 && Math.min(off(a), Math.PI - off(a)) < 0.33 ? TEAL : WHITE;
    }),
  ];
  for (const [side, s] of [[0, 1], [1, -1]] as const) {
    const [ax, az] = [s * SHOULDER[0], SHOULDER[2]];
    const arm = (y: number, rx: number, rz: number, w = 0): Ring => ({ y, rx, rz, x: ax, z: az, w });
    const [E, W] = [ELBOW_Y, ELBOW_Y - 0.245];
    parts.push(
      stack([
        arm(1.475, 0.036, 0.04), arm(1.45, 0.062, 0.066), arm(1.39, 0.07, 0.072), arm(1.31, 0.064, 0.066), arm(1.28, 0.062, 0.064), arm(1.2, 0.057, 0.06),
        arm(E + 0.03, 0.054, 0.058, 0.2), arm(E, 0.053, 0.058, 0.5), arm(E - 0.03, 0.053, 0.056, 0.8), arm(E - 0.09, 0.052, 0.054, 1), arm(W + 0.03, 0.042, 0.043, 1), arm(W, 0.041, 0.042, 1),
      ], b(UPPER_ARM + side, FOREARM + side), 9, (i, a) => (i === 3 ? YELLOW : i >= 5 && i < 9 && off(a) > 1.9 ? SUIT_DARK : SUIT)),
      // Glove: cuff and a loosely closed hand with its thumb.
      stack([
        arm(W + 0.022, 0.047, 0.048), arm(W - 0.018, 0.04, 0.043), arm(W - 0.035, 0.03, 0.042), arm(W - 0.075, 0.034, 0.053), arm(W - 0.11, 0.036, 0.054), arm(W - 0.145, 0.03, 0.044), arm(W - 0.16, 0.018, 0.03),
      ], b(FOREARM + side), 9, (i) => (i < 1 ? YELLOW : GLOVE)),
      stack([{ y: W - 0.05, rx: 0.014, rz: 0.018, x: ax - s * 0.016, z: az + 0.045 }, { y: W - 0.09, rx: 0.017, rz: 0.017, x: ax - s * 0.03, z: az + 0.056 }, { y: W - 0.12, rx: 0.012, rz: 0.012, x: ax - s * 0.036, z: az + 0.048 }], b(FOREARM + side), 6, () => GLOVE),
    );
    const lx = s * HIP_X;
    const leg = (y: number, rx: number, rz: number, w = 0, z = 0): Ring => ({ y, rx, rz, x: lx, z, w });
    parts.push(
      stack([
        leg(0.985, 0.06, 0.08), leg(0.93, 0.086, 0.106), leg(0.83, 0.088, 0.1), leg(0.68, 0.078, 0.086), leg(KNEE_Y + 0.05, 0.067, 0.075, 0.15), leg(KNEE_Y, 0.064, 0.074, 0.5, 0.004),
        leg(KNEE_Y - 0.05, 0.062, 0.068, 0.85), leg(0.38, 0.063, 0.068, 1, -0.006), leg(0.25, 0.055, 0.06, 1, -0.004), leg(0.13, 0.05, 0.054, 1),
      ], b(THIGH + side, SHIN + side), 10, (i, a) => {
        if ((i === 4 || i === 5) && off(a) < 1.3) return SUIT_DARK; // knee pads
        return (s > 0 ? Math.abs(a - Math.PI / 2) : Math.abs(a - 1.5 * Math.PI)) < 0.35 ? YELLOW : SUIT;
      }),
      stack([
        leg(0.17, 0.05, 0.055, 0), leg(0.11, 0.05, 0.062, 0, 0.004), leg(0.075, 0.05, 0.098, 0, 0.04), leg(0.045, 0.052, 0.128, 0, 0.062), leg(0.02, 0.054, 0.135, 0, 0.064), leg(0, 0.052, 0.13, 0, 0.064),
      ], b(FOOT + side), 10, (i) => (i === 4 ? WHITE : BOOT), 2.6),
    );
  }
  return parts;
}

// ---------------------------------------------------------------------------------------------------

/** Channels of a pose, in the figure's own frame: on the ground below it, facing +z, left at +x (metres, rad). */
export const HIP = 0; // x, y, z
export const LEAN = 3; // of the chest, forward
export const TWIST = 4; // of the chest, to the left
export const LOOK = 5; // heading of the head to the left, against the figure's own; then downwards
export const HAND = 7; // x, y, z of the left and of the right palm
export const STEP = 13; // x, y, z of the left ankle and its tilt onto the toes, then of the right one
export const SIDE = 21; // which way the lean goes: 0 forward, positive to the left
export const CHANNELS = 22;

/** Rotation columns that `basis` and `limb` leave behind. */
const R = new Float64Array(9);

/** Frame turned by `yaw`, then `pitch` forward, then `turn` about its own upright axis. */
function basis(yaw: number, pitch: number, turn: number): void {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const st = Math.sin(turn);
  const ct = Math.cos(turn);
  R[3] = sy * sp; R[4] = cp; R[5] = cy * sp;
  const ax = cy;
  const az = -sy;
  const bx = sy * cp;
  const by = -sp;
  const bz = cy * cp;
  R[0] = ax * ct - bx * st; R[1] = -by * st; R[2] = az * ct - bz * st;
  R[6] = ax * st + bx * ct; R[7] = by * ct; R[8] = az * st + bz * ct;
}

const put = (m: number[], x: number, y: number, z: number) => setBone(m, x, y, z, R[0]!, R[1]!, R[2]!, R[3]!, R[4]!, R[5]!, R[6]!, R[7]!, R[8]!);

/** Bone from its joint towards (x, y, z), with its hinge along `h`. */
function along(m: number[], jx: number, jy: number, jz: number, x: number, y: number, z: number, hx: number, hy: number, hz: number): void {
  const l = Math.hypot(jx - x, jy - y, jz - z) || 1;
  const ux = (jx - x) / l;
  const uy = (jy - y) / l;
  const uz = (jz - z) / l;
  setBone(m, jx, jy, jz, hx, hy, hz, ux, uy, uz, hy * uz - hz * uy, hz * ux - hx * uz, hx * uy - hy * ux);
}

/** Upper and lower bone from joint `a` to `b`; the middle joint gives way towards (px, py, pz). `flip`: a knee. */
function bend(upper: number[], lower: number[], ax: number, ay: number, az: number, bx: number, by: number, bz: number, l1: number, l2: number, px: number, py: number, pz: number, flip: 1 | -1): void {
  let dx = bx - ax;
  let dy = by - ay;
  let dz = bz - az;
  const real = Math.hypot(dx, dy, dz) || 1e-6;
  dx /= real; dy /= real; dz /= real;
  const d = Math.min(real, (l1 + l2) * 0.998);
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

/** Turns a pose over: left becomes right. */
export function mirrorPose(p: Float64Array): void {
  for (const c of [HIP, TWIST, LOOK, SIDE]) p[c] = -p[c]!;
  for (const [left, right, n] of [[HAND, HAND + 3, 3], [STEP, STEP + 4, 4]] as const) {
    for (let k = 0; k < n; k++) {
      const v = p[left + k]!;
      p[left + k] = k ? p[right + k]! : -p[right + k]!;
      p[right + k] = k ? v : -v;
    }
  }
}

/** Bends the body with bones from `base` into a pose at (x, z) with heading `yaw`. */
export function poseBody(bones: ArrayLike<number[]>, base: number, p: Float64Array, x: number, z: number, yaw: number): void {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const wx = (lx: number, lz: number) => x + lx * cy + lz * sy;
  const wz = (lx: number, lz: number) => z - lx * sy + lz * cy;
  const hx = wx(p[HIP]!, p[HIP + 2]!);
  const hy = p[HIP + 1]!;
  const hz = wz(p[HIP]!, p[HIP + 2]!);
  const lean = p[LEAN]!;

  const side = p[SIDE]!;
  basis(yaw + side, lean * 0.6, p[TWIST]! * 0.3 - side);
  put(bones[base + PELVIS]!, hx, hy, hz);
  const up = WAIST_Y - HIP_Y;
  const cx = hx + R[3]! * up;
  const cyy = hy + R[4]! * up;
  const cz = hz + R[5]! * up;
  for (let s = 0; s < 2; s++) {
    const o = s ? -HIP_X : HIP_X;
    const f = STEP + s * 4;
    const fx = wx(p[f]!, p[f + 2]!);
    const fy = p[f + 1]!;
    const fz = wz(p[f]!, p[f + 2]!);
    // Knees point forward and a little outwards.
    const out = s ? -0.22 : 0.22;
    bend(bones[base + THIGH + s]!, bones[base + SHIN + s]!, hx + R[0]! * o, hy + R[1]! * o, hz + R[2]! * o, fx, fy, fz, LEG[0], LEG[1], out * cy + sy, -0.25, -out * sy + cy, -1);
  }
  for (let s = 0; s < 2; s++) {
    const f = STEP + s * 4;
    basis(yaw + (s ? -0.18 : 0.18), p[f + 3]!, 0);
    put(bones[base + FOOT + s]!, wx(p[f]!, p[f + 2]!), p[f + 1]!, wz(p[f]!, p[f + 2]!));
  }

  basis(yaw + side, lean, p[TWIST]! - side);
  put(bones[base + CHEST]!, cx, cyy, cz);
  const rise = SHOULDER[1] - WAIST_Y;
  const fwd = SHOULDER[2];
  for (let s = 0; s < 2; s++) {
    const o = s ? -SHOULDER[0] : SHOULDER[0];
    const h = HAND + s * 3;
    const out = s ? -0.55 : 0.55;
    bend(
      bones[base + UPPER_ARM + s]!, bones[base + FOREARM + s]!,
      cx + R[0]! * o + R[3]! * rise + R[6]! * fwd, cyy + R[1]! * o + R[4]! * rise + R[7]! * fwd, cz + R[2]! * o + R[5]! * rise + R[8]! * fwd,
      wx(p[h]!, p[h + 2]!), p[h + 1]!, wz(p[h]!, p[h + 2]!),
      ARM[0], ARM[1], out * cy - 0.45 * sy, -0.7, -out * sy - 0.45 * cy, 1,
    );
  }
  const neck = NECK_Y - WAIST_Y;
  const nx = cx + R[3]! * neck;
  const ny = cyy + R[4]! * neck;
  const nz = cz + R[5]! * neck;
  basis(yaw + p[LOOK]!, p[LOOK + 1]!, 0);
  put(bones[base + HEAD]!, nx, ny, nz);
}
