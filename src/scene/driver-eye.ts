import type { Vec3 } from '../camera/math.ts';

/**
 * Midpoint between the driver's eyes in car-local metres (the car points along -z, so the car's left, on
 * the right of the screen for the player facing it, is -x). The driver model is placed by it and the
 * sight zone on the windscreen is derived from it, so both always agree. Pure: no Three.js.
 *
 * The reclined driver sits far forward under the glass: high enough to look over the dashboard, low and
 * forward enough that the helmet clears the roof and the player on the hood sees all of the visor; the roof
 * edge still hides the top of the crown.
 */
export const DRIVER_EYE: Vec3 = { x: -0.175, y: 0.745, z: -0.645 };
