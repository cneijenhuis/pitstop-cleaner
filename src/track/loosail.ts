/*
 * The lane of Loosail, after that of Lusail: both ends of the straight turn far round to the right. Distances are shorter
 * than the real ones, so that the turns are seen from the box. Level, as the whole country is. Pure.
 */
import type { Bend } from '../round/bends.ts';
import type { Lane } from './lane.ts';

export const LAST_TURN: Bend = { way: 1, from: 152, radius: 44, ramp: 14, until: 2.2 };
export const FIRST_TURN: Bend = { way: -1, from: 82, radius: 46, ramp: 14, until: 2.3 };

export const LOOSAIL: Lane = { entry: LAST_TURN, exit: FIRST_TURN };
