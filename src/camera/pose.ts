import type { Vec3 } from './math.ts';
import { DEG, directionOf } from './math.ts';

export interface Pose {
  position: Vec3;
  yaw: number;
  pitch: number;
}

/** Eye height of the standing pose in metres. */
export const EYE_HEIGHT = 1.7;
/** The car's extents: half its width over the wheels, half its length, its height. */
export const CAR_HALF_WIDTH = 0.95;
export const CAR_HALF_LENGTH = 2.39;
export const CAR_HEIGHT = 1.1;

/** Where the standing player looks at: the car, a little towards the way it comes from. */
export const STAND_TARGET: Vec3 = { x: 0, y: 0.3, z: -0.9 };
/** Beside the car's path, ahead of where the nose stops. */
export const STAND_POSITION: Vec3 = { x: 2.3, y: EYE_HEIGHT, z: -4.5 };

/**
 * The resting standing pose: eye height, well clear of the lane the car drives in, facing where it stops. On
 * narrow (portrait) screens the player stands further back along the lane, not further out, so that the
 * whole car still fits the width.
 */
export function standingPose(aspect = 1): Pose {
  const position = { ...STAND_POSITION, z: STAND_POSITION.z - Math.max(0, 1 - aspect) * 2 };
  const dx = STAND_TARGET.x - position.x;
  const dy = STAND_TARGET.y - position.y;
  const dz = STAND_TARGET.z - position.z;
  return {
    position,
    yaw: Math.atan2(-dx, dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
  };
}

/** The hood camera looks along +z and downwards at the windscreen by this angle. */
export const HOOD_PITCH = -45 * DEG;

/** Position that looks at `target` along the hood view direction from `distance` metres away. */
export function hoodPoseAt(target: Vec3, distance: number): Pose {
  const d = directionOf(0, HOOD_PITCH);
  return {
    position: { x: target.x - d.x * distance, y: target.y - d.y * distance, z: target.z - d.z * distance },
    yaw: 0,
    pitch: HOOD_PITCH,
  };
}
