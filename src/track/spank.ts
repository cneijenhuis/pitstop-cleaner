/*
 * The lane of Spank-Old-Champs, after the lower one of Spa-Francorchamps: down a hill, past the box, and then up a much
 * steeper one, through a left and a right bend. Distances are shorter and the hill is a little steeper than the real one,
 * so that it is seen from the box in every light. Pure.
 */
import type { Bend } from '../round/bends.ts';
import type { Lane } from './lane.ts';

/** From the hill in the south, around a slight right turn that hides where it comes from. */
export const DOWNHILL: Bend = { way: 1, from: 120, radius: 190, ramp: 30, until: 0.75 };
/** At the bottom to the left, up the hill to the right, and to the left again at its top. */
export const UPHILL: Bend = {
  way: -1,
  from: 62,
  radius: -95,
  ramp: 12,
  until: 0.34,
  more: [
    { from: 40, radius: 95, ramp: 14, until: 0.62 },
    { from: 122, radius: -120, ramp: 20, until: 0.5 },
  ],
};

export const SPANK: Lane = {
  entry: DOWNHILL,
  exit: UPHILL,
  slopes: [[-420, -0.02], [-260, -0.06], [-212, -0.3], [-122, -0.3], [-94, 0], [-80, 0.07], [-42, 0.07], [-14, 0], [14, 0], [52, 0.068], [150, 0.068], [220, 0.03], [420, 0.02]],
};
