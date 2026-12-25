import type { Vec3 } from '../camera/math.ts';
import { onShape } from '../cars/current.ts';

/**
 * Midpoint between the driver's eyes in car-local metres (the car points along -z, so the car's left, on
 * the right of the screen for the player facing it, is -x). The driver model is placed by it and the
 * sight zone on the windscreen is derived from it, so both always agree. Pure: no Three.js.
 */
export const DRIVER_EYE: Vec3 = { x: 0, y: 0, z: 0 };
onShape(({ eye }) => void Object.assign(DRIVER_EYE, eye));
