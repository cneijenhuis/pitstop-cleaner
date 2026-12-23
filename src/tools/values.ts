/* The numbers that decide how the tools feel; tuned against the scripted stops (tools.test.ts). */

/** Spray: a round patch this far around the aimed point (mm), full inside half of it. */
export const SPRAY_RADIUS = 125;
/** One press of the pump: how long it sprays (s), and the shortest pause before the next can start:
 * the lever has to come back and the bottle has to move on. Two squirts per second. */
export const SQUIRT_TIME = 0.15;
export const SQUIRT_GAP = 0.35;
/** Fluid one squirt adds in the middle of its patch: a little more than it takes to be fully wet. */
export const SQUIRT_FLUID = 1.1;

/** The arm moves the cloth no faster than this over the glass (mm/s): a quicker finger is ahead of it. */
export const CLOTH_SPEED = 800;
/** Way the cloth may make up at once (mm), because pointers are reported in bursts: 0.05 s of it. */
export const CLOTH_SPARE = 40;
/** A stroke that starts further than this from where the last one pointed is a new one (mm). */
export const NEW_STROKE = 40;

/** Seconds on fully wet glass that make `soak` 1. */
export const SOAK_TIME = 2.5;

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
