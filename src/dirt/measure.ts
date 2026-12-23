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
