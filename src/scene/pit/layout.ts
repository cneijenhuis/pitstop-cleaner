/* Where every pit lane has its lines and edges: car, crew and player depend on them. +x is towards the garages (see sides.ts). Pure. */

/** Edges of the ground, and of what is painted on it (m from the middle of the car). */
export const EDGE = { garage: 4.6, whiteLine: 1.8, bandIn: -2.2, bandOut: -3.7, dashes: [-7.1, -8.2], edgeLine: -11.4, wall: -11.8 } as const;
/** One team's place along the lane (m); every length on the ground fits into it. A place begins at any multiple of it. */
export const PLACE = 15;

/** Which team has the place around `z`: ours is at 0. */
export function teamAt(z: number): number {
  const place = Math.round(z / PLACE);
  return place === 0 ? 0 : (((place % 3) + 3) % 3) + 1;
}
