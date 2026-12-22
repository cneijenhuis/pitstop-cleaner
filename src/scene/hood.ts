import { sectionTrack } from './loft.ts';

/** Front-most point of the car (z, metres). */
export const NOSE_Z = -2.375;
/** Front end of the hood, just behind the splitter edge. */
export const HOOD_Z = -2.285;

/**
 * The narrow hood between the front fender pods, from the nose lip to the windscreen, rising in one
 * continuous line. It carries on under the glass, whose lower edge is where the two surfaces meet, so
 * it is shared by the bodywork (`car.ts`) and the glass (`windscreen.ts`). Pure: no Three.js.
 */
export const hoodSection = sectionTrack({
  hw: [[HOOD_Z, 0.13], [-2.265, 0.165], [-2.2, 0.2], [-1.95, 0.25], [-1.6, 0.31], [-1.2, 0.38], [-1.0, 0.41], [-0.82, 0.418], [-0.6, 0.33]],
  yt: [[HOOD_Z, 0.25], [-2.265, 0.29], [-2.2, 0.332], [-1.95, 0.425], [-1.6, 0.545], [-1.3, 0.638], [-1.15, 0.68], [-1.0, 0.7], [-0.82, 0.705], [-0.6, 0.58]],
  yb: [[HOOD_Z, 0.17], [-2.0, 0.14], [-0.7, 0.2]],
  ym: [[HOOD_Z, 0.205], [-2.2, 0.235], [-2.0, 0.28], [-1.6, 0.4], [-1.2, 0.47], [-0.7, 0.45]],
  n: [[HOOD_Z, 2.6], [-2.0, 3.4], [-1.2, 3.1], [-0.9, 2.6], [-0.7, 2.5]],
  nb: [[HOOD_Z, 4], [-0.7, 8]],
});
