import { LMP2 } from './lmp2.ts';
import type { CarShape } from './shape.ts';

/*
 * The class of the car there is: one at a time, as with the lane of a track (`driveOn`). A module that keeps anything
 * worked out from the measures gives that work to `onShape`: it is done at once, and again for every other class,
 * in the order of the modules' dependencies. Pure.
 */

let current: CarShape = LMP2;
const fits: ((shape: CarShape) => void)[] = [];

export const carShape = (): CarShape => current;

export function onShape(fit: (shape: CarShape) => void): void {
  fits.push(fit);
  fit(current);
}

export function useShape(next: CarShape): void {
  if (next === current) return;
  current = next;
  for (const fit of fits) fit(next);
}
