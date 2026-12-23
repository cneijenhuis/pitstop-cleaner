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

/**
 * Place the hands in camera space so they sit in the lower corners for any aspect: pushed towards the
 * outer edges in landscape, pulled in and scaled down in portrait. The placement point is the middle of
 * the fist on the left and the knuckles on the right; cuffs and sleeves run off the lower corners.
 */
export function handLayout(aspect: number, fovY: number): HandLayout {
  const halfH = HAND_DEPTH * Math.tan((fovY * DEG) / 2);
  const halfW = halfH * aspect;
  const portrait = aspect < 1;
  const scale = Math.min(portrait ? 1 : 0.88, (halfW * 2 * HAND_SHARE) / HAND_WIDTH);
  const ny = portrait ? -0.6 : -0.45;
  const nx = portrait ? 0.5 : 0.7;
  return {
    left: { x: -nx * halfW, y: ny * halfH, z: -HAND_DEPTH, scale },
    right: { x: (portrait ? 0.56 : nx) * halfW, y: (ny - 0.02) * halfH, z: -HAND_DEPTH, scale },
  };
}
