import { WELL, assembleCar, trim } from '../car.ts';
import type { Car } from '../car.ts';
import { bodywork } from './body.ts';
import { createHyperLivery, createHyperRoughness } from './livery.ts';
import { lamps, trimmings } from './trim.ts';

/*
 * The Hypercar: a closed prototype of the class of 2023, lower and wider than the LMP2. A wide, smooth hood lies
 * between two high front arches that are open on top; the cabin is a narrow bubble with a long fin behind it.
 */
export function buildHypercar(): Car {
  const { body, inside } = bodywork();
  return assembleCar({ body, map: createHyperLivery(), roughnessMap: createHyperRoughness(), trim: [trim(inside, WELL), ...trimmings()], lamps: lamps() });
}
