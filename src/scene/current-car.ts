/*
 * The car of the shape there is, for tests that run for every class (see `cars/use-hypercar.ts`). It is imported by
 * tests alone.
 */
import { carShape } from '../cars/current.ts';
import { buildCar } from './car.ts';
import type { Car } from './car.ts';
import { CLASSES, classOf } from './classes.ts';

export const buildCurrentCar = (): Car => (carShape().id === 'lmp2' ? buildCar() : classOf(carShape().id, CLASSES).build());
