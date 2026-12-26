import type { CarShape } from '../cars/shape.ts';

/**
 * How far below the middle of an upright screen the glass sits on the hood, as a share of half the height: a wide,
 * low glass belongs under the thumb, not high up with the empty hood below it.
 */
export const hoodLowOf = ({ cleanerPose }: Pick<CarShape, 'cleanerPose'>): number => (cleanerPose === 'kneel' ? 0.16 : 0);
