import { Color } from 'three';
import { LOOSAIL } from '../../../track/loosail.ts';
import { box } from '../../geo.ts';
import { land, sideOf } from '../../pit/country.ts';
import type { Paint } from '../../pit/paint.ts';
import { ringOf, smooth, tent } from '../../pit/strips.ts';
import { ENTRY_TO, EXIT_TO } from './layout.ts';

/*
 * The country around Loosail: flat sand as far as one sees, white tents and halls of the paddock, and on the horizon, in
 * the haze, the towers of a town.
 */

const DESERT = 262;
const CELL = 20;
const COLOURS = [new Color(0xc9b28a), new Color(0xb89d74), new Color(0xd6c3a0)] as const;
const HAZE = 0xdccfb2;

const beside = sideOf(LOOSAIL, -14, -EXIT_TO, ENTRY_TO);

function ground(x: number, z: number): { y: number; wood: number } {
  const { off } = beside(x, z);
  // Below the lane and its run-off; low dunes far out.
  const out = smooth(70, 150, Math.abs(off));
  return { y: -0.5 + out * (0.7 + 0.9 * Math.sin(x / 37) * Math.cos(z / 29)), wood: out > 0.5 && Math.sin(x / 23 + z / 51) > 0.4 ? 0 : -9 };
}

export function buildDesert(paint: Paint, lamps: Paint): void {
  paint.lamps = false;
  paint.night = 0.07;
  land(paint, DESERT, CELL, ground, COLOURS);
  paint.night = 0.3;
  // The paddock: white halls and tents behind both ends of the building.
  for (const [x, z, w, d, h] of [[26, -78, 14, 22, 5], [46, -70, 16, 30, 7], [30, 152, 16, 18, 6], [52, 146, 14, 34, 5]] as const) {
    paint.solid(box(w, h, d, x, h / 2 - 0.4, z), 0xdedad0);
    lamps.solid(box(0.2, 0.25, d * 0.7, x - w / 2 - 0.1, h - 1.2, z), 0xfff0d0, 0.5);
  }
  for (const [x, z] of [[18, -88], [28, -98], [20, 166], [32, 172], [-60, -122], [-72, 170]] as const) tent(paint, x, z, 6, 11, 3);
  paint.night = 0;
  // Beyond: the haze over the sand with a level edge, and the town in front of it.
  paint.solid(ringOf(DESERT + 4, 0, 90, () => 17.2, -30), HAZE);
  for (const [x, z, w, h] of [
    [-186, 172, 9, 20], [-172, 186, 7, 31], [-160, 196, 11, 17], [-148, 206, 6, 38], [-139, 212, 8, 26], [-126, 220, 10, 15], [-112, 228, 7, 22], [-96, 235, 12, 12],
    [-206, -132, 9, 14], [-196, -146, 7, 24], [-184, -160, 10, 18],
  ] as const) paint.solid(box(0.7 * w, h + 4, 0.7 * w, x, h / 2 - 2, z), 0xa9a294);
  paint.lamps = true;
}
