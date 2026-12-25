import type { DirtGrid } from '../dirt/grid.ts';
import { MAX_H, MAX_W, CELL_COUNT, CELL_MM, GRID_W } from '../dirt/grid.ts';
import { SOAK_TIME } from './values.ts';

/** The cells that hold fluid or soak: the only ones that time changes. */
export class WetCells {
  private readonly cells = new Uint16Array(MAX_W * MAX_H);
  private readonly listed = new Uint8Array(MAX_W * MAX_H);
  count = 0;

  constructor(grid: DirtGrid) {
    for (let c = 0; c < CELL_COUNT; c++) if (grid.fluid[c]! > 0 || grid.soak[c]! > 0) this.add(c);
  }

  clear(): void {
    this.listed.fill(0);
    this.count = 0;
  }

  add = (cell: number): void => {
    if (this.listed[cell]) return;
    this.listed[cell] = 1;
    this.cells[this.count++] = cell;
  };

  /**
   * Lets the fluid work for `dt` seconds: soak grows with fluid times time, and is cleared where the fluid
   * has been wiped away. Cells the cloth is still on (`held`) are left alone, so that a wipe finds them
   * as it did when it arrived, however fast it moves.
   */
  soak(grid: DirtGrid, dt: number, held: ((x: number, y: number) => boolean) | null): void {
    for (let k = this.count - 1; k >= 0; k--) {
      const c = this.cells[k]!;
      if (held?.((c % GRID_W + 0.5) * CELL_MM.u, (Math.floor(c / GRID_W) + 0.5) * CELL_MM.v)) continue;
      const fluid = grid.fluid[c]!;
      if (fluid > 0) {
        if (grid.soak[c]! < 1) grid.add('soak', c, (dt / SOAK_TIME) * fluid);
        continue;
      }
      grid.set('soak', c, 0);
      this.listed[c] = 0;
      this.cells[k] = this.cells[--this.count]!;
    }
  }
}
