import type { GlassPoint } from './glass-hit.ts';

/** Seconds for a hand to reach the aimed point, from the corner or from anywhere else on the glass. */
export const REACH_TIME = 0.1;
/** Seconds a hand waits on the glass after a stroke, so that quick strokes in a row do not make it bounce. */
export const DWELL = 0.18;
/** Seconds for the way back to the corner after that. */
export const RETURN_TIME = 0.2;
/** Path (mm) over which the drawn cloth turns into a new direction: single pixels must not make it shiver. */
const TURN_PATH = 15;
/** Seconds in which it turns the rest while the finger lies still. */
const TURN_TIME = 0.08;
/** The turn of the cloth (radians) that suits the hand best; the cloth looks the same half a turn on. */
export const EASY_TURN = 0.4;

/**
 * Where a hand is between its corner and the glass. Pure, stepped with the game. While the tool is used the
 * point is exactly the aimed one; whenever the aim jumps (a new stroke, back from beside the glass) the hand
 * glides over within `REACH_TIME`, from wherever it is.
 */
export interface Reach {
  /** 0 in the corner, 1 on the glass; use `eased`. */
  k: number;
  x: number;
  y: number;
  /** Turn of the cloth on the glass: the direction of the stroke in radians, its long side across it. */
  turn: number;
  /** The values one step earlier, to draw between two steps. */
  prevK: number;
  prevX: number;
  prevY: number;
  prevTurn: number;
  touching: boolean;
  /** Seconds since the tool was last used. */
  idle: number;
  /** Rest of the glide: 1 to 0, and the way it started with. */
  glide: number;
  fromX: number;
  fromY: number;
}

export function createReach(): Reach {
  return {
    k: 0, x: 0, y: 0, turn: EASY_TURN, prevK: 0, prevX: 0, prevY: 0, prevTurn: EASY_TURN,
    touching: false, idle: Infinity, glide: 0, fromX: 0, fromY: 0,
  };
}

/** Soft start and end of the way between corner and glass. */
export const eased = (k: number): number => k * k * (3 - 2 * k);

/** `turn` shifted by half turns to lie as near as possible to `to`. */
const nearest = (turn: number, to: number): number => turn - Math.round((turn - to) / Math.PI) * Math.PI;

/**
 * One step. `aim` is the aimed point, null beside the glass; `direction` that of the stroke and `path` its
 * length in this step (mm). `away`: the player left the hood, so do not wait.
 */
export function stepReach(r: Reach, dt: number, using: boolean, aim: GlassPoint | null, direction: GlassPoint, path: number, away = false): void {
  r.prevK = r.k;
  r.prevX = r.x;
  r.prevY = r.y;
  r.prevTurn = r.turn;
  if (dt <= 0) return;
  if (using) r.idle = 0;
  else r.idle += dt;

  if (using && aim) {
    const stroke = Math.atan2(direction.y, direction.x);
    if (r.k <= 0) {
      // Out of sight: start right at the aim.
      r.glide = 0;
      r.prevX = aim.x;
      r.prevY = aim.y;
      r.turn = r.prevTurn = nearest(stroke, EASY_TURN);
    } else if (!r.touching) {
      r.glide = 1;
      r.fromX = r.x - aim.x;
      r.fromY = r.y - aim.y;
    }
    r.glide = Math.max(0, r.glide - dt / REACH_TIME);
    const rest = eased(r.glide);
    r.x = aim.x + r.fromX * rest;
    r.y = aim.y + r.fromY * rest;
    r.turn += (nearest(stroke, r.turn) - r.turn) * (1 - Math.exp(-path / TURN_PATH - dt / TURN_TIME));
    r.k = Math.min(1, r.k + dt / REACH_TIME);
    r.touching = true;
    return;
  }
  r.touching = false;
  if (r.k > 0 && using) r.k = Math.min(1, r.k + dt / REACH_TIME);
  if (r.k > 0 && !using && (away || r.idle > DWELL)) {
    // The shortest way to unwind the cloth.
    const unwound = nearest(r.turn, EASY_TURN);
    r.prevTurn += unwound - r.turn;
    r.turn = unwound;
    r.k = Math.max(0, r.k - dt / RETURN_TIME);
  }
}
