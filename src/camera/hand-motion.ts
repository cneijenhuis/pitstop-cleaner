import { DEG, lerp } from './math.ts';

/**
 * How the hands answer to the body: a small dip when the feet push off and when they land, and a slight
 * lag behind a turning view. Pure and frame-rate independent; offsets are in metres in camera space.
 */
export interface HandMotion {
  /** Output: add to the resting place of the hands. */
  x: number;
  y: number;
  /** The output one step earlier, to draw between two steps like the camera does. */
  prevX: number;
  prevY: number;
  /** View direction the hands have caught up with, and the last one seen (radians). */
  yaw: number;
  pitch: number;
  lastYaw: number;
  lastPitch: number;
  jumping: boolean;
  /** Seconds since the last take-off or landing. */
  since: number;
  /** Depth of that dip in metres. */
  depth: number;
}

/** Depth of the dip at take-off and at landing (metres), and the time it takes to come back. */
export const TAKE_OFF_DIP = 0.018;
export const LANDING_DIP = 0.03;
export const DIP_TIME = 0.42;
/** Time in which the hands catch up with a turn (seconds), and the largest lag (metres). */
const CATCH_UP = 0.09;
export const MAX_LAG = 0.012;
/** Lag in metres per radian the hands are behind. */
const LAG_PER_RADIAN = 0.1;

export function createHandMotion(yaw = 0, pitch = 0): HandMotion {
  return { x: 0, y: 0, prevX: 0, prevY: 0, yaw, pitch, lastYaw: yaw, lastPitch: pitch, jumping: false, since: Infinity, depth: 0 };
}

/** The dip over time: quickly down, softly back, 0 before and after. Its lowest value is -1. */
export function dipCurve(t: number): number {
  if (t <= 0 || t >= DIP_TIME) return 0;
  const s = t / DIP_TIME;
  // Highest at s = 1/3.
  return -6.75 * s * (1 - s) ** 2;
}

/** Follow a value that moved evenly from `from` to `to` during `dt` with a first-order lag (exact). */
function follow(value: number, from: number, to: number, dt: number): number {
  const behind = ((to - from) / dt) * CATCH_UP;
  return to - behind + (value - from + behind) * Math.exp(-dt / CATCH_UP);
}

/** Soft limit: grows evenly at first and never passes MAX_LAG. */
const limit = (v: number): number => MAX_LAG * Math.tanh(v / MAX_LAG);

/** Advance by `dt` seconds for the current view direction and jump state; writes into `m`. */
export function stepHandMotion(m: HandMotion, dt: number, yaw: number, pitch: number, jumping: boolean): void {
  m.prevX = m.x;
  m.prevY = m.y;
  if (dt <= 0) return;
  m.since += dt;
  if (jumping !== m.jumping) {
    m.jumping = jumping;
    m.since = 0;
    m.depth = jumping ? TAKE_OFF_DIP : LANDING_DIP;
  }
  m.yaw = follow(m.yaw, m.lastYaw, yaw, dt);
  m.pitch = follow(m.pitch, m.lastPitch, pitch, dt);
  m.lastYaw = yaw;
  m.lastPitch = pitch;
  // The view turns right (positive yaw): the hands stay behind on the left. Looking up leaves them low.
  m.x = limit((m.yaw - yaw) * LAG_PER_RADIAN);
  m.y = limit((m.pitch - pitch) * LAG_PER_RADIAN) + m.depth * dipCurve(m.since);
}

/** Offset between the last two steps; `alpha` 0 is the earlier one, 1 the latest. */
export const motionX = (m: HandMotion, alpha: number): number => lerp(m.prevX, m.x, alpha);
export const motionY = (m: HandMotion, alpha: number): number => lerp(m.prevY, m.y, alpha);

/** Turn speed (radians per second) at which the lag is about two thirds of its limit; for tests and tuning. */
export const FULL_LAG_SPEED = 80 * DEG;
