/* What the course of a pit lane is, apart from everything that stands along it: its turns and its heights. Pure. */
import type { Bend } from '../round/bends.ts';

export interface Lane {
  /** The turns it comes out of, south of our box, and those it leads into, north of it. */
  readonly entry: Bend;
  readonly exit: Bend;
  /**
   * How steep it is at places along it (m; height gained per metre towards +z), in between as evenly as it goes, and
   * beyond the last as at the last. Level around our box. Left out: level everywhere.
   */
  readonly slopes?: readonly (readonly [z: number, slope: number])[];
}

export interface Rise {
  /** Height of the ground at a place along the lane (m), 0 at our box, and how much it gains per metre towards +z. */
  height(z: number): number;
  slope(z: number): number;
}

const rises = new WeakMap<Lane, Rise>();

/** The heights of a lane, or null if it is level. */
export function riseOf(lane: Lane): Rise | null {
  const { slopes } = lane;
  if (!slopes) return null;
  let rise = rises.get(lane);
  if (rise) return rise;
  const last = slopes.length - 1;
  const [first, end] = [slopes[0]!, slopes[last]!];
  // Heights at the places given, from the first on; then moved so that our box is at 0.
  const heights = [0];
  for (let i = 1; i <= last; i++) {
    const [[a, from], [b, to]] = [slopes[i - 1]!, slopes[i]!];
    heights.push(heights[i - 1]! + ((b - a) * (from + to)) / 2);
  }
  const at = (z: number) => {
    if (z <= first[0]) return (z - first[0]) * first[1];
    if (z >= end[0]) return heights[last]! + (z - end[0]) * end[1];
    let i = 1;
    while (z > slopes[i]![0]) i++;
    const [[a, from], [b, to]] = [slopes[i - 1]!, slopes[i]!];
    return heights[i - 1]! + (z - a) * (from + ((to - from) * (z - a)) / (b - a) / 2);
  };
  const box = at(0);
  rise = {
    height: (z) => at(z) - box,
    slope(z) {
      if (z <= first[0]) return first[1];
      if (z >= end[0]) return end[1];
      let i = 1;
      while (z > slopes[i]![0]) i++;
      const [[a, from], [b, to]] = [slopes[i - 1]!, slopes[i]!];
      return from + ((to - from) * (z - a)) / (b - a);
    },
  };
  rises.set(lane, rise);
  return rise;
}
