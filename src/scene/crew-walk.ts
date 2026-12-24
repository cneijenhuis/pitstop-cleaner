import { HAND, HIP, LEAN, SIDE, STEP, STEP_SIZE, TWIST } from './crew-body.ts';

/*
 * Walking and jogging. A way is planned once: a smooth way through some points, and where each foot is set down on it. A foot
 * then stands where it was set down until it lifts off for its next step, so nothing slides. Pure.
 */

export interface Spot {
  x: number;
  z: number;
  yaw: number;
}
/** One foot, set down at a place from `down` until `off` (s of the walk). */
interface Plant extends Spot {
  down: number;
  off: number;
}
export interface Walk {
  time: number;
  length: number;
  /** Metres from one foot to the next. */
  stride: number;
  /** The way, every `GRAIN` metres: x, z, heading. */
  way: Float64Array;
  from: Spot;
  to: Spot;
  /** At a jog: both feet are off the ground for a moment in each stride. */
  jog: boolean;
  /** With long strides, or with short ones, which keep the knees below a wheel in the hands. */
  free: boolean;
  /** Keeps facing as at its ends instead of turning to where it goes. */
  sideways: boolean;
  feet: readonly [readonly Plant[], readonly Plant[]];
  /** Which foot goes first, 1 left, -1 right. */
  first: 1 | -1;
}

const GRAIN = 0.05;
/** Seconds to get going and to stop. */
const START = 0.45;
const STOP = 0.5;
/** A foot is on the ground from so much of a step before the hip is over it until so much after. */
const WALKED = [0.42, 0.68] as const;
const JOGGED = [0.3, 0.47] as const;
/** Length of a step, walking, sideways, and at a jog, if the way is long enough for it (m). */
const STRIDE = 0.68;
const ASIDE = 0.42;
/** How far a jogging body leans into a curve at most (rad). */
const BANK = 0.2;
const eased = (k: number) => k * k * (3 - 2 * k);
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** `a` turned by whole turns until it is close to `b`. */
export const near = (a: number, b: number): number => a - Math.round((a - b) / (2 * Math.PI)) * 2 * Math.PI;

/** Rounds the corners of a line and divides it evenly. */
function smoothWay(points: readonly (readonly [number, number])[]): Float64Array {
  let line = points.map((p) => [...p] as [number, number]);
  for (let n = 0; n < 4; n++) {
    const next: [number, number][] = [line[0]!];
    for (let i = 0; i < line.length - 1; i++) {
      const [[ax, az], [bx, bz]] = [line[i]!, line[i + 1]!];
      next.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
    }
    next.push(line.at(-1)!);
    line = next;
  }
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  const count = Math.max(2, Math.ceil(at.at(-1)! / GRAIN));
  const way = new Float64Array((count + 1) * 3);
  let k = 0;
  for (let n = 0; n <= count; n++) {
    const s = (at.at(-1)! * n) / count;
    while (k < line.length - 2 && at[k + 1]! < s) k++;
    const u = clamp((s - at[k]!) / (at[k + 1]! - at[k]! || 1));
    way[n * 3] = line[k]![0] + (line[k + 1]![0] - line[k]![0]) * u;
    way[n * 3 + 1] = line[k]![1] + (line[k + 1]![1] - line[k]![1]) * u;
  }
  // Heading over half a metre, so that nobody turns on the spot at a corner.
  for (let n = 0; n <= count; n++) {
    const [a, b] = [Math.max(0, n - 5) * 3, Math.min(count, n + 5) * 3];
    const h = Math.atan2(way[b]! - way[a]!, way[b + 1]! - way[a + 1]!);
    way[n * 3 + 2] = n ? near(h, way[n * 3 - 1]!) : h;
  }
  return way;
}

/** How far along its way a walk is after `t` seconds. */
function gone(w: Walk, t: number): number {
  const [a, b] = [Math.min(START, w.time * 0.45), Math.min(STOP, w.time * 0.5)];
  const v = w.length / (w.time - a / 2 - b / 2);
  if (t <= 0) return 0;
  if (t >= w.time) return w.length;
  if (t < a) return (v * t * t) / (2 * a);
  if (t < w.time - b) return v * (t - a / 2);
  return w.length - (v * (w.time - t) ** 2) / (2 * b);
}
function when(w: Walk, s: number): number {
  let [low, high] = [0, w.time];
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (gone(w, mid) < s) low = mid;
    else high = mid;
  }
  return high;
}

