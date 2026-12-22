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
  hw: [[HOOD_Z, 0.1], [-2.275, 0.14], [-2.25, 0.168], [-2.2, 0.195], [-1.95, 0.255], [-1.6, 0.325], [-1.2, 0.402], [-1.0, 0.43], [-0.8, 0.432], [-0.65, 0.41], [-0.45, 0.36]],
  yt: [[HOOD_Z, 0.225], [-2.275, 0.262], [-2.25, 0.296], [-2.2, 0.329], [-1.95, 0.427], [-1.6, 0.548], [-1.3, 0.638], [-1.15, 0.667], [-1.0, 0.676], [-0.82, 0.674], [-0.7, 0.65], [-0.58, 0.59], [-0.45, 0.49]],
  yb: [[HOOD_Z, 0.09], [-2.0, 0.12], [-0.7, 0.2]],
  ym: [[HOOD_Z, 0.17], [-2.2, 0.2], [-2.0, 0.27], [-1.6, 0.36], [-1.2, 0.44], [-0.7, 0.45]],
  n: [[HOOD_Z, 3.5], [-2.2, 5.5], [-2.0, 7.5], [-0.8, 7.5], [-0.45, 5]],
  nb: [[HOOD_Z, 4], [-0.7, 8]],
});
