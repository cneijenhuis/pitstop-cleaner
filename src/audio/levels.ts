/* What the tools should sound like. Pure: no DOM, no Web Audio. */
import type { ToolState } from '../tools/tools.ts';

/** Target loudness (0 to 1, before the master volume) and filter settings of each sound. */
export interface Levels {
  /** The spray's hiss. */
  hiss: number;
  /** The soft rub of the cloth on wet or clean glass, and the upper end of its noise (Hz). */
  rub: number;
  rubHz: number;
  /** The harsh rub over dry dirt, and the middle of its band (Hz). */
  scratch: number;
  scratchHz: number;
  /** The wet swish that swells now and then over the rub, and the middle of its band (Hz). Too broad for a pitch. */
  squeak: number;
  squeakHz: number;
}

export const SILENT: Levels = { hiss: 0, rub: 0, rubHz: 900, scratch: 0, scratchHz: 2600, squeak: 0, squeakHz: 1100 };

/** A stroke slower than this is a resting hand (mm/s); at the second it sounds its loudest. */
export const STILL_SPEED = 25;
export const FULL_SPEED = 900;
/** Dirt per cell (see `ToolState.grime`): the traces left behind are not heard, a little more scratches in full. */
const TRACE_GRIME = 0.01;
const FULL_GRIME = 0.05;
/** The squeak comes in patches: once per this much path (mm), for this share of it. */
const SQUEAK_EVERY = 520;
const SQUEAK_SHARE = 0.45;

export interface Motion {
  /** Speed of the hand, held over steps without a pointer report (mm/s). */
  speed: number;
  /** Path since the last turn (mm): where in its patches the squeak is. */
  path: number;
  /** Turns made: neighbouring strokes squeak at different pitches. */
  turns: number;
  /** Fluid the cloth has picked up, 0 to 1: a wet cloth still squeaks on the glass it has just cleared. */
  damp: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);

export function soundLevels(tools: Readonly<ToolState>, motion: Motion): Levels {
  if (tools.action === 'spray') return { ...SILENT, hiss: 1 };
  if (tools.action !== 'wipe' || motion.speed <= STILL_SPEED) return SILENT;
  const pace = clamp((motion.speed - STILL_SPEED) / (FULL_SPEED - STILL_SPEED));
  // Loud enough to hear when slow, but growing with speed.
  const loud = smooth(clamp((motion.speed - STILL_SPEED) / 80)) * (0.4 + 0.6 * Math.sqrt(pace));
  const rough = clamp(tools.dryness) * clamp((tools.grime - TRACE_GRIME) / (FULL_GRIME - TRACE_GRIME));
  const wet = clamp(Math.max(tools.wetness, motion.damp) * 2);

  const phase = (motion.path % SQUEAK_EVERY) / SQUEAK_EVERY;
  const patch = smooth(clamp(phase / 0.08)) * smooth(clamp((SQUEAK_SHARE - phase) / 0.12));
  const pitch = motion.turns % 2 ? 1.16 : 1;

  return {
    hiss: 0,
    rub: loud * (1 - rough),
    rubHz: 800 + 900 * pace,
    scratch: loud * rough,
    scratchHz: 2300 + 1500 * pace,
    squeak: loud * wet * (1 - rough) * (1 - rough) * patch,
    squeakHz: (850 + 650 * Math.sqrt(pace)) * pitch,
  };
}

/** A hand rests only after this long without movement (s): pointers report less often than the game steps. */
const HOLD = 0.035;
/** Seconds until a cloth that found no more fluid counts as dry. */
const DAMP_TIME = 2.5;

/** Follows the tools from step to step. */
export class SoundState {
  private readonly motion: Motion = { speed: 0, path: 0, turns: 0, damp: 0 };
  private still = 0;
  /** The dirt met in the last step that moved: a step without a pointer report meets none. */
  private grime = 0;
  private heading: { x: number; y: number } | null = null;

  step(dt: number, tools: Readonly<ToolState>): Levels {
    const motion = this.motion;
    motion.damp = Math.max(tools.wetness, motion.damp - dt / DAMP_TIME, 0);
    if (tools.action !== 'wipe') {
      motion.speed = motion.path = 0;
      this.heading = null;
    } else if (tools.speed > STILL_SPEED) {
      this.still = 0;
      motion.speed = tools.speed;
      this.grime = tools.grime;
      const { x, y } = tools.direction;
      // A turn back, or round a corner, starts the squeak anew.
      if (this.heading && this.heading.x * x + this.heading.y * y < 0.2) {
        motion.turns++;
        motion.path = 0;
        this.heading = { x, y };
      }
      // The heading is kept until the stroke has turned that far from it: a circle counts now and then.
      this.heading ??= { x, y };
      motion.path += tools.speed * dt;
    } else {
      this.still += dt;
      if (this.still > HOLD) motion.speed = 0;
    }
    // Such a step still sounds like the dirt of the last one that moved.
    return soundLevels(tools.speed > STILL_SPEED ? tools : { ...tools, grime: this.grime }, motion);
  }
}
