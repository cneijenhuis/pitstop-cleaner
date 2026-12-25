import { LMP2 } from './lmp2.ts';
import type { CarShape } from './shape.ts';

/*
 * How far the car differs from the LMP2, around which everything was planned (m). All are exactly 0 for the LMP2, so
 * that its plans are what they were to the last digit. Pure.
 */
export interface Fit {
  /** Further out: the flank and the wheels. */
  wide: number;
  /** Longer at both ends: nose and tail further from the middle. */
  long: number;
  /** Higher. */
  high: number;
  /** The foot of the glass, further back (+z) and higher. */
  glassZ: number;
  glassY: number;
  /** The driver's eyes, and all that is within their reach, moved by so much. */
  eyeX: number;
  eyeY: number;
  eyeZ: number;
}

export const fitOf = (shape: CarShape): Fit => ({
  wide: shape.halfWidth - LMP2.halfWidth,
  long: shape.halfLength - LMP2.halfLength,
  high: shape.height - LMP2.height,
  glassZ: shape.glass.base.z - LMP2.glass.base.z,
  glassY: shape.glass.base.y - LMP2.glass.base.y,
  eyeX: shape.eye.x - LMP2.eye.x,
  eyeY: shape.eye.y - LMP2.eye.y,
  eyeZ: shape.eye.z - LMP2.eye.z,
});

/** `x` moved out from the middle of the car by `by`, on whichever side it is. */
export const wider = (x: number, by: number): number => (x < 0 ? x - by : x + by);
