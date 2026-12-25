import { LMP2 } from '../cars/lmp2.ts';
import type { CarShape, ClassId } from '../cars/shape.ts';
import { buildCar } from './car.ts';
import type { Car } from './car.ts';

/*
 * The classes: the measures of each car and what builds it. Crew, player, replay and round read the measures and
 * know no class by name.
 */
export interface CarClass {
  shape: CarShape;
  /** The car with all it shows. Only to be called while its shape is the current one (see `cars/current.ts`). */
  build(): Car;
}

/** The classes that are offered, in the order of the menu: GT3, LMP2, Hypercar. One is here once its car is built. */
export const CLASSES: readonly CarClass[] = [{ shape: LMP2, build: buildCar }];

export const classOf = (id: ClassId, classes: readonly CarClass[] = CLASSES): CarClass => classes.find((c) => c.shape.id === id) ?? classes[0]!;
