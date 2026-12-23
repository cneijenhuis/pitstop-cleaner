import type { BufferGeometry } from 'three';
import { DRIVER_EYE } from './driver-eye.ts';
import type { V3 } from './hand-mesh.ts';

/** The steering wheel in front of the driver, shared by the wheel itself and the hands on it. */
export const WHEEL = {
  centre: [DRIVER_EYE.x, 0.59, -0.882] as V3,
  /** Half width and height of the rim, and the radius of its section. */
  half: [0.128, 0.086] as [number, number],
  rim: 0.0145,
  /** The top leans away from the driver by this angle (radians). */
  tilt: 0.12,
};

const [cx, cy, cz] = WHEEL.centre;
const [c, s] = [Math.cos(WHEEL.tilt), Math.sin(WHEEL.tilt)];

/** Point given on the wheel (x across, y up its face, z towards the driver) in car coordinates. */
export const wheelPoint = (x: number, y: number, z: number): V3 => [cx + x, cy + y * c + z * s, cz - y * s + z * c];

/** Moves geometry modelled around the wheel's centre onto the wheel. */
export const onWheel = (g: BufferGeometry): BufferGeometry => g.rotateX(-WHEEL.tilt).translate(cx, cy, cz);

/** Centre line of the rim, once around, starting at the driver's right: a rounded rectangle. */
export function wheelRim(n: number): V3[] {
  const e = 2 / 2.9;
  const pow = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return wheelPoint(WHEEL.half[0] * pow(Math.cos(a)), WHEEL.half[1] * pow(Math.sin(a)), 0);
  });
}
