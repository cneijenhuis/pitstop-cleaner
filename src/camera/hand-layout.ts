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
/** Width of a hand model at scale 1 (metres), used to keep both hands inside narrow portrait screens. */
export const HAND_WIDTH = 0.13;

/**
 * Place the hands in camera space so they sit in the lower corners for any aspect: pushed towards
 * the outer edges in landscape, pulled in and scaled down in portrait.
 */
export function handLayout(aspect: number, fovY: number): HandLayout {
  const halfH = HAND_DEPTH * Math.tan((fovY * DEG) / 2);
  const halfW = halfH * aspect;
  const scale = Math.min(1, (halfW * 0.5) / HAND_WIDTH);
  const nx = aspect < 1 ? 0.6 : 0.74;
  const ny = aspect < 1 ? -0.8 : -0.68;
  return {
    left: { x: -nx * halfW, y: ny * halfH, z: -HAND_DEPTH, scale },
    right: { x: nx * halfW, y: ny * halfH, z: -HAND_DEPTH, scale },
  };
}
