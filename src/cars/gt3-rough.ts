/*
 * A plain model of the GT3 to try its pose, framing and dirt with (change `class-gt3`, task 1.1), with the measures of
 * the car the user chose: rear-engined, a short sloping hood with a vent between raised lamps, a very wide glass. Not
 * offered to players and in no build: it is imported by tests and by tools alone. The body to be shipped replaces it.
 */
import { DEG } from '../camera/math.ts';
import type { CarShape } from './shape.ts';

export const GT3_NOSE_Z = -2.3;

export const GT3_ROUGH: CarShape = {
  id: 'gt3',
  name: 'GT3',
  /** About 1.5 m wide at the foot, flat and flatter-lying than it looks: the corners sit further back. */
  glass: { base: { x: 0, y: 0.872, z: -0.9 }, rake: 27 * DEG, length: 0.64, radius: 1.5, flat: 0.65, apex: 2.8, phiBottom: 31.5 * DEG, phiTop: 30 * DEG, topSweep: 0.035 },
  hood: {
    hw: [[GT3_NOSE_Z, 0.6], [-2.2, 0.72], [-1.9, 0.82], [-0.9, 0.9], [-0.4, 0.9]],
    yt: [[GT3_NOSE_Z, 0.38], [-2.2, 0.45], [-1.96, 0.58], [-1.66, 0.69], [-1.2, 0.8], [-0.9, 0.86], [-0.4, 0.88]],
    yb: [[GT3_NOSE_Z, 0.14], [-0.4, 0.3]],
    ym: [[GT3_NOSE_Z, 0.28], [-1.2, 0.62], [-0.4, 0.68]],
    n: [[GT3_NOSE_Z, 3], [-1.6, 4], [-0.9, 5], [-0.4, 5]],
    nb: [[GT3_NOSE_Z, 4], [-0.4, 4]],
  },
  roof: {
    top: [[-0.9, 0.9], [-0.33, 1.175], [0.1, 1.25], [0.5, 1.245], [1.0, 1.17], [1.5, 1.05], [2.0, 0.93], [2.2, 0.9]],
    width: [[-0.9, 0.82], [-0.33, 0.72], [0.2, 0.7], [1.0, 0.62], [1.6, 0.54], [2.2, 0.45]],
    power: [[-0.9, 2.6], [0.2, 3.2], [1.4, 2.6], [2.2, 2.2]],
    deck: 0.88,
  },
  /* As the spec has it: dust and rubber as on the LMP2 for each area, half the bugs, all holding less firmly. */
  dirt: { bugs: 0.45, grip: { dust: 2, rubber: 2.5, bugs: 2.5 } },
  /** On the left, further from the glass and lower in it than in a prototype. */
  eye: { x: -0.34, y: 0.95, z: -0.3 },
  driver: {
    head: { y: -0.115, z: 0.125 },
    neck: { y: -0.135, z: 0.15 },
    hips: { y: -0.52, z: 0.1 },
    knee: { x: 0.11, y: 0.55, z: -0.85 },
    wheel: { centre: { x: -0.34, y: 0.75, z: -0.6 }, half: [0.155, 0.095], rim: 0.016, tilt: 0.3 },
  },
  cleanerPose: 'kneel',
  front: { z: -1.25, y: 0.335, r: 0.335, w: 0.32, x: 0.85 },
  rear: { z: 1.255, y: 0.345, r: 0.35, w: 0.34, x: 0.83 },
  halfWidth: 1.03,
  halfLength: 2.441,
  height: 1.26,
  pat: { x: 0.82, y: 1.003, z: -0.2 },
  jacks: [[-0.9, -0.6], [0.9, -0.6], [-0.9, 0.6], [0.9, 0.6]],
  lamps: { front: { x: 0.7, y: 0.66, z: -2.12 }, rear: { x: 0.78, y: 0.82, z: 2.36 } },
  engine: { motor: 'v8', electric: false },
  port: { at: { x: 0.66, y: 0.95, z: 0.45 }, normal: { x: 0.92, y: 0.39, z: 0.03 } },
};
