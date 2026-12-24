/*
 * The points of a stop, from its record alone. Pure.
 */

/** Cleaned share to points, straight lines between: the last few percent count most. */
export const CURVE: readonly (readonly [share: number, points: number])[] = [
  [0, 0],
  [0.9, 50],
  [0.96, 75],
  [0.98, 88],
  [0.998, 100],
];
export const OVERRUN_POINTS = 10;
export interface Score {
  clean: number;
  /** Zero or negative, as is `overrun`. */
  smears: number;
  overrun: number;
  total: number;
}

/** Sums of fixed steps are not exact. */
const EPS = 1e-6;

/** Whole points for a cleaned share of 0 to 1, rounded down. */
export function points(share: number): number {
  let [x, y] = CURVE[0]!;
  for (const [nextX, nextY] of CURVE) {
    if (share < nextX - EPS * 0.01) return Math.floor(y + ((Math.max(share, x) - x) / (nextX - x)) * (nextY - y) + EPS);
    [x, y] = [nextX, nextY];
  }
  return y;
}

export function score({ coverage, quality, overrun }: { coverage: number; quality: number; overrun: number }): Score {
  const clean = points(coverage);
  // As if the smeared share of the glass had not been cleaned.
  const smears = points(coverage * quality) - clean;
  // Every second that has begun. `0 -` rather than `-`: never a negative zero.
  const late = 0 - OVERRUN_POINTS * Math.max(0, Math.ceil(overrun - EPS));
  const total = Math.max(0, clean + smears + late);
  return { clean, smears, overrun: late, total };
}
