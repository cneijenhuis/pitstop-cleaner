/*
 * Where a sound is heard between left (-1) and right (1). World as in sides.ts: the pit wall
 * and behind it the main straight on one side of the car, the garages on the other. Yaw as in camera/math.ts:
 * forward is (-sin yaw, cos yaw). Pure.
 */
import { TRACK } from '../sides.ts';

const clamp = (v: number) => Math.min(1, Math.max(-1, v));

/** The listener's right-hand side along x and z. */
const rightX = (yaw: number) => -Math.cos(yaw);
const rightZ = (yaw: number) => -Math.sin(yaw);

/** A thing `dx`, `dz` metres from the listener, as it is. `near` keeps things close by nearer the middle. */
export function panAt(dx: number, dz: number, yaw: number, near = 0.5): number {
  return clamp((0.9 * (rightX(yaw) * dx + rightZ(yaw) * dz)) / Math.hypot(dx, dz, near));
}

/** The side of something far off towards +x (1) or -x (-1): `TRACK` or `GARAGE`. */
export function sidePan(side: number, yaw: number): number {
  return clamp(0.55 * rightX(yaw) * side);
}

/**
 * A car on the main straight, `along` from -1 (far down the straight, gone) to 1 (far up it, coming). The
 * player faces along the straight most of the time, where true hearing would leave the car on one side
 * throughout; so the sweep is turned: facing +z a car moves from left to right, facing back from right to
 * left. `abeam` (0 to 1) is how much it is level with the player: then it leans towards the straight.
 */
export function straightPan(along: number, abeam: number, yaw: number): number {
  return clamp(-Math.sin(yaw + Math.PI / 3) * along + 0.45 * rightX(yaw) * TRACK * abeam);
}
