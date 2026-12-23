import { sectionTrack } from './loft.ts';

/** Front-most point of the car (z, metres). */
export const NOSE_Z = -2.375;
/** Front end of the hood, just behind the splitter edge. */
export const HOOD_Z = -2.285;

/** Half width near the tip, along a quarter ellipse, so the nose is round in plan. */
const TIP: [number, number][] = [0.02, 0.036, 0.052, 0.068, 0.086, 0.106, 0.126, 0.143, 0.157].map((hw) => [HOOD_Z + 0.075 * (1 - Math.sqrt(1 - (hw / 0.172) ** 2)), hw]);
TIP[0] = [HOOD_Z, 0.02];
/** Stations needed to keep the tip round. */
export const TIP_STATIONS = TIP.map(([z]) => z);

/**
 * The narrow hood between the front fender pods, from the nose lip to the windscreen, rising in one
 * continuous line. It carries on under the glass, whose lower edge is where the two surfaces meet, so
 * it is shared by the bodywork (`car.ts`) and the glass (`windscreen.ts`). Pure: no Three.js.
 */
export const hoodSection = sectionTrack({
  hw: [...TIP, [-2.2, 0.173], [-2.1, 0.205], [-2.0, 0.235], [-1.8, 0.275], [-1.6, 0.31], [-1.4, 0.342], [-1.2, 0.385], [-1.0, 0.43], [-0.8, 0.432], [-0.65, 0.41], [-0.45, 0.36]],
  yt: [[HOOD_Z, 0.205], [-2.25, 0.25], [-2.2, 0.302], [-2.1, 0.375], [-2.0, 0.43], [-1.8, 0.512], [-1.6, 0.572], [-1.4, 0.62], [-1.2, 0.658], [-1.15, 0.667], [-1.0, 0.676], [-0.82, 0.674], [-0.7, 0.65], [-0.58, 0.59], [-0.45, 0.49]],
  yb: [[HOOD_Z, 0.168], [-2.2, 0.16], [-2.0, 0.15], [-0.7, 0.2]],
  ym: [[HOOD_Z, 0.188], [-2.25, 0.222], [-2.2, 0.27], [-2.1, 0.338], [-2.0, 0.39], [-1.8, 0.468], [-1.6, 0.525], [-1.4, 0.565], [-1.2, 0.56], [-1.0, 0.47], [-0.7, 0.45]],
  n: [[HOOD_Z, 2.4], [-1.6, 2.6], [-1.2, 4.5], [-1.0, 7.5], [-0.8, 7.5], [-0.45, 5]],
  nb: [[HOOD_Z, 4], [-0.7, 8]],
});
