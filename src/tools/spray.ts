import type { DirtGrid } from '../dirt/grid.ts';
import { GLASS_MASK, CELL_MM, GRID_H, GRID_W } from '../dirt/grid.ts';
import type { GlassPoint } from './glass-hit.ts';
import { SPRAY_RADIUS, SQUIRT_FLUID } from './values.ts';

/** Calls `visit` for every glass cell whose centre lies in the box, clipped to the grid. */
export function cellsIn(x0: number, x1: number, y0: number, y1: number, visit: (cell: number, x: number, y: number) => void): void {
  const i0 = Math.max(0, Math.floor(x0 / CELL_MM.u));
  const i1 = Math.min(GRID_W - 1, Math.floor(x1 / CELL_MM.u));
  const j0 = Math.max(0, Math.floor(y0 / CELL_MM.v));
  const j1 = Math.min(GRID_H - 1, Math.floor(y1 / CELL_MM.v));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const cell = j * GRID_W + i;
      if (GLASS_MASK[cell]) visit(cell, (i + 0.5) * CELL_MM.u, (j + 0.5) * CELL_MM.v);
    }
  }
}

/** Adds a `share` of one squirt around `at` (1 is a whole one); `wet` hears of every cell that got fluid. Removes no dirt. */
export function spray(grid: DirtGrid, at: GlassPoint, share: number, wet: (cell: number) => void): void {
  const R = SPRAY_RADIUS;
  cellsIn(at.x - R, at.x + R, at.y - R, at.y + R, (cell, x, y) => {
    const d = Math.hypot(x - at.x, y - at.y) / R;
    if (d >= 1) return;
    const f = Math.min(1, (1 - d) * 2);
    grid.add('fluid', cell, share * SQUIRT_FLUID * f * f * (3 - 2 * f));
    wet(cell);
  });
}
