/*
 * The way of the car: from the turn of the pit entry along the driving lane, over the painted band into the box, out
 * again, and into the wide turn after the exit. Its rear axle runs along a line, and the front wheels steer so that
 * nothing slides. The picture and the sound both follow it. Pure.
 */
import { onShape } from '../cars/current.ts';
import { TRACK } from '../sides.ts';
import { riseOf } from '../track/lane.ts';
import type { Lane, Rise } from '../track/lane.ts';
import { LONS } from '../track/lons.ts';
import { bendPoint, middleAt } from './bends.ts';

/** Middle of the lane the car drives in, between the painted band and the dashes (m from the middle of the box). */
export const DRIVING_LANE = 5.4;
/**
 * From the middle of the car back to its rear axle, forward to its front axle, and half the distance of its wheels:
 * those of the LMP2, which serve the Hypercar as well. The GT3 is much shorter between its axles and has its own.
 */
let REAR = 1.63;
let FRONT = -1.375;
let BASE = REAR - FRONT;
let TRACK_X: readonly [number, number] = [0.775, 0.765];
/** The rear axle goes straight for the last metres before the mark and the first ones after it, and turns in this length. */
const STRAIGHT = { before: 2.8, after: 0.9 };
const TURN = { before: 23, after: 24 };

/** Leaving: up to the limit of the pit lane (m/s) in this time (s), and on with it. The picture and the sound share it. */
export const PIT_SPEED = 16.7;
export const PULLING = 2;
/** Metres driven `t` seconds after the release. */
export const goneAfter = (t: number) => (t < PULLING ? (PIT_SPEED / (2 * PULLING)) * t * t : PIT_SPEED * (t - PULLING / 2));

export interface WayPoint {
  /** The middle of the car, and its heading: 0 along the lane, positive towards the track. */
  x: number;
  z: number;
  yaw: number;
  /** Height of the ground below the middle of the car (m), and how far its nose points up (rad). */
  y: number;
  climb: number;
  /** Height of the ground below each wheel (m). */
  ground: Float64Array;
  /** Steering of each wheel (rad), and the way it still has to roll until the mark (m, negative after it). */
  steer: Float64Array;
  roll: Float64Array;
}
export const wayPoint = (): WayPoint => ({ x: 0, z: 0, yaw: 0, y: 0, climb: 0, ground: new Float64Array(4), steer: new Float64Array(4), roll: new Float64Array(4) });

/** The line of the rear axle, `d` metres along the lane before (positive) or after its place at the mark: offset, slope, and how fast that changes. */
const line = { x: 0, slope: 0, bend: 0 };
function lineAt(d: number): void {
  const [straight, length] = d > 0 ? [STRAIGHT.before, TURN.before] : [STRAIGHT.after, TURN.after];
  const u = Math.min(1, Math.max(0, (Math.abs(d) - straight) / length));
  const side = TRACK * DRIVING_LANE;
  line.x = side * u * u * u * (10 - 15 * u + 6 * u * u);
  line.slope = (Math.sign(d) * side * 30 * u * u * (1 - u) * (1 - u)) / length;
  line.bend = (side * 60 * u * (1 - u) * (1 - 2 * u)) / (length * length);
}
/** Where the rear axle is and which way the car turns per metre (positive to the left), also in the bends at the ends of the lane. */
/** The lane driven on. */
let lane: Lane = LONS;
let rise: Rise | null = null;
const rear = { x: 0, z: 0, yaw: 0, turn: 0 };
const middle = bendPoint();
function rearAt(d: number): void {
  lineAt(d);
  rear.x = line.x;
  rear.z = d + REAR;
  rear.yaw = Math.atan(line.slope);
  rear.turn = -line.bend / (1 + line.slope * line.slope) ** 1.5;
  const bend = d > 0 ? lane.entry : lane.exit;
  const s = bend.way * rear.z - bend.from;
  if (s <= 0) return;
  // There it has long been in the middle of its lane.
  middleAt(bend, s, middle);
  rear.x = middle.x + line.x * Math.cos(middle.angle);
  rear.z = middle.z - bend.way * line.x * Math.sin(middle.angle);
  rear.yaw = bend.way * middle.angle;
  rear.turn = -middle.turn / (1 - middle.turn * line.x);
}
/** Metres the rear axle goes per metre along the lane: more on the outside of a bend. */
function stretch(d: number): number {
  const bend = d > 0 ? lane.entry : lane.exit;
  const s = bend.way * (d + REAR) - bend.from;
  return s > 0 ? 1 - middle.turn * line.x : Math.hypot(1, line.slope);
}
const sideOf = (wheel: number) => (wheel % 2 ? 1 : -1) * TRACK_X[wheel >> 1]!;

