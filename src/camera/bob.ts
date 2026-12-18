import type { Vec3 } from './math.ts';

export const MAX_BOB = 0.015;

export interface BobAmplitude {
  x: number;
  y: number;
  z: number;
}

/** Amplitudes in metres; their sum stays below the 1.5 cm limit. */
export const STAND_BOB: BobAmplitude = { x: 0.004, y: 0.007, z: 0.003 };
export const HOOD_BOB: BobAmplitude = { x: 0.003, y: 0.005, z: 0.002 };

/** Idle head motion at time `t` seconds, scaled by `weight` (0..1) to fade it in after a landing. */
export function bobOffset(t: number, amp: BobAmplitude, weight = 1): Vec3 {
  const tau = Math.PI * 2;
  return {
    x: amp.x * Math.sin(tau * 0.27 * t + 1.3) * weight,
    y: amp.y * Math.sin(tau * 0.55 * t) * weight,
    z: amp.z * Math.sin(tau * 0.19 * t + 2.1) * weight,
  };
}
