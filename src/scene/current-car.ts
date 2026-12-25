/*
 * The car of the shape there is, for tests that run for every class (see `cars/use-hypercar.ts`). It is imported by
 * tests alone.
 */
import { carShape } from '../cars/current.ts';
import { GT3 } from '../cars/gt3.ts';
import { buildCar } from './car.ts';
import type { Car } from './car.ts';
import { buildGt3 } from './gt3/car.ts';
import { CLASSES, classOf } from './classes.ts';

export function buildCurrentCar(): Car {
  const { id } = carShape();
  if (id === 'lmp2') return buildCar();
  // The GT3 is not offered yet.
  return carShape() === GT3 ? buildGt3() : classOf(id, CLASSES).build();
}
