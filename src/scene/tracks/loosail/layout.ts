/* Where the pit lane of Loosail has its buildings and edges, as if it went straight on. Pure. */

/** The garages; and the blocks of upper floors with a roof of their own over them, one behind the other. */
export const GARAGES_FROM = -42.5;
export const GARAGES_TO = 122.5;
export const BLOCKS = [[-42.5, 17.5], [27.5, 72.5], [82.5, 122.5]] as const;
/** The open pavilions on slanting columns, at both ends of the building. */
export const PAVILIONS = [[-63, -42.5], [122.5, 143]] as const;
/** Front edges of the slabs over the garages and over the first floor, and of the roof; and their heights. */
export const SLAB = { x: 2.9, y: 3.72 } as const;
export const UPPER = { x: 1.6, y: 7.2 } as const;
export const ROOF = { x: -0.6, y: 11 } as const;
export const LANE_FROM = -45;
export const LANE_TO = 127.5;
/** The wall with its fence, and where lane and track have become one road beyond its ends. */
export const WALL_FROM = -58;
export const WALL_TO = 132;
export const JOINED = { north: -96, south: 178 } as const;
export const FENCE = 4.3;
/** The lane is built as far as this around its turns. */
export const ENTRY_TO = 286;
export const EXIT_TO = 240;
/** Edges of the track beside the lane, and the wall before the stand. */
export const TRACK = { near: -15.4, far: -27.4, rail: -30 } as const;
export const STAND = { from: -50, to: 112, front: -34, back: -54, roof: 15 } as const;
/** The board over the track with the name. */
export const GANTRY = { z: 64, low: 6, high: 8.4 } as const;
/** Floodlight masts: their feet and height. */
export const MASTS = [[-37, 160], [-62, 122], [-60, 40], [-60, -30], [-40, -104], [-62, -84], [20, 168], [30, -92]] as const;
export const MAST = 40;
