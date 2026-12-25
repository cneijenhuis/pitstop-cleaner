import { smooth } from '../../pit/strips.ts';

/* Where the pit road of Nightona has its wall, its track and its stand, as if it went straight on and with the box at +x. Pure. */

/** The pit wall, with a place of 15 m for each team before it. */
export const WALL = { x: 4.62, wide: 0.36, high: 0.95, from: -67.5, to: 127.5 } as const;
/** The flat lane, and how far the track is built around its turns. */
export const LANE_FROM = -222;
export const LANE_TO = 280;
export const EXIT_TO = 262;
export const ENTRY_TO = 330;
/** Where the lane leaves the track and comes back to it: between them the track swings away, with grass before it. */
export const APART = { north: -98, south: 152, by: 23 } as const;
const EDGE_OF_LANE = -12.1;
/** The lower edge of the track beside the lane. */
export function lowEdge(z: number): number {
  const t = (2 * z - APART.south - APART.north) / (APART.south - APART.north);
  return EDGE_OF_LANE - APART.by * Math.max(0, 1 - t * t);
}
/** It is this wide, and rises towards its outside, most of all in the turns. */
export const WIDE = 17;
export const bankOf = (z: number): number => 0.27 + 0.28 * Math.max(smooth(40, 130, -z), smooth(95, 190, z));
export const highEdge = (z: number): number => lowEdge(z) - WIDE;
export const topOf = (z: number): number => WIDE * bankOf(z);
/** Inner edge of the lane where there is no pit wall any more: it gets narrower, and goes on at the foot of the banked turns. */
export const innerEdge = (z: number): number => 4.6 - 9.6 * (z > 0 ? smooth(WALL.to, WALL.to + 50, z) : smooth(-WALL.from, -WALL.from + 45, -z)) - 6.9 * (z > 0 ? smooth(LANE_TO - 70, LANE_TO, z) : smooth(-LANE_FROM - 60, -LANE_FROM, -z));

/** The great stand: how far along it goes, and its section from the lower edge on, as metres behind the track's wall and above it. */
export const STAND = { from: -160, to: 196, low: [5, 1.5], deck: [23, 12.5], high: [27, 17.5], top: [51, 35] } as const;
/** On the grass between lane and track, where nothing of the boxes hides it; the wheel stands outside of the last turn, right of it. */
export const PYLON = { x: -17.2, z: 118, high: 40 } as const;
export const WHEEL = { x: -14, z: 268, r: 22 } as const;
/** Boards with the name on the grass, turned to who stands at our box: middle, and width. */
export const NAMES = [{ x: -20, z: 56, wide: 14 }, { x: -17.6, z: -52, wide: 11 }] as const;
export const HOUSE = { x: 24, from: 36, to: 88, high: 15 } as const;
