/*
 * The lane of the Neubürgerring, after that of the Nürburgring's Grand Prix course: out of a tight right turn behind
 * the pit building, and after a slight curve to the left into another one. Distances are shorter than the real ones, so that
 * the turns are seen from the box. Pure.
 */
import type { Bend } from '../round/bends.ts';
import type { Lane } from './lane.ts';

export const LAST_TURN: Bend = { way: 1, from: 158, radius: 45, ramp: 14, until: 2.1 };
export const FIRST_TURN: Bend = { way: -1, from: 54, radius: -420, ramp: 16, until: 0.1, more: [{ from: 66, radius: 42, ramp: 12, until: 2.3 }] };

export const NEUBUERGER: Lane = {
  entry: LAST_TURN,
  exit: FIRST_TURN,
  // Beyond the pit lane it rises a little towards the first turn: on the level it would not be seen from the box.
  slopes: [[-260, -0.034], [-104, -0.034], [-76, 0], [0, 0]],
};
