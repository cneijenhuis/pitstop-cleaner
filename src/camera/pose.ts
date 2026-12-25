import type { Vec3 } from './math.ts';
import { GARAGE } from '../sides.ts';
import { onShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';
import { DEG, directionOf } from './math.ts';

export interface Pose {
  position: Vec3;
  yaw: number;
  pitch: number;
}

/** The pose in a mirror across the middle of the car, into `out`: for a box on the left of it. */
export function mirrorPose(pose: Pose, out: Pose): Pose {
  out.position.x = -pose.position.x;
  out.position.y = pose.position.y;
  out.position.z = pose.position.z;
  out.yaw = -pose.yaw;
  out.pitch = pose.pitch;
  return out;
}

/** Eye height of the standing pose in metres. */
export const EYE_HEIGHT = 1.7;
/** The car's extents: half its width over the wheels, half its length, its height. */
export let CAR_HALF_WIDTH: number;
export let CAR_HALF_LENGTH: number;
export let CAR_HEIGHT: number;

/** Where the standing player looks at: the foot of the windscreen, with the front tyre on one side and the way onto the hood on the other. */
export const STAND_TARGET: Vec3 = { x: 0, y: 0, z: 0 };
/** On the side of the garages, beside the way of the car and a step ahead of the front tyre there. */
export const STAND_POSITION: Vec3 = { x: 0, y: EYE_HEIGHT, z: 0 };
onShape((shape) => {
  ({ halfWidth: CAR_HALF_WIDTH, halfLength: CAR_HALF_LENGTH, height: CAR_HEIGHT } = shape);
  const { wide, long, glassY, glassZ } = fitOf(shape);
  // A glass one kneels at starts far behind the front wheel and high above it: the look stays on the wheel's side of
  // it and lower, or the car controller's board ends up behind the hands.
  const [back, up] = shape.cleanerPose === 'kneel' ? [0, 0] : [glassZ, glassY];
  Object.assign(STAND_TARGET, { x: GARAGE * (0.52 + wide), y: 0.95 + up, z: -1.1 + back });
  Object.assign(STAND_POSITION, { x: GARAGE * (1.65 + wide), z: -3.75 - long });
});

/**
 * The resting standing pose: eye height, well clear of the lane the car drives in, facing where it stops. On
 * narrow (portrait) screens the player stands a little further back along the lane, not further out: the tyre,
 * the windscreen and the way onto the hood then fit the width.
 */
export function standingPose(aspect = 1): Pose {
  const position = { ...STAND_POSITION, z: STAND_POSITION.z - Math.max(0, 1 - aspect) * 0.56 };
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
export function hoodPoseAt(target: Vec3, distance: number, pitch = HOOD_PITCH): Pose {
  const d = directionOf(0, pitch);
  return {
    position: { x: target.x - d.x * distance, y: target.y - d.y * distance, z: target.z - d.z * distance },
    yaw: 0,
    pitch,
  };
}
