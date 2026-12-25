import { onShape } from '../cars/current.ts';
import { GLASS_UV_SIZE, isOnVisibleGlass } from '../scene/windscreen.ts';

/*
 * The windscreen's state as cells over its UV square. Cell (i, j) has its centre at
 * u = (i + 0.5) / GRID_W and v = (j + 0.5) / GRID_H, stored at index j * GRID_W + i. u grows left to right
 * as seen by the player facing the car (towards -x), v from the base of the glass to the roof.
 */
export const GRID_W = 176;
export const GRID_H = 106;
export const CELL_COUNT = GRID_W * GRID_H;
/** Cell size on the unrolled glass in millimetres. */
export const CELL_MM = { u: 0, v: 0 };

/** Centre of a cell on the unrolled glass, millimetres: x along u, y along v. */
export function cellCentre(cell: number): [number, number] {
  return [((cell % GRID_W) + 0.5) * CELL_MM.u, (Math.floor(cell / GRID_W) + 0.5) * CELL_MM.v];
}

/** The cell holding the point (x, y) in millimetres, or -1 outside the UV square. */
export function cellAt(x: number, y: number): number {
  const i = Math.floor(x / CELL_MM.u);
  const j = Math.floor(y / CELL_MM.v);
  return i >= 0 && i < GRID_W && j >= 0 && j < GRID_H ? j * GRID_W + i : -1;
}

/** 1 for cells whose centre is on the visible glass. What lies under the seal's lip is left out: nobody could clean it. */
export const GLASS_MASK = new Uint8Array(CELL_COUNT);
/** Indices of the cells on the visible glass, for loops that must not visit the others. */
export let GLASS_CELLS: Uint16Array;
// The cells stay the same in number for every glass: a grid of dirt serves them all, only their size differs.
onShape(() => {
  Object.assign(CELL_MM, { u: (GLASS_UV_SIZE.u * 1000) / GRID_W, v: (GLASS_UV_SIZE.v * 1000) / GRID_H });
  for (let j = 0; j < GRID_H; j++) {
    for (let i = 0; i < GRID_W; i++) {
      GLASS_MASK[j * GRID_W + i] = isOnVisibleGlass((i + 0.5) / GRID_W, (j + 0.5) / GRID_H) ? 1 : 0;
    }
  }
  GLASS_CELLS = Uint16Array.from(Array.from(GLASS_MASK.keys()).filter((i) => GLASS_MASK[i] === 1));
});

export const FIELDS = ['dust', 'bugs', 'rubber', 'smear', 'fluid', 'soak'] as const;
export type Field = (typeof FIELDS)[number];

/**
 * Amounts from 0 to 1 per cell. Cells off the visible glass stay empty.
 *
 * Tools must change cells with `set` or `add`. Writing into the arrays directly skips the version counter
 * (nothing is uploaded), the 0 to 1 limits and the glass mask.
 */
export class DirtGrid {
  readonly dust = new Float32Array(CELL_COUNT);
  readonly bugs = new Float32Array(CELL_COUNT);
  readonly rubber = new Float32Array(CELL_COUNT);
  readonly smear = new Float32Array(CELL_COUNT);
  readonly fluid = new Float32Array(CELL_COUNT);
  /** How long the fluid has worked on the dirt: 1 is 2.5 seconds on fully wet glass. */
  readonly soak = new Float32Array(CELL_COUNT);
  /**
   * Direction of the stroke that smeared each cell. An angle without a sense (left and right are the same
   * line), so it is kept as cos and sin of twice the angle, moved from -1..1 to 0..1; such values can be
   * averaged. Only the look reads it, and only where there is smear.
   */
  readonly strokeX = new Float32Array(CELL_COUNT).fill(1);
  readonly strokeY = new Float32Array(CELL_COUNT).fill(0.5);
  /** Rises on every change, so that readers (the texture upload) can skip unchanged frames. */
  version = 0;
  /** Weighted dirt the windscreen started with (see `markStart` in measure.ts). */
  startDirt = 0;

  /** `weight` is how much each cell counts in the measurements (see sight-zone.ts): that of another glass may take its place. */
  constructor(public weight: Float32Array) {}

  /** Stores `value`, limited to 0..1. Cells off the visible glass are left empty. */
  set(field: Field, cell: number, value: number): void {
    if (GLASS_MASK[cell] !== 1) return;
    const data = this[field];
    const next = Math.fround(value > 0 ? Math.min(value, 1) : 0);
    if (data[cell] === next) return;
    data[cell] = next;
    this.version++;
  }

  /** Turns a cell's smear towards the unit direction (x, y); `share` 1 replaces the old direction. */
  turnSmear(cell: number, x: number, y: number, share: number): void {
    if (GLASS_MASK[cell] !== 1 || share <= 0) return;
    this.strokeX[cell] = this.strokeX[cell]! * (1 - share) + (0.5 + 0.5 * (x * x - y * y)) * share;
    this.strokeY[cell] = this.strokeY[cell]! * (1 - share) + (0.5 + x * y) * share;
    this.version++;
  }

  /** A clean windscreen again, in place: the next stop's dirt goes into the same grid. */
  clear(): void {
    for (const field of FIELDS) this[field].fill(0);
    this.strokeX.fill(1);
    this.strokeY.fill(0.5);
    this.startDirt = 0;
    this.version++;
  }

  add(field: Field, cell: number, delta: number): void {
    this.set(field, cell, (this[field][cell] ?? 0) + delta);
  }
}
