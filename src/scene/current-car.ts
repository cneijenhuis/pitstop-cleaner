/*
 * The car of the shape there is, for tests that run for every class (see `cars/use-hypercar.ts`). It is imported by
 * tests alone.
 */
import { carShape } from '../cars/current.ts';
import { buildCar } from './car.ts';
import type { Car } from './car.ts';
import { buildGt3Rough } from './gt3-rough.ts';
import { CLASSES, classOf } from './classes.ts';

export function buildCurrentCar(): Car {
  const { id } = carShape();
  if (id === 'lmp2') return buildCar();
  // The GT3 is not offered yet: a plain model of it (see `cars/gt3-rough.ts`).
  return id === 'gt3' ? buildGt3Rough() : classOf(id, CLASSES).build();
}
