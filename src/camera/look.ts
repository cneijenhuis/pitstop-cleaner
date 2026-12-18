import { DEG, clamp } from './math.ts';

export const MAX_YAW = 60 * DEG;
export const MAX_PITCH = 25 * DEG;
/** A full screen width of drag turns the view by this much. */
export const TURN_PER_SCREEN = 100 * DEG;

export interface Look {
  /** Offsets from the resting direction in radians; positive turns right / up. */
  yaw: number;
  pitch: number;
}

/**
 * Apply a drag of `dx`, `dy` pixels (screen y grows downwards) on a screen `screenWidth` pixels wide.
 * The view turns in the drag direction and is clamped to 60 degrees sideways and 25 up or down.
 */
export function applyDrag(look: Look, dx: number, dy: number, screenWidth: number): Look {
  const k = TURN_PER_SCREEN / Math.max(1, screenWidth);
  return {
    yaw: clamp(look.yaw + dx * k, -MAX_YAW, MAX_YAW),
    pitch: clamp(look.pitch - dy * k, -MAX_PITCH, MAX_PITCH),
  };
}
