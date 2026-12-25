/*
 * A plain model of a GT3 to try its pose, framing and dirt with (change `class-gt3`, task 1.1): believable measures of a
 * front-engined coupe with a very long hood (4.75 m long, 2.05 m wide, wheelbase 2.67 m). Not offered to players and
 * in no build: it is imported by tests and by tools alone. The car to be modelled is still to be chosen.
 */
import { DEG } from '../camera/math.ts';
import type { CarShape } from './shape.ts';

export const GT3_NOSE_Z = -2.375;

export const GT3_ROUGH: CarShape = {
  id: 'gt3',
  name: 'GT3',
  /** Flatter across than a prototype's bubble, and a little more upright. */
  glass: { base: { x: 0, y: 0.89, z: -0.4 }, rake: 33 * DEG, length: 0.55, radius: 1.0, flat: 0.36, apex: 3.6, phiBottom: 35.5 * DEG, phiTop: 32.5 * DEG, topSweep: 0.035 },
  hood: {
    hw: [[GT3_NOSE_Z, 0.62], [-2.3, 0.72], [-2.0, 0.78], [-0.4, 0.8], [0.0, 0.78]],
    yt: [[GT3_NOSE_Z, 0.5], [-2.3, 0.6], [-2.0, 0.72], [-1.5, 0.82], [-1.0, 0.87], [-0.4, 0.9], [0.0, 0.9]],
    yb: [[GT3_NOSE_Z, 0.14], [0.0, 0.3]],
    ym: [[GT3_NOSE_Z, 0.34], [-1.5, 0.66], [0.0, 0.7]],
    n: [[GT3_NOSE_Z, 3], [-1.6, 4], [-0.6, 6], [0.0, 6]],
    nb: [[GT3_NOSE_Z, 4], [0.0, 4]],
  },
  roof: {
    top: [[-0.4, 0.93], [0.2, 1.245], [0.45, 1.275], [0.75, 1.265], [1.05, 1.2], [1.45, 1.08], [1.85, 0.98], [2.2, 0.93]],
    width: [[-0.4, 0.73], [0.2, 0.68], [0.8, 0.66], [1.4, 0.58], [1.9, 0.48], [2.2, 0.42]],
    power: [[-0.4, 2.6], [0.4, 3.2], [1.4, 2.6], [2.2, 2.2]],
    deck: 0.9,
  },
  /* As the spec has it: dust and rubber as on the LMP2 for each area, half the bugs, all holding less firmly. */
  dirt: { bugs: 0.5, grip: { dust: 1.2, rubber: 1.3, bugs: 1.3 } },
  /** On the left, further from the glass and lower in it than in a prototype. */
  eye: { x: -0.34, y: 1.02, z: 0.12 },
  driver: {
    head: { y: -0.115, z: 0.125 },
    neck: { y: -0.135, z: 0.15 },
    hips: { y: -0.56, z: 0.02 },
    knee: { x: 0.11, y: 0.61, z: -0.44 },
    wheel: { centre: { x: -0.34, y: 0.85, z: -0.23 }, half: [0.155, 0.095], rim: 0.016, tilt: 0.3 },
  },
  cleanerPose: 'kneel',
  front: { z: -1.36, y: 0.345, r: 0.35, w: 0.32, x: 0.85 },
  rear: { z: 1.31, y: 0.35, r: 0.36, w: 0.34, x: 0.83 },
  halfWidth: 1.025,
  halfLength: 2.375,
  height: 1.28,
  pat: { x: 0.55, y: 1.22, z: 0.55 },
  jacks: [[-0.9, -0.66], [0.9, -0.66], [-0.9, 0.62], [0.9, 0.62]],
  lamps: { front: { x: 0.72, y: 0.64, z: -2.3 }, rear: { x: 0.78, y: 0.82, z: 2.36 } },
  engine: { motor: 'v8', electric: false },
  port: { at: { x: 0.9, y: 0.93, z: 1.0 }, normal: { x: 0.82, y: 0.57, z: 0.03 } },
};
