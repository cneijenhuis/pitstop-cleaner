/*
 * A class only for tests (see `cars/test-shape.ts`), to prove that nothing outside a car's builder knows the LMP2.
 * It is imported by tests alone, so it is in no build and reaches no player. Its body is the LMP2's, stretched: good
 * enough to keep clear of. The cockpit in it is made for its shape.
 */
import { Float32BufferAttribute, Mesh, Uint16BufferAttribute } from 'three';
import type { BufferGeometry } from 'three';
import { carShape, useShape } from '../cars/current.ts';
import { HYPERCAR } from '../cars/hypercar.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { TEST_SHAPE } from '../cars/test-shape.ts';
import { buildCar } from './car.ts';
import type { Car } from './car.ts';
import type { CarClass } from './classes.ts';
import { buildCockpit } from './cockpit.ts';
import { buildHypercar } from './hypercar/car.ts';
import { buildWheels } from './wheels.ts';
import { GLASS_LIFT, buildWindscreen } from './windscreen.ts';

const [WIDE, HIGH, LONG] = [TEST_SHAPE.halfWidth / LMP2.halfWidth, TEST_SHAPE.height / LMP2.height, TEST_SHAPE.halfLength / LMP2.halfLength];

/** The LMP2's body stretched to the measures of `TEST_SHAPE`, with the glass and wheels of its own. */
function build(): Car {
  const shape = carShape();
  useShape(LMP2);
  const car = buildCar();
  useShape(shape);
  // Baked into the geometry, which tests read as it is.
  car.group.remove(car.wheels.mesh);
  car.group.traverse((o) => {
    o.position.set(o.position.x * WIDE, o.position.y * HIGH, o.position.z * LONG);
    if (o instanceof Mesh && o !== car.windscreen) (o.geometry as BufferGeometry).scale(WIDE, HIGH, LONG);
  });
  const glass = buildWindscreen(28, 12, GLASS_LIFT);
  const geometry = car.windscreen.geometry as BufferGeometry;
  geometry.setAttribute('position', new Float32BufferAttribute(glass.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(glass.normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(glass.uvs, 2));
  geometry.setIndex(new Uint16BufferAttribute(glass.indices, 1));
  const wheels = buildWheels();
  car.group.add(wheels.mesh);
  // What is inside follows the shape by itself, as a builder of its own would have it: moved, not stretched.
  const cockpit = buildCockpit();
  car.group.remove(car.group.getObjectByName('cockpit')!);
  car.group.add(cockpit.group);
  return {
    ...car,
    wheels,
    reflect(env) {
      car.reflect(env);
      cockpit.reflect(env);
    },
  };
}

export const TEST_CLASS: CarClass = { shape: TEST_SHAPE, build };
export { TEST_SHAPE };

/** The car of the shape there is, for tests that run for every class. */
export const buildCurrentCar = (): Car => (carShape() === TEST_SHAPE ? build() : carShape() === HYPERCAR ? buildHypercar() : buildCar());
