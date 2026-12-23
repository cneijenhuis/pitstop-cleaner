import { DEG } from './math.ts';

export interface HandPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
}

export interface HandLayout {
  left: HandPlacement;
  right: HandPlacement;
}

/** Distance of the hands from the eye in metres. */
export const HAND_DEPTH = 0.5;
/**
 * Width of a hand with its bottle or cloth at scale 1 (metres), without the forearm: used to keep both
 * hands apart on narrow portrait screens.
 */
export const HAND_WIDTH = 0.19;
/** Largest hands on a narrow screen: the share of the screen width one hand may take. */
const HAND_SHARE = 0.36;
/** Farthest a hand sits from the middle (metres): on wide screens the arms stay a body's width apart. */
export const MAX_REACH = 0.28;

/**
 * Place the hands in camera space so they sit in the lower corners for any aspect: at most a body's
 * width apart in landscape, pulled in and scaled down in portrait. The placement point is the middle of
 * the fist on the left and the knuckles on the right; cuffs and sleeves run off the lower corners.
 */
export function handLayout(aspect: number, fovY: number): HandLayout {
  const halfH = HAND_DEPTH * Math.tan((fovY * DEG) / 2);
  const halfW = halfH * aspect;
  const portrait = aspect < 1;
  const scale = Math.min(portrait ? 1 : 0.88, (halfW * 2 * HAND_SHARE) / HAND_WIDTH);
  const ny = portrait ? -0.6 : -0.45;
  const x = Math.min((portrait ? 0.5 : 0.7) * halfW, MAX_REACH);
  return {
    left: { x: -x, y: ny * halfH, z: -HAND_DEPTH, scale },
    right: { x: portrait ? 0.56 * halfW : x, y: (ny - 0.02) * halfH, z: -HAND_DEPTH, scale },
  };
}
