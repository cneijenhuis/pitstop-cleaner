import { DEG } from '../camera/math.ts';
import type { CarShape } from './shape.ts';

/*
 * The measures of the LMP2, which the game had before there were classes. Do not change a number: what is planned
 * around a car was planned around these.
 */

/** Front-most point of the car (z, metres). */
export const NOSE_Z = -2.375;
/** Front end of the hood, just behind the splitter edge. */
export const HOOD_Z = -2.285;

/**
 * Half width near the tip: a quarter ellipse, 6 cm long, on top of the nose's own taper (0.32 m per
 * metre), so it is round in plan and runs into the straight sides without a bend.
 */
const TIP = [8, 17, 26, 35, 44, 53, 62, 71, 80, 90].map((deg): [number, number] => {
  const a = (deg * Math.PI) / 180;
  const d = 0.06 * (1 - Math.cos(a));
  return [deg === 8 ? HOOD_Z : HOOD_Z + d, 0.146 * Math.sin(a) + 0.32 * d];
});
/** Stations needed to keep the tip round. */
export const TIP_STATIONS = TIP.map(([z]) => z);

export const LMP2: CarShape = {
  id: 'lmp2',
  name: 'LMP2',
  glass: {
    base: { x: 0, y: 0.668, z: -1.145 },
    rake: 30 * DEG,
    length: 0.53,
    radius: 0.48,
    flat: 0.85,
    apex: 3.0,
    phiBottom: 61 * DEG,
    phiTop: 47 * DEG,
    topSweep: 0.035,
  },
  hood: {
    hw: [...TIP, [-2.2, 0.173], [-2.1, 0.205], [-2.0, 0.235], [-1.8, 0.275], [-1.6, 0.31], [-1.4, 0.342], [-1.2, 0.385], [-1.0, 0.43], [-0.8, 0.432], [-0.65, 0.41], [-0.45, 0.36]],
    yt: [[HOOD_Z, 0.205], [-2.25, 0.25], [-2.2, 0.302], [-2.1, 0.375], [-2.0, 0.43], [-1.8, 0.512], [-1.6, 0.572], [-1.4, 0.62], [-1.2, 0.658], [-1.15, 0.667], [-1.0, 0.676], [-0.82, 0.674], [-0.7, 0.65], [-0.58, 0.59], [-0.45, 0.49]],
    yb: [[HOOD_Z, 0.168], [-2.2, 0.16], [-2.0, 0.15], [-0.7, 0.2]],
    ym: [[HOOD_Z, 0.188], [-2.25, 0.222], [-2.2, 0.27], [-2.1, 0.338], [-2.0, 0.39], [-1.8, 0.468], [-1.6, 0.525], [-1.4, 0.565], [-1.2, 0.56], [-1.0, 0.47], [-0.7, 0.45]],
    n: [[HOOD_Z, 2.4], [-1.6, 2.6], [-1.2, 4.5], [-1.0, 7.5], [-0.8, 7.5], [-0.45, 5]],
    nb: [[HOOD_Z, 4], [-0.7, 8]],
  },
  roof: {
    top: [[-0.72, 0.945], [-0.58, 0.977], [-0.4, 0.995], [-0.15, 1.0], [0.15, 0.985], [0.45, 0.93], [0.8, 0.8], [1.2, 0.67], [1.7, 0.5], [2.05, 0.34]],
    width: [[-0.7, 0.425], [-0.3, 0.425], [0.1, 0.41], [0.5, 0.37], [0.9, 0.29], [1.3, 0.21], [1.8, 0.13], [2.2, 0.08]],
    power: [[-0.7, 2.25], [0.2, 2.3], [2.2, 2]],
    deck: 0.52,
  },
  dirt: { bugs: 1, grip: { dust: 1, rubber: 1, bugs: 1 } },
  /**
   * The reclined driver sits far forward under the glass: high enough to look over the dashboard, low and forward
   * enough that the helmet clears the roof and the player on the hood sees all of the visor.
   */
  eye: { x: -0.175, y: 0.745, z: -0.645 },
  driver: {
    head: { y: -0.115, z: 0.125 },
    neck: { y: -0.135, z: 0.15 },
    hips: { y: -0.53, z: -0.13 },
    knee: { x: 0.11, y: 0.42, z: -1.03 },
    wheel: { centre: { x: -0.175, y: 0.603, z: -0.882 }, half: [0.128, 0.068], rim: 0.015, tilt: 0.12 },
  },
  cleanerPose: 'lie',
  /* The loaded tyres sit 15 mm flat. */
  front: { z: -1.375, y: 0.325, r: 0.34, w: 0.29, x: 0.775 },
  rear: { z: 1.63, y: 0.34, r: 0.355, w: 0.31, x: 0.765 },
  halfWidth: 0.95,
  halfLength: 2.39,
  height: 1.1,
  pat: { x: 0.28, y: 0.9, z: -0.68 },
  patWide: { x: 0.6, y: 0.68, z: -0.45 },
  /* Under the sills, ahead of and behind the doors. */
  jacks: [[-0.84, -0.72], [0.84, -0.72], [-0.84, 1.08], [0.84, 1.08]],
  lamps: { front: { x: 0.72, y: 0.5, z: -2.4 }, rear: { x: 0.88, y: 0.44, z: 2.36 } },
  engine: { motor: 'v8', electric: false },
  port: { at: { x: 0.337, y: 0.78, z: 0.3 }, normal: { x: 0.86, y: 0.49, z: 0.13 } },
};
