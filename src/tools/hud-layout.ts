import { DEG } from '../camera/math.ts';
import { HAND_WIDTH, handLayout, restingPlace } from '../camera/hand-layout.ts';
import type { HandPlacement } from '../camera/hand-layout.ts';
import type { Tool } from './controls.ts';

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Smallest touch target in CSS pixels. */
export const MIN_TARGET = 44;
/** The hop-off button sits in the top right corner, this far from the safe area's edges. */
export const HOP_OFF = { width: 76, height: 44, margin: 8 };
/** Share of the drawn hand's width a button covers: the rest of the glass below it stays free. */
const COVER = 0.75;

/** Where the two tool buttons lie over the resting hands, in canvas pixels: that of the active tool is held higher. */
export function toolButtons(width: number, height: number, fovY: number, active: Tool): { bottle: Rect; cloth: Rect } {
  const layout = handLayout(width / height, fovY);
  const tan = Math.tan((fovY * DEG) / 2);
  const rect = (base: HandPlacement, tool: Tool): Rect => {
    const hand = { ...base };
    restingPlace(base, tool === active ? 1 : -1, hand);
    const perMetre = height / 2 / (-hand.z * tan);
    const size = Math.max(MIN_TARGET, HAND_WIDTH * hand.scale * perMetre * COVER);
    // The placement is the fist. The cloth's button is larger: it also covers the cloth hanging out of it.
    const [aside, up, w, h] = tool === 'cloth' ? [0.65, 0.4, 1.2, 1.25] : [0.5, 0.4, 1, 1];
    const x = width / 2 + hand.x * perMetre - size * aside;
    const y = height / 2 - hand.y * perMetre - size * up;
    return {
      left: Math.min(width - size * w, Math.max(0, x)),
      top: Math.min(height - size * h, Math.max(0, y)),
      width: size * w,
      height: size * h,
    };
  };
  return { bottle: rect(layout.left, 'spray'), cloth: rect(layout.right, 'cloth') };
}
