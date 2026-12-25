import type { BufferGeometry } from 'three';
import { onShape } from '../cars/current.ts';
import type { V3 } from './hand-mesh.ts';

/**
 * The steering wheel in front of the driver of the class there is (see `Posture`), shared by the wheel itself and
 * the hands on it.
 */
export const WHEEL = {
  centre: [0, 0, 0] as V3,
  half: [0, 0] as [number, number],
  rim: 0,
  tilt: 0,
};
onShape(({ driver: { wheel } }) => {
  WHEEL.centre = [wheel.centre.x, wheel.centre.y, wheel.centre.z];
  WHEEL.half = [wheel.half[0], wheel.half[1]];
  WHEEL.rim = wheel.rim;
  WHEEL.tilt = wheel.tilt;
});

/** Point given on the wheel (x across, y up its face, z towards the driver) in car coordinates. */
export const wheelPoint = (x: number, y: number, z: number): V3 => {
  const [cx, cy, cz] = WHEEL.centre;
  const [c, s] = [Math.cos(WHEEL.tilt), Math.sin(WHEEL.tilt)];
  return [cx + x, cy + y * c + z * s, cz - y * s + z * c];
};

/** Moves geometry modelled around the wheel's centre onto the wheel. */
export const onWheel = (g: BufferGeometry): BufferGeometry => g.rotateX(-WHEEL.tilt).translate(...WHEEL.centre);

/** Centre line of a side grip (+1 the driver's right): out from the top of the plate, down and back in. */
export const gripLine = (side: 1 | -1): V3[] =>
  ([[0.07, 0.058, 0], [0.11, 0.063, 0], [WHEEL.half[0], 0.04, 0.002], [WHEEL.half[0], -0.03, 0.004], [0.112, -0.064, 0.002], [0.07, -0.05, 0]] as V3[]).map(
    ([x, y, z]) => wheelPoint(side * x, y, z),
  );
