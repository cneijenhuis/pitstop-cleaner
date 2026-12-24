import { HAND, HIP, LEAN, STEP, STEP_SIZE, TWIST } from './crew-body.ts';

/*
 * Walking. A walk is planned once: a smooth way through some points, and where each foot is set down on it. A foot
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
  /** Keeps facing as at its ends instead of turning to where it goes. */
  sideways: boolean;
  feet: readonly [readonly Plant[], readonly Plant[]];
  /** Which foot goes first, 1 left, -1 right. */
  first: 1 | -1;
}

const GRAIN = 0.05;
/** Seconds to get going, to stop, and to turn at either end. */
const START = 0.45;
const STOP = 0.5;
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

/** Plans a walk from one stance to another in `time` seconds. `feet`: where both feet are at either end, left and right. */
export function planWalk(from: Spot, to: Spot, via: readonly (readonly [number, number])[], time: number, ends: readonly [readonly [Spot, Spot], readonly [Spot, Spot]], sideways = false): Walk {
  const way = smoothWay([[from.x, from.z], ...via, [to.x, to.z]]);
  let length = 0;
  for (let i = 3; i < way.length; i += 3) length += Math.hypot(way[i]! - way[i - 3]!, way[i + 1]! - way[i - 2]!);
  const steps = Math.max(2, Math.round(length / (sideways ? 0.42 : 0.68)));
  const stride = length / steps;
  // The foot on the side he goes to starts.
  const out = way[3]! - way[0]!;
  const forth = way[4]! - way[1]!;
  const first = out * Math.cos(from.yaw) - forth * Math.sin(from.yaw) >= 0 ? 1 : -1;
  const feet: [Plant[], Plant[]] = [[], []];
  const w: Walk = { time, length, stride, way, from, to, sideways, feet, first };
  const here = { x: 0, z: 0, yaw: 0 };
  for (const side of [0, 1] as const) {
    const own = (side ? -1 : 1) === first ? 1 : 2;
    const list = feet[side];
    list.push({ ...ends[0][side], down: -9, off: own === 1 ? 0 : when(w, 0.68 * stride) });
    for (let k = own; k < steps; k += 2) {
      const down = when(w, (k - 0.42) * stride);
      walkRoot(w, when(w, k * stride), here);
      const wide = (side ? -1 : 1) * (sideways ? 0.15 : 0.085);
      list.push({ x: here.x + wide * Math.cos(here.yaw), z: here.z - wide * Math.sin(here.yaw), yaw: here.yaw + (side ? -0.1 : 0.1), down, off: when(w, (k + 0.68) * stride) });
    }
  }
  // The last step of either foot: one after the other, the later one when he has arrived.
  const early = feet[0].at(-1)!.off <= feet[1].at(-1)!.off ? 0 : 1;
  const late = early ? 0 : 1;
  const [a, b] = [feet[early].at(-1)!, feet[late].at(-1)!];
  const down = Math.max(a.off + 0.18, Math.min((a.off + time) / 2, b.off));
  b.off = Math.max(b.off, down);
  feet[early].push({ ...ends[1][early], down, off: 1e9 });
  feet[late].push({ ...ends[1][late], down: Math.max(time, b.off + 0.1), off: 1e9 });
  return w;
}

/**
 * Writes the legs of a walk into the channels of a pose, `t` seconds into it, for a figure as large as `large` that is
 * at `root` already; and what the body does with each step, `swing` of the way: 1 with free arms.
 */
export function walkBody(w: Walk, t: number, root: Spot, large: number, p: Float64Array, swing: number): void {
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
    const x = a.x + (b.x - a.x) * go - root.x;
    const z = a.z + (b.z - a.z) * go - root.z;
    const f = STEP + side * STEP_SIZE;
    p[f] = (x * c - z * s) / large;
    p[f + 1] = (u > 0 && u < 1 ? 0.075 * far * Math.sin(Math.PI * u) + 0.02 * Math.sin(Math.PI * u) : 0) + 0.13 * Math.sin(heel);
    p[f + 2] = (x * s + z * c) / large;
    p[f + 3] = peel - heel;
    p[f + 4] = sign * (a.yaw + (near(b.yaw, a.yaw) - a.yaw) * go - near(root.yaw, a.yaw));
  }
  // The weight goes over the standing foot, the hip rises over it, and the shoulders turn against the legs.
  const speed = Math.min(1, t / 0.4, (w.time - t) / 0.4);
  if (speed <= 0) return;
  const x = gone(w, t) / w.stride;
  const over = Math.cos(Math.PI * (x - 1.12)) * w.first;
  p[HIP] = p[HIP]! + 0.03 * speed * over;
  p[HIP + 1] = p[HIP + 1]! - speed * (0.02 - 0.016 * Math.cos(2 * Math.PI * (x - 0.12)));
  p[LEAN] = p[LEAN]! + speed * 0.012 * Math.sin(2 * Math.PI * x);
  const forth = Math.cos(Math.PI * (x - 0.62)) * w.first;
  p[TWIST] = p[TWIST]! + speed * 0.09 * forth * (w.sideways ? 0 : 1);
  if (swing > 0) for (const [k, sign] of [[0, -1], [1, 1]] as const) p[HAND + k * 3 + 2] = p[HAND + k * 3 + 2]! + sign * swing * speed * 0.2 * forth;
}
