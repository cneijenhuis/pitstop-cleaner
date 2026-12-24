import type { DirtGrid } from '../dirt/grid.ts';
import { LEVELS } from '../dirt/levels.ts';
import type { Grip } from '../dirt/levels.ts';
import { BLOCKING } from '../dirt/measure.ts';
import { SOAK_NEED } from '../dirt/soaking.ts';
import type { GlassPoint } from './glass-hit.ts';
import { cellsIn } from './spray.ts';
import { CLOTH_CORNER, CLOTH_LENGTH, CLOTH_WIDTH, DRY_FLUID, DRY_RATE, FAINT_SMEAR, LOOSE_RATE, SMEAR_GAIN } from './values.ts';

const TYPES = ['dust', 'rubber', 'bugs'] as const;
const HALF_LENGTH = CLOTH_LENGTH / 2;
const HALF_WIDTH = CLOTH_WIDTH / 2;
/** Amounts below this are nothing. */
const TRACE = 0.002;

/** How loose a kind is at a soak; the last thousandth is only rounding in the sums of the steps. */
const looseness = (soak: number, need: number) => (soak >= need * 0.999 ? 1 : soak / need);

/** Half the length of the rounded cloth at `across` mm from its middle line, or -1 beside it. */
function halfLength(across: number): number {
  const b = Math.abs(across);
  if (b > HALF_WIDTH) return -1;
  const corner = b - (HALF_WIDTH - CLOTH_CORNER);
  if (corner <= 0) return HALF_LENGTH;
  return HALF_LENGTH - CLOTH_CORNER + Math.sqrt(CLOTH_CORNER * CLOTH_CORNER - corner * corner);
}

/** Whether (x, y) is under the cloth lying at `at`, moving in the unit direction `dir`. */
export function underCloth(at: GlassPoint, dir: GlassPoint, x: number, y: number): boolean {
  const dx = x - at.x;
  const dy = y - at.y;
  return Math.abs(dx * dir.x + dy * dir.y) <= halfLength(dy * dir.x - dx * dir.y);
}

/** How dry the dirt the cloth met was: the sums to divide. */
export interface Met {
  dry: number;
  all: number;
}

/**
 * One straight piece of a stroke, the cloth's long side across it. What a cell loses depends only on the
 * length of path over which the cloth covers it, so pieces add up exactly: events, frame rate and speed
 * do not matter.
 *
 * With x that length in cloth lengths, dirt decays as e^(-rate x), more slowly where it holds on (`grip`). Smear is laid down by the dirt that is
 * not loose as the cloth meets it, and comes off like dust where the glass is wet: s' = -w s + sum(c a(x)),
 * solved exactly.
 */
export function wipe(grid: DirtGrid, from: GlassPoint, to: GlassPoint, met?: Met, grip: Readonly<Grip> = LEVELS.normal.grip): void {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length <= 0) return;
  const dir = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  const reach = Math.hypot(HALF_LENGTH, HALF_WIDTH);
  cellsIn(
    Math.min(from.x, to.x) - reach,
    Math.max(from.x, to.x) + reach,
    Math.min(from.y, to.y) - reach,
    Math.max(from.y, to.y) + reach,
    (cell, x, y) => {
      const along = (x - from.x) * dir.x + (y - from.y) * dir.y;
      const half = halfLength((y - from.y) * dir.x - (x - from.x) * dir.y);
      const covered = Math.min(length, along + half) - Math.max(0, along - half);
      if (half < 0 || covered <= 0) return;
      const passes = covered / CLOTH_LENGTH;
      const soak = grid.soak[cell]!;
      const smear = grid.smear[cell]!;
      const wet = -Math.log(1 - LOOSE_RATE * looseness(soak, SOAK_NEED.smear));
      const kept = Math.exp(-wet * passes);
      let left = smear * kept;
      let smearing = false;
      for (const type of TYPES) {
        const amount = grid[type][cell]!;
        if (amount <= 0) continue;
        const loose = looseness(soak, SOAK_NEED[type]);
        const rate = -Math.log(1 - (DRY_RATE[type] + (LOOSE_RATE - DRY_RATE[type]) * loose)) * grip[type];
        const remaining = Math.exp(-rate * passes);
        const laid = SMEAR_GAIN * BLOCKING[type] * (1 - loose);
        smearing ||= laid > 0;
        left +=
          laid * amount * (Math.abs(wet - rate) < 1e-6 ? passes * remaining : (remaining - kept) / (wet - rate));
        if (met) {
          met.all += BLOCKING[type] * amount * passes;
          met.dry += BLOCKING[type] * amount * passes * (1 - loose);
        }
        const next = amount * remaining;
        grid.set(type, cell, next < TRACE ? 0 : next);
      }
      // The newest stroke shows more than its share of the smear: it lies on top.
      if (left > smear * kept) grid.turnSmear(cell, dir.x, dir.y, 1 - ((smear * kept) / left) ** 3);
      // Not while smear is being laid: many small pieces would each drop their little share.
      grid.set('smear', cell, !smearing && left < FAINT_SMEAR ? 0 : left);
      const fluid = grid.fluid[cell]! * Math.pow(1 - LOOSE_RATE, passes);
      grid.set('fluid', cell, fluid < DRY_FLUID ? 0 : fluid);
    },
  );
}