/** Along the lane, every `STEP` metres: the way of the rear axle, then of each wheel. */
const STEP = 0.05;
const FAR = 75;
const COUNT = Math.round(FAR / STEP);
const COLUMNS = 5;
const table = new Float64Array((2 * COUNT + 1) * COLUMNS);
/** From now on the car drives on this lane, in the picture and to the ear: there is one at a time. */
export function driveOn(next: Lane): void {
  lane = next;
  rise = riseOf(next);
  for (const way of [1, -1]) {
    for (let k = 1; k <= COUNT; k++) {
      const middleOfStep = way * (k - 0.5) * STEP;
      rearAt(middleOfStep);
      const s = way * STEP * stretch(middleOfStep);
      const { turn } = rear;
      const [at, last] = [(COUNT + way * k) * COLUMNS, (COUNT + way * (k - 1)) * COLUMNS];
      table[at] = table[last]! + s;
      for (let w = 0; w < 4; w++) {
        const along = 1 + turn * sideOf(w);
        table[at + 1 + w] = table[last + 1 + w]! + s * (w < 2 ? Math.hypot(along, turn * BASE) : along);
      }
    }
  }
}
onShape(({ id, front, rear: back }) => {
  [REAR, FRONT, TRACK_X] = id === 'gt3' ? [back.z, front.z, [front.x, back.x]] : [1.63, -1.375, [0.775, 0.765]];
  BASE = REAR - FRONT;
  driveOn(lane);
});

/** Where the car is with `s` metres to go to its mark (negative: gone from it), exactly there at 0. Allocates nothing. */
export function wayAt(s: number, out: WayPoint): WayPoint {
  // Find the step in which that way ends; outside the table it goes straight on.
  let [low, high] = [0, 2 * COUNT];
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (table[mid * COLUMNS]! <= s) low = mid;
    else high = mid;
  }
  const [a, b] = [low * COLUMNS, high * COLUMNS];
  const k = s === 0 ? 0 : (s - table[a]!) / (table[b]! - table[a]!);
  const d = (low + k - COUNT) * STEP;
  rearAt(d);
  const { turn } = rear;
  out.yaw = rear.yaw;
  // The middle of the car is before its rear axle.
  out.x = rear.x - Math.sin(out.yaw) * REAR;
  // Exactly at the mark there.
  out.z = rear.z === d + REAR ? d + (1 - Math.cos(out.yaw)) * REAR : rear.z - Math.cos(out.yaw) * REAR;
  for (let w = 0; w < 4; w++) {
    out.steer[w] = w < 2 ? Math.atan2(turn * BASE, 1 + turn * sideOf(w)) : 0;
    out.roll[w] = table[a + 1 + w]! + (table[b + 1 + w]! - table[a + 1 + w]!) * k;
  }
  out.y = out.climb = 0;
  out.ground.fill(0);
  if (rise) {
    // Along the lane, however that turns: heights belong to places on it.
    const heading = out.yaw - (rear.z === d + REAR ? 0 : middle.angle * (d > 0 ? 1 : -1));
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    for (let w = 0; w < 4; w++) out.ground[w] = rise.height(d + REAR - (w < 2 ? BASE * cos : 0) - sideOf(w) * sin);
    const [front, back] = [(out.ground[0]! + out.ground[1]!) / 2, (out.ground[2]! + out.ground[3]!) / 2];
    out.y = back + ((front - back) * REAR) / BASE;
    out.climb = Math.atan2(front - back, BASE);
  }
  return out;
}