/** Where somebody is after `t` seconds of a walk, into `out`. */
export function walkRoot(w: Walk, t: number, out: Spot): void {
  const n = w.way.length / 3 - 1;
  const at = (gone(w, t) / w.length) * n;
  const i = Math.min(n - 1, Math.floor(at));
  const u = at - i;
  const mix = (c: number) => w.way[i * 3 + c]! + (w.way[i * 3 + 3 + c]! - w.way[i * 3 + c]!) * u;
  out.x = mix(0);
  out.z = mix(1);
  if (w.sideways) {
    out.yaw = w.from.yaw + (near(w.to.yaw, w.from.yaw) - w.from.yaw) * eased(clamp(t / w.time));
    return;
  }
  // From how he stood to where he goes, and at the end to how he will stand.
  const turn = Math.min(0.62, w.time * 0.5);
  const shift = near(w.way[2]!, w.from.yaw) - w.way[2]!;
  const ahead = mix(2) + shift;
  const yaw = w.from.yaw + (ahead - w.from.yaw) * eased(clamp(t / turn));
  const last = near(w.to.yaw, w.way[n * 3 + 2]! + shift);
  out.yaw = yaw + (last - yaw) * eased(clamp((t - w.time + turn) / turn));
}

/** Plans a walk from one stance to another in `time` seconds. `feet`: where both feet are at either end, left and right. `long`: length of the steps of a jog, or 0 to walk. */
export function planWalk(from: Spot, to: Spot, via: readonly (readonly [number, number])[], time: number, ends: readonly [readonly [Spot, Spot], readonly [Spot, Spot]], sideways = false, long = 0): Walk {
  const way = smoothWay([[from.x, from.z], ...via, [to.x, to.z]]);
  let length = 0;
  for (let i = 3; i < way.length; i += 3) length += Math.hypot(way[i]! - way[i - 3]!, way[i + 1]! - way[i - 2]!);
  const steps = Math.max(2, Math.round(length / (long || (sideways ? ASIDE : STRIDE))));
  const stride = length / steps;
  // The foot on the side he goes to starts.
  const out = way[3]! - way[0]!;
  const forth = way[4]! - way[1]!;
  const first = out * Math.cos(from.yaw) - forth * Math.sin(from.yaw) >= 0 ? 1 : -1;
  const feet: [Plant[], Plant[]] = [[], []];
  const w: Walk = { time, length, stride, way, from, to, sideways, jog: long > 0, free: long > 0.9, feet, first };
  const [ahead, behind] = long ? JOGGED : WALKED;
  const here = { x: 0, z: 0, yaw: 0 };
  for (const side of [0, 1] as const) {
    const own = (side ? -1 : 1) === first ? 1 : 2;
    const list = feet[side];
    list.push({ ...ends[0][side], down: -9, off: own === 1 ? 0 : when(w, behind * stride) });
    for (let k = own; k < steps; k += 2) {
      const down = when(w, (k - ahead) * stride);
      walkRoot(w, when(w, k * stride), here);
      const wide = (side ? -1 : 1) * (sideways ? 0.15 : long ? 0.06 : 0.085);
      list.push({ x: here.x + wide * Math.cos(here.yaw), z: here.z - wide * Math.sin(here.yaw), yaw: here.yaw + (side ? -0.1 : 0.1), down, off: when(w, (k + behind) * stride) });
    }
  }
  // The last step of either foot: one after the other, the later one when he has arrived.
  const early = feet[0].at(-1)!.off <= feet[1].at(-1)!.off ? 0 : 1;
  const late = early ? 0 : 1;
  const [a, b] = [feet[early].at(-1)!, feet[late].at(-1)!];
  // At a jog not before he is near enough to set it there.
  let down = Math.max(a.off + 0.18, long ? when(w, length - 0.5) : Math.min((a.off + time) / 2, b.off));
  if (long) for (const { x, z } = ends[1][early]; down < time - 0.25; down += 0.02) {
    walkRoot(w, down, here);
    if (Math.hypot(here.x - x, here.z - z) < 0.6) break;
  }
  b.off = Math.max(b.off, down);
  feet[early].push({ ...ends[1][early], down, off: 1e9 });
  feet[late].push({ ...ends[1][late], down: Math.max(time, b.off + 0.1), off: 1e9 });
  return w;
}

