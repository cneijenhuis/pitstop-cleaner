/*
 * A class only for tests, to prove that nothing outside a car's builder knows the LMP2: wider, lower, longer, another
 * wheelbase, fatter tyres, a larger glass further forward, another eye and fuel port. It is imported by tests alone,
 * so it is in no build and reaches no player. Its body is the LMP2's, stretched: good enough to keep clear of.
 */
import { Float32BufferAttribute, Uint16BufferAttribute } from 'three';
import type { BufferGeometry } from 'three';
import { carShape, useShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import type { CarShape } from '../cars/shape.ts';
import { buildCar } from './car.ts';
import type { Car } from './car.ts';
import type { CarClass } from './classes.ts';
import { buildWheels } from './wheels.ts';
import { GLASS_LIFT, buildWindscreen } from './windscreen.ts';

const [WIDE, HIGH, LONG] = [1.0 / LMP2.halfWidth, 1.02 / LMP2.height, 2.45 / LMP2.halfLength];
/** How much lower the hood and the foot of the glass are. */
const DROP = 0.045;
const lowered = (keys: [number, number][]): [number, number][] => keys.map(([z, v]) => [z, v - DROP]);

export const TEST_SHAPE: CarShape = {
  id: 'hypercar',
  name: 'Test',
  glass: { ...LMP2.glass, base: { x: 0, y: LMP2.glass.base.y - DROP, z: -1.19 }, length: 0.585, radius: 0.535 },
  hood: { ...LMP2.hood, yt: lowered(LMP2.hood.yt), ym: lowered(LMP2.hood.ym) },
  dirt: { bugs: 1.35, grip: { dust: 0.95, rubber: 0.7, bugs: 0.65 } },
  eye: { x: -0.18, y: LMP2.eye.y - DROP, z: -0.69 },
  front: { z: -1.47, y: 0.33, r: 0.35, w: 0.31, x: 0.82 },
  rear: { z: 1.69, y: 0.35, r: 0.365, w: 0.34, x: 0.805 },
  halfWidth: 1.0,
  halfLength: 2.45,
  height: 1.02,
  jacks: [[-0.89, -0.76], [0.89, -0.76], [-0.89, 1.12], [0.89, 1.12]],
  port: { at: { x: 0.36, y: 0.73, z: 0.38 }, normal: LMP2.port.normal },
};

/** The LMP2's body stretched to the measures of `TEST_SHAPE`, with the glass and wheels of its own. */
function build(): Car {
  const shape = carShape();
  useShape(LMP2);
  const car = buildCar();
  useShape(shape);
  for (const child of car.group.children) if (child !== car.wheels.mesh && child !== car.windscreen) child.scale.set(WIDE, HIGH, LONG);
  const glass = buildWindscreen(28, 12, GLASS_LIFT);
  const geometry = car.windscreen.geometry as BufferGeometry;
  geometry.setAttribute('position', new Float32BufferAttribute(glass.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(glass.normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(glass.uvs, 2));
  geometry.setIndex(new Uint16BufferAttribute(glass.indices, 1));
  car.group.remove(car.wheels.mesh);
  const wheels = buildWheels();
  car.group.add(wheels.mesh);
  return { ...car, wheels };
}

export const TEST_CLASS: CarClass = { shape: TEST_SHAPE, build };
