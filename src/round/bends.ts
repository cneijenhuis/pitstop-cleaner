/*
 * The turns at both ends of the pit lane, both to the right for who drives through them. Everything near the lane is
 * planned as if it went straight on, along z, and is then laid around the bend: ground, walls and the car's way alike.
 * Pure.
 */

export interface Bend {
  /** 1: beyond the south end (+z), -1: beyond the north end. */
  readonly way: 1 | -1;
  /** Distance of its beginning from our box along the lane (m). */
  readonly from: number;
  /** Radius at x = 0 (m), reached softly over `ramp` metres. */
  readonly radius: number;
  readonly ramp: number;
  /** It goes straight on once it has turned by this (rad). */
  readonly until: number;
}

/** The pit entry; the very wide turn after the exit, which lane and track share; and where the track comes onto the straight. */
export const ENTRY: Bend = { way: 1, from: 104, radius: 60, ramp: 14, until: 0.95 };
export const EXIT: Bend = { way: -1, from: 45, radius: 300, ramp: 15, until: 2 };
export const CORNER: Bend = { way: 1, from: 192, radius: 46, ramp: 12, until: 1.45 };

/** A place on the middle line: where it is, how far the line has turned, and how fast it turns there (1/m). */
export interface BendPoint {
  x: number;
  z: number;
  angle: number;
  turn: number;
}
export const bendPoint = (): BendPoint => ({ x: 0, z: 0, angle: 0, turn: 0 });

const STEP = 0.5;
const LONGEST = 420;
const lines = new Map<Bend, Float64Array>();

/** Angle and curvature `s` metres into a bend. */
function angleAt({ radius, ramp, until }: Bend, s: number, out: BendPoint): void {
  const angle = s < ramp ? (s * s) / (2 * ramp * radius) : (s - ramp / 2) / radius;
  out.angle = Math.min(until, angle);
  out.turn = angle < until ? Math.min(1, s / ramp) / radius : 0;
}

/** The middle line added up from small steps, once per bend: across and along. */
function lineOf(bend: Bend): Float64Array {
  let line = lines.get(bend);
  if (line) return line;
  const n = LONGEST / STEP;
  line = new Float64Array(2 * (n + 1));
  const p = bendPoint();
  for (let k = 1; k <= n; k++) {
    angleAt(bend, (k - 0.5) * STEP, p);
    line[2 * k] = line[2 * k - 2]! + STEP * Math.sin(p.angle);
    line[2 * k + 1] = line[2 * k - 1]! + STEP * Math.cos(p.angle);
  }
  lines.set(bend, line);
  return line;
}

/** The middle line `s` metres into a bend (0 or more). Allocates nothing. */
export function middleAt(bend: Bend, s: number, out: BendPoint): BendPoint {
  const line = lineOf(bend);
  const at = Math.min(LONGEST / STEP - 1, Math.floor(s / STEP));
  const k = s / STEP - at;
  angleAt(bend, s, out);
  out.x = line[2 * at]! + (line[2 * at + 2]! - line[2 * at]!) * k;
  out.z = bend.way * (bend.from + line[2 * at + 1]! + (line[2 * at + 3]! - line[2 * at + 1]!) * k);
  return out;
}

const point = bendPoint();
/** Lays (x, z), planned on a straight lane, around the bend. */
export function around(bend: Bend, x: number, z: number): readonly [x: number, z: number] {
  const s = bend.way * z - bend.from;
  if (s <= 0) return [x, z];
  middleAt(bend, s, point);
  return [point.x + x * Math.cos(point.angle), point.z - bend.way * x * Math.sin(point.angle)];
}
