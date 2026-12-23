/* The numbers that decide how the tools feel; tuned against the scripted stops (tools.test.ts). */

/** Spray: a round patch this far around the aimed point (mm), full inside half of it. */
export const SPRAY_RADIUS = 85;
/** Seconds until the middle is fully wet. */
export const SPRAY_FILL = 0.4;

/** Seconds on fully wet glass that make `soak` 1. */
export const SOAK_TIME = 2.5;
/** The soak at which each kind is fully loose. */
export const NEED = { dust: 0.12, smear: 0.12, rubber: 0.4, bugs: 1 } as const;

/** Cloth: extent along the stroke and across it, and the radius of its corners (mm). */
export const CLOTH_LENGTH = 140;
export const CLOTH_WIDTH = 200;
export const CLOTH_CORNER = 25;
/** Share taken by a whole cloth length passing over a cell: loosened, and dry by kind. */
export const LOOSE_RATE = 0.97;
export const DRY_RATE = { dust: 0.35, rubber: 0.25, bugs: 0.1 } as const;
/** A press without moving counts as this much path (mm). */
export const PRESS_LENGTH = 40;
/** Smear laid down per cloth length over dry dirt, per unit of how much that dirt blocks the view. */
export const SMEAR_GAIN = 2.6;
/** Less fluid than this is gone, and less smear once no new one is being laid: nobody could see it. */
export const DRY_FLUID = 0.05;
export const FAINT_SMEAR = 0.05;
