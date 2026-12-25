/*
 * The measures of the class that only tests know (see `scene/test-class.ts`): wider, lower, longer, another wheelbase,
 * fatter tyres, a larger glass further forward, another eye and fuel port. Pure, so that a test can choose it before
 * anything else is loaded.
 */
import { HYPERCAR_DIRT } from './hypercar-dirt.ts';
import { HYPERCAR_ENGINE } from './hypercar-engine.ts';
import { LMP2 } from './lmp2.ts';
import type { CarShape } from './shape.ts';

/** The LMP2's measures stretched so much across, up and along: its body, stretched the same way, then fits them. */
const [WIDE, HIGH, LONG] = [0.995 / LMP2.halfWidth, 1.02 / LMP2.height, 2.45 / LMP2.halfLength];
const scaled = (keys: [number, number][], by: number): [number, number][] => keys.map(([z, v]) => [z * LONG, v * by]);
const { hood, glass, eye } = LMP2;

/** The driver sits as in the LMP2, moved with the eyes. */
const [dy, dz] = [eye.y * HIGH - eye.y, eye.z * LONG - eye.z];
const { knee, wheel } = LMP2.driver;

export const TEST_SHAPE: CarShape = {
  id: 'hypercar',
  name: 'Test',
  glass: { ...glass, base: { x: 0, y: glass.base.y * HIGH, z: glass.base.z * LONG }, length: 0.565, radius: 0.515 },
  hood: {
    ...hood,
    hw: scaled(hood.hw, WIDE),
    yt: scaled(hood.yt, HIGH),
    yb: scaled(hood.yb, HIGH),
    ym: scaled(hood.ym, HIGH),
    n: scaled(hood.n, 1),
    nb: scaled(hood.nb, 1),
  },
  roof: LMP2.roof,
  dirt: HYPERCAR_DIRT,
  engine: HYPERCAR_ENGINE,
  pat: { x: LMP2.pat.x * WIDE, y: LMP2.pat.y * HIGH, z: LMP2.pat.z * LONG },
  eye: { x: eye.x * WIDE, y: eye.y * HIGH, z: eye.z * LONG },
  driver: {
    ...LMP2.driver,
    knee: { x: knee.x, y: knee.y + dy, z: knee.z + dz },
    wheel: { ...wheel, centre: { x: eye.x * WIDE, y: wheel.centre.y + dy, z: wheel.centre.z + dz } },
  },
  cleanerPose: 'lie',
  front: { z: -1.47, y: 0.33, r: 0.35, w: 0.31, x: 0.82 },
  rear: { z: 1.69, y: 0.35, r: 0.36, w: 0.32, x: 0.805 },
  halfWidth: 0.995,
  halfLength: 2.45,
  height: 1.02,
  jacks: [[-0.89, -0.76], [0.89, -0.76], [-0.89, 1.12], [0.89, 1.12]],
  lamps: {
    front: { x: LMP2.lamps.front.x * WIDE, y: LMP2.lamps.front.y * HIGH, z: LMP2.lamps.front.z * LONG },
    rear: { x: LMP2.lamps.rear.x * WIDE, y: LMP2.lamps.rear.y * HIGH, z: LMP2.lamps.rear.z * LONG },
  },
  port: { at: { x: LMP2.port.at.x * WIDE, y: 0.76, z: LMP2.port.at.z * LONG }, normal: LMP2.port.normal },
};
