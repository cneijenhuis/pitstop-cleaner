/* Where the pit lane of Spank-Old-Champs has its buildings and edges, as if it went straight on. Pure. */

/** The pit building stands from here to there, along whole places of the teams and a pavilion at its lower end. */
export const LANE_FROM = -45;
export const GARAGES_FROM = -30;
export const LANE_TO = 112.5;
/** The pit wall ends here in the north; lane and track are one road from there on. */
export const WALL_END = -58;
export const JOINED = -88;
/** The lane is built as far as this around its bends. */
export const ENTRY_TO = 318;
export const EXIT_TO = 330;
/** Edges of the track beside the lane, of the grass behind it, and the guard rail. */
export const TRACK = { near: -12.9, far: -24.5, rail: -33.5 } as const;
/** The tower, so far up the lane that it is seen beside the gear over the boxes, also upright; and the bridge across lane and track. */
export const TOWER = { x: 9.9, z: 107.5, r: 5.9 } as const;
export const BRIDGE = 78;
/** The covered stand on the other side. */
export const STAND = { from: 26, to: 88, front: -37, back: -53 } as const;
