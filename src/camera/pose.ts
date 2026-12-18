import type { Vec3 } from './math.ts';
import { DEG, directionOf } from './math.ts';

export interface Pose {
  position: Vec3;
  yaw: number;
  pitch: number;
}

/** Eye height of the standing pose in metres. */
export const EYE_HEIGHT = 1.7;
/** Where the standing player looks at: the middle of the nose. */
export const STAND_TARGET: Vec3 = { x: 0, y: 0.4, z: -1.2 };
export const STAND_POSITION: Vec3 = { x: 1.2, y: EYE_HEIGHT, z: -4.9 };

/**
 * The resting standing pose: eye height, beside the box, facing the car. On narrow (portrait) screens
 * the player stands further back so the whole car still fits the width at the constant field of view.
 */
export function standingPose(aspect = 1): Pose {
  const back = 1 + Math.max(0, 0.6 - aspect) * 0.5;
  const position = {
    x: STAND_TARGET.x + (STAND_POSITION.x - STAND_TARGET.x) * back,
    y: STAND_POSITION.y,
    z: STAND_TARGET.z + (STAND_POSITION.z - STAND_TARGET.z) * back,
  };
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