/**
 * Writes the legs of a walk into the channels of a pose, `t` seconds into it, for a figure as large as `large` that is
 * at `root` already; and what the body does with each step, `swing` of the way: 1 with free arms. Returns how far the
 * left shoulder is ahead of the right one, -1 to 1.
 */
export function walkBody(w: Walk, t: number, root: Spot, large: number, p: Float64Array, swing: number): number {
  const s = Math.sin(root.yaw);
  const c = Math.cos(root.yaw);
  for (let side = 0; side < 2; side++) {
    const list = w.feet[side]!;
    let k = 0;
    while (k < list.length - 1 && list[k + 1]!.down <= t) k++;
    const a = list[k]!;
    const b = list[k + 1] ?? a;
    const sign = side ? -1 : 1;
    const u = clamp((t - a.off) / (b.down - a.off || 1));
    // It peels off the ground from the heel, swings low and comes down heel first.
    const go = u * (0.4 + 0.6 * u * (3 - 2 * u));
    const far = Math.min(1, Math.hypot(b.x - a.x, b.z - a.z) / 0.8);
    const peel = far * 0.62 * (u > 0 ? Math.max(0, 1 - u * 1.9) : eased(clamp(1 - (a.off - t) / 0.2)));
    const heel = far * 0.26 * (u > 0.55 ? eased(clamp((u - 0.55) / 0.3)) : 0) + (u === 0 && a.down > 0 ? far * 0.26 * (1 - clamp((t - a.down) / 0.1)) : 0);
    const f = STEP + side * STEP_SIZE;
    // As the pose at either end has the foot, on its toes for instance.
    const own = !w.jog ? 0 : p[f + 3]! * (k === list.length - 1 ? 1 : k === list.length - 2 ? u : k === 0 ? 1 - u : 0);
    if (w.jog) {
      stridden(w, a, b, t, u, far, root, large, p, side);
      p[f + 3] = p[f + 3]! + own;
      continue;
    }
    const x = a.x + (b.x - a.x) * go - root.x;
    const z = a.z + (b.z - a.z) * go - root.z;
    p[f] = (x * c - z * s) / large;
    p[f + 1] = (u > 0 && u < 1 ? 0.075 * far * Math.sin(Math.PI * u) + 0.02 * Math.sin(Math.PI * u) : 0) + 0.13 * Math.sin(heel);
    p[f + 2] = (x * s + z * c) / large;
    p[f + 3] = peel - heel;
    p[f + 4] = sign * (a.yaw + (near(b.yaw, a.yaw) - a.yaw) * go - near(root.yaw, a.yaw));
  }
  // The weight goes over the standing foot, the hip rises over it, and the shoulders turn against the legs.
  const speed = Math.min(1, t / 0.4, (w.time - t) / 0.4);
  if (speed <= 0) return 0;
  const x = gone(w, t) / w.stride;
  if (w.jog) return bounce(w, t, x, speed, p, swing);
  const over = Math.cos(Math.PI * (x - 1.12)) * w.first;
  p[HIP] = p[HIP]! + 0.03 * speed * over;
  p[HIP + 1] = p[HIP + 1]! - speed * (0.02 - 0.016 * Math.cos(2 * Math.PI * (x - 0.12)));
  p[LEAN] = p[LEAN]! + speed * 0.012 * Math.sin(2 * Math.PI * x);
  const forth = Math.cos(Math.PI * (x - 0.62)) * w.first;
  p[TWIST] = p[TWIST]! + speed * 0.09 * forth * (w.sideways ? 0 : 1);
  if (swing > 0) for (const [k, sign] of [[0, -1], [1, 1]] as const) p[HAND + k * 3 + 2] = p[HAND + k * 3 + 2]! + sign * swing * speed * 0.2 * forth;
  return speed * forth;
}

