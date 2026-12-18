import type { Pose } from './pose.ts';
import { clamp, lerp, smoothstep } from './math.ts';

/** Jump duration in seconds; the spec allows 0.5 to 0.8. */
export const JUMP_DURATION = 0.65;
/** How far the apex of the arc rises above the higher of the two poses. */
export const JUMP_CLEARANCE = 0.45;

/** Pose along the jump for progress 0..1: parabolic arc in height, eased position and view direction. */
export function jumpPose(from: Pose, to: Pose, progress: number): Pose {
  const t = clamp(progress, 0, 1);
  const e = smoothstep(t);
  const apex = Math.max(from.position.y, to.position.y) + JUMP_CLEARANCE;
  const lift = apex - (from.position.y + to.position.y) / 2;
  // The arc is a function of the raw progress so it is symmetric; position along the path is eased.
  return {
    position: {
      x: lerp(from.position.x, to.position.x, e),
      y: lerp(from.position.y, to.position.y, e) + 4 * lift * t * (1 - t),
      z: lerp(from.position.z, to.position.z, e),
    },
    yaw: lerp(from.yaw, to.yaw, e),
    pitch: lerp(from.pitch, to.pitch, e),
  };
}
