/*
 * Which side is which. The car drives towards -z, so +x is on its right. Everything that stands, sounds or works on
 * one side of it takes its sign from here. Pure.
 */

export type Side = 1 | -1;

/** The side of the garages, and of the fuel port. */
export const GARAGE: Side = 1;
/** The side of the lane, the pit wall and the main straight; the player stands there too. */
export const TRACK = -GARAGE as Side;
