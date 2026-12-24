/* What the course of a pit lane is, apart from everything that stands along it: its turns. Pure. */
import type { Bend } from '../round/bends.ts';

export interface Lane {
  /** The turn it comes out of, south of our box, and the one it leads into, north of it. */
  readonly entry: Bend;
  readonly exit: Bend;
}
