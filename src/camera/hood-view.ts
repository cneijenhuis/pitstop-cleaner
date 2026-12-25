import type { CarShape } from '../cars/shape.ts';

/** How the glass is looked at from the hood, beyond the usual look down at it from `HOOD_PITCH`. */
export interface HoodView {
  /** Height of the eyes above the middle of the glass (metres): the pitch follows from it. */
  rise?: number;
  /** On an upright screen the glass sits this far below the middle, as a share of half the height: under the thumb. */
  low: number;
}

/**
 * Lying on the nose one looks down at the glass. Kneeling before an upright glass the eyes are no higher than a
 * kneeling head, so the look is flatter.
 */
export const hoodViewOf = ({ cleanerPose }: Pick<CarShape, 'cleanerPose'>): HoodView =>
  cleanerPose === 'kneel' ? { rise: 0.65, low: 0.16 } : { low: 0 };
