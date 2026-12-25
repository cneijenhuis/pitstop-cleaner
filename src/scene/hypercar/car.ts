import type { BufferGeometry } from 'three';
import { splitBy } from '../cut.ts';
import { WELL, assembleCar, trim } from '../car.ts';
import type { Car } from '../car.ts';
import { bodywork } from './body.ts';
import { createHyperLivery, createHyperRoughness } from './livery.ts';
import { lamps, trimmings } from './trim.ts';

/*
 * The Hypercar: a closed prototype of the class of 2023, lower and wider than the LMP2. A wide, smooth hood lies
 * between two high front arches that are open on top; the cabin is a narrow bubble with a long fin behind it.
 */
/** Black round the wheels; behind them, where the end of the arch stands clear of the flank, its back shows and is painted. */
function lining(inside: BufferGeometry) {
  const { inside: end, outside } = splitBy(inside, (x, _, z) => Math.min(z + 1.27, -0.8 - z, Math.abs(x) - 0.5));
  return [trim(outside, WELL), trim(end, 0x07626a)];
}

export function buildHypercar(): Car {
  const { body, inside } = bodywork();
  return assembleCar({ body, map: createHyperLivery(), roughnessMap: createHyperRoughness(), trim: [...lining(inside), ...trimmings()], lamps: lamps() });
}
