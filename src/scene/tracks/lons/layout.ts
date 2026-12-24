/* How far the pit lane of Me Lons goes, and its painted band. Pure. */

/** The garages stand from here to there. */
export const LANE_FROM = -45;
export const LANE_TO = 100;
/** So far away from our box the lane itself goes on, around its turns (see `track/lons.ts`). */
export const ENTRY_TO = 356;
export const EXIT_TO = 370;
/** The blue stretch of the painted band within a place; the rest is yellow. */
export const BLUE = { from: 1.4, to: 8.4 } as const;
