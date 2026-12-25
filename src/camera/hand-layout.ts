import { carShape } from '../cars/current.ts';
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
  /** How much further out and down both are held beside the car (metres), so that the board before its nose stays in sight. */
  aside: { x: number; y: number };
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

/** How the hand of the active tool is held at rest, and the other one: higher and nearer, or lower (metres). */
const ACTIVE = { up: 0.022, size: 1.06 };
const PASSIVE = { up: -0.052, size: 0.92 };

/**
 * A hand's resting place with its tool chosen (`chosen` 1), not chosen (-1), or with no choice to show (0, away
 * from the hood); beyond -1 it moves on in the same way. Writes into `out`.
 */
export function restingPlace(place: HandPlacement, chosen: number, out: HandPlacement): void {
  const to = chosen > 0 ? ACTIVE : PASSIVE;
  const t = Math.abs(chosen);
  out.scale = place.scale * (1 + (to.size - 1) * t);
  out.x = place.x;
  out.y = place.y + to.up * place.scale * t;
  out.z = place.z;
}

/**
 * Place the hands in camera space so they sit in the lower corners for any aspect: at most a body's
 * width apart in landscape, pulled in and scaled down in portrait. The placement point is the middle of
 * the fist on the left and the knuckles on the right; cuffs and sleeves run off the lower corners. Before a glass
 * one kneels at (`wide`), which fills a wide screen, they are held out at its edges and lower, clear of the corners.
 */
export function handLayout(aspect: number, fovY: number, wide = carShape().cleanerPose === 'kneel'): HandLayout {
  const halfH = HAND_DEPTH * Math.tan((fovY * DEG) / 2);
  const halfW = halfH * aspect;
  const portrait = aspect < 1;
  const scale = Math.min(portrait ? 1 : 0.88, (halfW * 2 * HAND_SHARE) / HAND_WIDTH);
  const usual = { x: Math.min((portrait ? 0.5 : 0.7) * halfW, MAX_REACH), ny: portrait ? -0.6 : -0.45 };
  // Out at the edges only on the hood: beside the car they are where they always are, or they would hide the board.
  const out = wide && !portrait;
  const x = out ? 0.86 * halfW : usual.x;
  const ny = out ? -0.66 : usual.ny;
  return {
    left: { x: -x, y: ny * halfH, z: -HAND_DEPTH, scale },
    right: { x: portrait ? 0.56 * halfW : x, y: (ny - 0.02) * halfH, z: -HAND_DEPTH, scale },
    aside: portrait ? { x: 0, y: -0.12 * halfH } : { x: 0.12 * halfH + usual.x - x, y: (usual.ny - ny - 0.05) * halfH },
  };
}
