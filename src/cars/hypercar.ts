import { DEG } from '../camera/math.ts';
import { HYPERCAR_DIRT } from './hypercar-dirt.ts';
import { HYPERCAR_ENGINE } from './hypercar-engine.ts';
import type { CarShape } from './shape.ts';

/** Front-most point of the bodywork in the middle of the car (z, metres). */
export const HYPER_NOSE_Z = -2.47;

/**
 * The measures of the Hypercar: 5.1 m long, 2 m wide, 3.15 m between the axles. Its body is in `scene/hypercar/`.
 */
export const HYPERCAR: CarShape = {
  id: 'hypercar',
  name: 'Hypercar',
  /** As wide as the LMP2's, a little longer and rounder. */
  glass: {
    base: { x: 0, y: 0.648, z: -1.32 },
    rake: 33 * DEG,
    length: 0.568,
    radius: 0.435,
    flat: 0.88,
    square: 2.8,
    apex: 2.9,
    phiBottom: 56 * DEG,
    phiTop: 46.5 * DEG,
    topSweep: 0.045,
  },
  /* Only the middle of the nose: the arches rise from it on both sides (see `scene/hypercar/form.ts`), and beside the
     glass it narrows and rolls down to the deck. */
  hood: {
    hw: [[HYPER_NOSE_Z, 0.9], [-1.4, 0.9], [-1.28, 0.53], [-1.15, 0.525], [-1.0, 0.515], [-0.85, 0.39], [-0.45, 0.36]],
    yt: [
      [HYPER_NOSE_Z, 0.3], [-2.455, 0.33], [-2.42, 0.36], [-2.35, 0.395], [-2.2, 0.448], [-2.0, 0.505], [-1.8, 0.553], [-1.6, 0.594], [-1.4, 0.628],
      [-1.2, 0.654], [-1.0, 0.664], [-0.8, 0.66], [-0.45, 0.6],
    ],
    yb: [[HYPER_NOSE_Z, 0.1], [-0.45, 0.2]],
    ym: [[HYPER_NOSE_Z, 0.2], [-2.0, 0.3], [-1.2, 0.35], [-0.45, 0.4]],
    n: [[HYPER_NOSE_Z, 4], [-0.45, 4]],
    nb: [[HYPER_NOSE_Z, 4], [-0.45, 4]],
  },
  roof: {
    top: [[-0.86, 0.953], [-0.7, 0.99], [-0.52, 1.014], [-0.28, 1.022], [0, 1.013], [0.3, 0.972], [0.6, 0.898], [0.95, 0.792], [1.3, 0.675], [1.7, 0.555], [2, 0.47]],
    width: [[-0.85, 0.386], [-0.45, 0.41], [0.0, 0.415], [0.4, 0.405], [0.8, 0.355], [1.2, 0.275], [1.6, 0.185], [2.0, 0.1]],
    power: [[-0.8, 2.8], [0.1, 2.7], [0.8, 2.3], [2.0, 2]],
    deck: 0.5,
    flank: [[-1.1, 0.408], [-0.9, 0.403], [-0.7, 0.4], [-0.5, 0.403], [-0.2, 0.413]],
  },
  dirt: HYPERCAR_DIRT,
  eye: { x: -0.152, y: 0.738, z: -0.79 },
  driver: {
    head: { y: -0.115, z: 0.125 },
    neck: { y: -0.135, z: 0.15 },
    hips: { y: -0.53, z: -0.13 },
    knee: { x: 0.11, y: 0.413, z: -1.175 },
    wheel: { centre: { x: -0.152, y: 0.596, z: -1.027 }, half: [0.128, 0.068], rim: 0.015, tilt: 0.12 },
  },
  cleanerPose: 'lie',
  /* The loaded tyres sit 15 mm flat. */
  front: { z: -1.56, y: 0.34, r: 0.355, w: 0.3, x: 0.835 },
  rear: { z: 1.59, y: 0.34, r: 0.355, w: 0.34, x: 0.815 },
  halfWidth: 1.0,
  halfLength: 2.55,
  height: 1.18,
  pat: { x: 0.29, y: 0.935, z: -0.83 },
  patWide: { x: 0.6, y: 0.7, z: -0.6 },
  /* Under the sills, ahead of and behind the doors. */
  jacks: [[-0.87, -0.78], [0.87, -0.78], [-0.87, 1.0], [0.87, 1.0]],
  lamps: { front: { x: 0.82, y: 0.36, z: -2.29 }, rear: { x: 0.8, y: 0.628, z: 2.54 } },
  engine: HYPERCAR_ENGINE,
  port: { at: { x: 0.36, y: 0.79, z: 0.25 }, normal: { x: 0.89, y: 0.45, z: 0.09 } },
};
