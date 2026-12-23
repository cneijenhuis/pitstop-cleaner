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
    // The placement is the top of the fist: the button reaches a little further down than up.
    const x = width / 2 + hand.x * perMetre - size / 2;
    const y = height / 2 - hand.y * perMetre - size * 0.4;
    return {
      left: Math.min(width - size, Math.max(0, x)),
      top: Math.min(height - size, Math.max(0, y)),
      width: size,
      height: size,
    };
  };
  return { bottle: rect(layout.left, 'spray'), cloth: rect(layout.right, 'cloth') };
}
