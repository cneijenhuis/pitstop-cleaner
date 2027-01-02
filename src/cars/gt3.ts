/*
 * The measures of the GT3: a rear-engined coupe with a short, sloping hood between two raised lamps (4.73 m long, 2.06 m
 * wide, wheelbase 2.5 m). The glass, the hood and the roof are fitted to the packed mesh of its body (see `scene/gt3/`).
 */
import { DEG } from '../camera/math.ts';
import type { CarShape } from './shape.ts';

export const GT3: CarShape = {
  id: 'gt3',
  name: 'GT3',
  /** Within a centimetre of the glass of the model everywhere; its edge stays inside the frame by the width of the black border. */
  glass: { base: { x: 0, y: 0.8935, z: -0.904 }, rake: 24.05 * DEG, length: 0.627, radius: 0.8694, flat: 0.2239, apex: 2.9478, phiBottom: 47.6 * DEG, phiTop: 50 * DEG, topSweep: -0.012, lip: 0.01 },
  hood: {
    hw: [[-2.3, 0.6], [-1.6, 0.85], [-1.05, 0.9], [-0.9, 0.95], [-0.3, 0.95]],
    yt: [[-2.24, 0.44], [-2.05, 0.512], [-1.85, 0.572], [-1.65, 0.637], [-1.45, 0.698], [-1.25, 0.752], [-1.15, 0.774], [-1.05, 0.808], [-0.96, 0.888], [-0.95, 0.8935], [-0.3, 0.8935]],
    yb: [[-2.3, 0.14], [-0.3, 0.3]],
    ym: [[-2.24, 0.2], [-1.05, 0.38], [-0.9, 0.66], [-0.3, 0.66]],
    n: [[-2.3, 3], [-1.05, 3], [-0.9, 4], [-0.3, 4]],
    nb: [[-2.3, 4], [-0.3, 4]],
  },
  roof: {
    top: [[-0.35, 1.15], [-0.25, 1.179], [-0.15, 1.206], [0.05, 1.242], [0.2, 1.249], [0.45, 1.239], [0.75, 1.199], [1.15, 1.1], [1.55, 0.979], [2.2, 0.883]],
    width: [[-0.35, 0.72], [0.2, 0.71], [0.8, 0.68], [1.4, 0.6], [2.2, 0.5]],
    power: [[-0.35, 2.6], [0.4, 3], [1.4, 2.6], [2.2, 2.2]],
    deck: 0.9,
  },
  // More time on the hood for its large glass; the crew takes some of it for its second wheels.
  stop: 32.5,
  secondWheelsLater: 5,
  dirt: { bugs: 0.45, grip: { dust: 2, rubber: 2.5, bugs: 2.5 } },
  /** Low and close to the glass, so that the helmet is seen under the edge of the roof by somebody who kneels high above it. */
  eye: { x: -0.34, y: 0.95, z: -0.3 },
  driver: {
    head: { y: -0.115, z: 0.125 },
    neck: { y: -0.135, z: 0.15 },
    hips: { y: -0.52, z: 0.1 },
    knee: { x: 0.11, y: 0.55, z: -0.85 },
    wheel: { centre: { x: -0.34, y: 0.75, z: -0.6 }, half: [0.155, 0.095], rim: 0.016, tilt: 0.3 },
  },
  cleanerPose: 'kneel',
  front: { z: -1.2535, y: 0.324, r: 0.339, w: 0.33, x: 0.845 },
  rear: { z: 1.255, y: 0.338, r: 0.353, w: 0.365, x: 0.835 },
  halfWidth: 1.032,
  halfLength: 2.445,
  height: 1.44,
  pat: { x: 0.66, y: 1.12, z: -0.35 },
  patWide: { x: 0.7, y: 1.08, z: -0.35 },
  jacks: [[-0.86, -0.74], [0.86, -0.74], [-0.86, 0.74], [0.86, 0.74]],
  lamps: { front: { x: 0.7, y: 0.6, z: -1.95 }, rear: { x: 0.6, y: 0.71, z: 2.16 } },
  engine: { motor: 'flat6', electric: false },
  port: { at: { x: 0.79, y: 0.935, z: 0.45 }, normal: { x: 0.8, y: 0.6, z: 0 } },
};
