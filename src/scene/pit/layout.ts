/* Where the pit lane has its lines and edges. +x is towards the garages (see sides.ts). Pure. */

/** Edges of the ground, and of what is painted on it (m from the middle of the car). */
export const EDGE = { garage: 4.6, whiteLine: 1.8, bandIn: -2.2, bandOut: -3.7, dashes: [-7.1, -8.2], edgeLine: -11.4, wall: -11.8 } as const;
/** One team's place along the lane (m); every length on the ground fits into it. */
export const PLACE = 15;
/** The garages stand from here to there. */
export const LANE_FROM = -45;
export const LANE_TO = 100;
/** So far away from our box the lane itself goes on, around its turns (see `round/bends.ts`). */
export const ENTRY_TO = 356;
export const EXIT_TO = 370;
/** The blue stretch of the painted band within a place; the rest is yellow. */
export const BLUE = { from: 1.4, to: 8.4 } as const;
