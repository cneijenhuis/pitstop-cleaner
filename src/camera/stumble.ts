import { directionOf, smoothstep } from './math.ts';
import type { Pose } from './pose.ts';

/** The trip: this far towards the car and down (m), with the view nodding by this much (radians). */
export const STUMBLE_FORWARD = 0.3;
export const STUMBLE_DIP = 0.22;
export const STUMBLE_NOD = 0.14;
/** Share of the stumble spent falling; the rest is the recovery. */
const FALL = 0.28;

/** The standing pose during a stumble at progress 0 to 1: forward and down, then slowly up again. No roll. */
export function stumbled(base: Pose, progress: number): Pose {
  const depth = progress < FALL ? smoothstep(progress / FALL) : 1 - smoothstep((progress - FALL) / (1 - FALL));
  const ahead = directionOf(base.yaw, 0);
  const forward = STUMBLE_FORWARD * depth;
  return {
    position: {
      x: base.position.x + ahead.x * forward,
      y: base.position.y - STUMBLE_DIP * depth,
      z: base.position.z + ahead.z * forward,
    },
    yaw: base.yaw,
    pitch: base.pitch - STUMBLE_NOD * depth,
  };
}
