import { box } from '../geo.ts';
import { bar } from './paint.ts';
import type { Paint, V3 } from './paint.ts';

/** Corners of a piece that looks towards the lane, from (x0, y0) up to (x1, y1), between two places along it. */
export const towardsLane = (z0: number, z1: number, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number]): [V3, V3, V3, V3] => [
  [x0, y0, z0], [x0, y0, z1], [x1, y1, z1], [x1, y1, z0],
];

/** What stands in one of our own garages: tool cabinets and a desk with screens, or a rack with tyres. */
export function furnish(paint: Paint, kind: number, z: number): void {
  if (kind === 2) {
    const [w, d] = [2.2, 0.5];
    for (const s of [-1, 1]) for (const x of [7.3, 7.3 + d]) paint.solid(box(0.05, 2.3, 0.05, x, 1.15, z + s * w / 2), 0xb4b7b8, 0.5);
    for (const y of [0.25, 1, 1.75]) {
      paint.solid(box(d, 0.04, w, 7.3 + d / 2, y, z), 0xa4a8aa, 0.45);
      for (let k = 0; k < 6; k++) paint.solid(bar([7.56, y + 0.36, z - 1.04 + 0.35 * k], [7.56, y + 0.36, z - 0.74 + 0.35 * k], 0.32, 10), k % 2 ? 0x2a2c2f : 0x1b1c1e, 0.7);
    }
    return;
  }
  for (const [dz, hex] of [[-1.45, 0x0c6a72], [-0.15, 0x33383d]] as const) {
    paint.solid(box(0.6, 0.9, 1.2, 7.6, 0.53, z + dz), hex, 0.42);
    paint.solid(box(0.64, 0.05, 1.24, 7.6, 1, z + dz), 0xc8cbcb, 0.5);
    for (let k = 0; k < 4; k++) paint.solid(box(0.03, 0.025, 1.06, 7.29, 0.28 + 0.19 * k, z + dz), 0xaab0b4, 0.5);
  }
  // The desk, with screens that look towards the lane.
  paint.solid(box(0.7, 0.05, 1.5, 7.5, 0.85, z + 1.35), 0xd0cdc4, 0.5);
  for (const s of [-0.7, 0.7]) paint.solid(box(0.6, 0.82, 0.05, 7.5, 0.41, z + 1.35 + s), 0x4a4f55, 0.4);
  paint.solid(box(0.08, 0.5, 1.4, 7.62, 1.25, z + 1.35), 0x16191d, 0.5);
  paint.sign('screens', towardsLane(z + 0.68, z + 2.02, [7.57, 1.03], [7.57, 1.47]), 0.9, 0xffffff, [0, 0.5, 0, 1]);
}
