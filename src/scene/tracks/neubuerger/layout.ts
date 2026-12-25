/* Where the pit lane of the Neubürgerring has its buildings and edges, as if it went straight on. Pure. */

/** The garages, and the paving before them. */
export const GARAGES_FROM = -40;
export const GARAGES_TO = 100;
export const LANE_FROM = -45;
export const LANE_TO = 112.5;
/** The pit wall, and where lane and track have become one road beyond its ends. */
export const WALL_FROM = -64;
export const WALL_TO = 126;
export const JOINED = { north: -104, south: 180 } as const;
/** The lane is built as far as this around its turns. */
export const ENTRY_TO = 290;
export const EXIT_TO = 252;
/** Edges of the track beside the lane, and the wall before the stand. */
export const TRACK = { near: -15.4, far: -27.2, rail: -29.6 } as const;
/** The round towers at both ends of the building: the southern one leans out over the lane. */
export const TOWERS = { south: { x: 6.2, z: 112, r: 9 }, north: { x: 11.4, z: -50, r: 7.4 } } as const;
export const BRIDGE = 74;
export const STAND = { from: -46, to: 104, front: -31, back: -57 } as const;
/** The hill with the ruin. */
export const CASTLE = { x: -35, z: 248, y: 32 } as const;
