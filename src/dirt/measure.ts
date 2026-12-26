import { DirtGrid, GLASS_CELLS } from './grid.ts';

/** How much each type blocks the view. */
export const BLOCKING = { dust: 0.35, rubber: 0.7, bugs: 1 } as const;

/** Dirt on the glass, weighted by how much it blocks and by the sight zone. */
export function weightedDirt(grid: DirtGrid): number {
  const { dust, rubber, bugs, weight } = grid;
  // Local, so that the loop does not read the import on every cell.
  const cells = GLASS_CELLS;
  let total = 0;
  for (let k = 0; k < cells.length; k++) {
    const c = cells[k]!;
    total += weight[c]! * (BLOCKING.dust * dust[c]! + BLOCKING.rubber * rubber[c]! + BLOCKING.bugs * bugs[c]!);
  }
  return total;
}

/** Takes the current dirt as the starting point of `coverage`. */
export function markStart(grid: DirtGrid): void {
  grid.startDirt = weightedDirt(grid);
}

/** Weighted share of the starting dirt that is gone, 0 to 1. A clean start counts as fully covered. */
export function coverage(grid: DirtGrid): number {
  if (grid.startDirt <= 0) return 1;
  const gone = 1 - weightedDirt(grid) / grid.startDirt;
  return Math.min(1, Math.max(0, gone));
}

/** 1 minus the weighted average smearing on the glass. */
export function quality(grid: DirtGrid): number {
  const { smear, weight } = grid;
  const cells = GLASS_CELLS;
  let smeared = 0;
  let all = 0;
  for (let k = 0; k < cells.length; k++) {
    const c = cells[k]!;
    smeared += weight[c]! * smear[c]!;
    all += weight[c]!;
  }
  return 1 - smeared / all;
}

/** The dirt of a windscreen as it was made. */
export interface DirtCopy {
  dust: Float32Array;
  bugs: Float32Array;
  rubber: Float32Array;
}

/** Copies the dirt of `grid` into `copy`, or into a new one. */
export function copyDirt(grid: DirtGrid, copy?: DirtCopy): DirtCopy {
  if (!copy) return { dust: grid.dust.slice(), bugs: grid.bugs.slice(), rubber: grid.rubber.slice() };
  // A copy made on another car's glass may not fit this one.
  if (copy.dust.length !== grid.dust.length) return Object.assign(copy, copyDirt(grid));
  copy.dust.set(grid.dust);
  copy.bugs.set(grid.bugs);
  copy.rubber.set(grid.rubber);
  return copy;
}

/** The cleaned share, 0 to 1, of the cells inside `zone` (1 for those) and of the rest, each by itself. */
export function cleanedShares(start: DirtCopy, grid: DirtGrid, zone: Uint8Array): { zoneCoverage: number; restCoverage: number } {
  const was = [0, 0];
  const left = [0, 0];
  const cells = GLASS_CELLS;
  for (let k = 0; k < cells.length; k++) {
    const c = cells[k]!;
    const part = zone[c] === 1 ? 0 : 1;
    was[part]! += BLOCKING.dust * start.dust[c]! + BLOCKING.rubber * start.rubber[c]! + BLOCKING.bugs * start.bugs[c]!;
    left[part]! += BLOCKING.dust * grid.dust[c]! + BLOCKING.rubber * grid.rubber[c]! + BLOCKING.bugs * grid.bugs[c]!;
  }
  const share = (part: number) => (was[part]! > 0 ? Math.min(1, Math.max(0, 1 - left[part]! / was[part]!)) : 1);
  return { zoneCoverage: share(0), restCoverage: share(1) };
}
