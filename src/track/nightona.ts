/*
 * The pit road of Nightona, after that of Daytona: level, out of a wide banked turn and into another one. Both go to the
 * left there; the lane is planned with its box on the right and shown mirrored (`sides.ts`), so here they go to the right.
 * Distances are shorter than the real ones, so that the turns are seen from the box. Pure.
 */
import type { Bend } from '../round/bends.ts';
import type { Lane } from './lane.ts';

export const LAST_TURN: Bend = { way: 1, from: 138, radius: 130, ramp: 40, until: 1.7 };
export const FIRST_TURN: Bend = { way: -1, from: 78, radius: 120, ramp: 36, until: 1.8 };

export const NIGHTONA: Lane = { entry: LAST_TURN, exit: FIRST_TURN };
