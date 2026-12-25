import type { Texture } from 'three';
import type { Lane } from '../../track/lane.ts';
import type { TrackId } from '../../track/list.ts';
import type { Piece } from '../pit/ground.ts';
import type { Paint } from '../pit/paint.ts';
import type { LightingParams } from '../time-of-day.ts';

/** Two opposite corners of a block, with +x towards the garages. */
export type Block = readonly [low: readonly [number, number, number], high: readonly [number, number, number]];

/** Soft light around a lamp, as an upright disc across the lane: its middle, half its size, its strength. */
export type Halo = (x: number, y: number, z: number, rx: number, ry: number, strength: number) => void;
/** A point of light that is there at night only: its middle, half its size, its strength; `random` makes some of them warm. */
export type Spark = (x: number, y: number, z: number, r: number, bright: number, random: () => number) => void;

/**
 * A track, as far as the scene is concerned: the course of its pit lane, and what lies and stands along it. Car, crew,
 * player, timetable, dirt and score know nothing of it; they need the edges in `pit/layout.ts` and the things of our own
 * box in `pit/workplace.ts`, which are the same everywhere. All places are given with +x towards the garages and as if the
 * lane went straight on.
 */
export interface Track {
  readonly id: TrackId;
  /**
   * The box is on the left of the car. The track is described as every other and shown mirrored (see `sides.ts`).
   * For its scenery:
   * - The garages are towards +x. Mirror nothing yourself: sun blocks, glow and sparks neither.
   * - One word to a face of `paint.sign`: each face is turned by itself.
   * - `lanePicture(mirrored)` turns each word about its own centre.
   * - Text painted any other way is not turned.
   * - The sun is not mirrored.
   */
  readonly mirrored?: boolean;
  readonly lane: Lane;
  /** The lane is built from here to there, and garages with lamps stand between these two places (m along the lane). */
  readonly reach: readonly [from: number, to: number];
  readonly garages: readonly [from: number, to: number];
  /** Large buildings, which keep the sun off all that is painted. The hour can make the garages lower than they are. */
  readonly sun: { readonly garages: Block; readonly roof: Block | null; readonly stands: Block };
  /** The sheet with all signs (`pit/signs.ts`), and the picture of one team's place on the ground. */
  signs(): Texture;
  /** `mirrored`: it will be seen in a mirror, so words are to be painted backwards. */
  lanePicture(mirrored?: boolean): Texture;
  layGround(piece: Piece): void;
  /** How strongly light from masts around the track falls on the lane at night, beside that of the lamps over the boxes. */
  readonly flood?: number;
  /** The ground does not shine in a low sun, which would wash out the paint on it. */
  readonly matt?: boolean;
  /** The light at hours of its own, those of its race. At all others it has the light of every track. */
  readonly hours?: readonly LightingParams[];
  /** Everything that stands around, and the lamps that shine. */
  build(paint: Paint, lamps: Paint): void;
  glow(halo: Halo, spark: Spark): void;
}