/** One foot of a jog: it kicks up behind as it leaves the ground, comes past under him with a bent knee, and lands nearly flat. */
function stridden(w: Walk, a: Plant, b: Plant, t: number, u: number, far: number, root: Spot, large: number, p: Float64Array, side: number): void {
  const s = Math.sin(root.yaw);
  const c = Math.cos(root.yaw);
  const go = u * (0.3 + 0.7 * u * (3 - 2 * u));
  const x = a.x + (b.x - a.x) * go - root.x;
  const z = a.z + (b.z - a.z) * go - root.z;
  const f = STEP + side * STEP_SIZE;
  const push = 0.95 * Math.min(1, w.stride / 0.8);
  const peel = u > 0 ? push * (1 - eased(clamp((u - 0.3) / 0.6))) : push * eased(clamp(1 - (a.off - t) / 0.17));
  // In a curve it does not cut the corner, but passes under the body.
  const under = w.sideways ? 0 : 0.8 * Math.sin(Math.PI * u);
  p[f] = ((x * c - z * s) / large) * (1 - under) + (side ? -0.08 : 0.08) * under;
  p[f + 1] = far * (w.free ? 0.33 : 0.13) * Math.sin(Math.PI * u) ** 1.2 * (1 - 0.35 * u);
  p[f + 2] = (x * s + z * c) / large;
  p[f + 3] = far * (peel - 0.12 * eased(clamp((u - 0.7) / 0.2)) * (1 - clamp((u - 0.94) / 0.06)));
  p[f + 4] = (side ? -1 : 1) * (a.yaw + (near(b.yaw, a.yaw) - a.yaw) * go - near(root.yaw, a.yaw));
}

/** The body at a jog: lowest over the foot, highest between two steps, leaning where it speeds up or slows down, and into a curve. */
function bounce(w: Walk, t: number, x: number, speed: number, p: Float64Array, swing: number): number {
  // With a wheel against the belly the trunk stays behind it.
  const loose = 0.3 + 0.7 * swing;
  const mid = (JOGGED[1] - JOGGED[0]) / 2;
  p[HIP] = p[HIP]! + 0.012 * speed * Math.cos(Math.PI * (x - 1 - mid)) * w.first;
  p[HIP + 1] = p[HIP + 1]! - speed * (0.045 + 0.028 * Math.cos(2 * Math.PI * (x - mid)));
  const forth = Math.cos(Math.PI * (x - 0.5 - mid)) * w.first;
  p[TWIST] = p[TWIST]! + speed * 0.14 * forth * (w.sideways ? 0 : loose);
  // How fast the heading changes, over half a metre of the way.
  const n = w.way.length / 3 - 1;
  const i = Math.round((gone(w, t) / w.length) * n);
  const [from, to] = [Math.max(0, i - 5), Math.min(n, i + 5)];
  const bend = (near(w.way[to * 3 + 2]!, w.way[from * 3 + 2]!) - w.way[from * 3 + 2]!) / Math.max(0.1, (to - from) * GRAIN);
  const pace = w.length / (w.time - 0.45);
  const bank = w.sideways ? 0 : loose * speed * Math.max(-BANK, Math.min(BANK, (0.35 * bend * pace * pace) / 9.81));
  const forward = w.sideways ? 0 : 0.1 * swing * speed + 0.16 * loose * (1 - clamp(t / 0.5)) * clamp(t / 0.12) - 0.16 * loose * clamp((t - w.time + 0.5) / 0.2) * clamp((w.time - t) / 0.2);
  // Lean has a size and a direction: both are added up. It never quite goes away, or the direction would jump.
  const [ahead, aside] = [p[LEAN]! * Math.cos(p[SIDE]!) + forward, p[LEAN]! * Math.sin(p[SIDE]!) + bank];
  const some = ahead - 0.1;
  const kept = ahead + speed * (0.1 + (some + Math.sqrt(some * some + 0.004)) / 2 - ahead);
  p[LEAN] = Math.hypot(kept, aside);
  p[SIDE] = Math.atan2(aside, kept);
  p[HIP] = p[HIP]! + 0.75 * bank;
  if (swing > 0) for (const [k, side] of [[0, -1], [1, 1]] as const) {
    const go = side * swing * speed * forth;
    p[HAND + k * 3] = p[HAND + k * 3]! - (k ? -1 : 1) * 0.05 * Math.max(0, go);
    p[HAND + k * 3 + 1] = p[HAND + k * 3 + 1]! + 0.08 * go;
    p[HAND + k * 3 + 2] = p[HAND + k * 3 + 2]! + 0.2 * go;
  }
  return speed * forth;
}
