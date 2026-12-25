import { Color, CylinderGeometry } from 'three';
import { mulberry32 } from '../../../dirt/random.ts';
import { LOOSAIL } from '../../../track/loosail.ts';
import { box } from '../../geo.ts';
import { land, sideOf } from '../../pit/country.ts';
import type { Paint } from '../../pit/paint.ts';
import { ringOf, smooth, tent } from '../../pit/strips.ts';
import { ENTRY_TO, EXIT_TO } from './layout.ts';

/*
 * The country around Loosail: flat sand as far as one sees, white tents and halls of the paddock, and on the horizon, in
 * the haze, dunes and the towers of a town.
 */

const DESERT = 262;
const CELL = 20;
const COLOURS = [new Color(0xc9b28a), new Color(0xb89d74), new Color(0xd6c3a0)] as const;
const HAZE = 0xdccfb2;
const TOWN = 0xa9a294;

/** The town beyond the last turn, where who waits looks between building and stand: middle, radius, height and shape. */
const TOWERS = [
  [-6, 252, 4, 24, 'square'], [-15, 246, 3.4, 37, 'round'], [-24, 250, 4.6, 27, 'square'], [-33, 244, 3.6, 46, 'square'], [-42, 248, 4.4, 31, 'round'],
  [-52, 240, 3.2, 40, 'round'], [-62, 244, 4.6, 25, 'square'], [-73, 236, 3.6, 34, 'square'], [-84, 238, 4.4, 22, 'round'],
] as const;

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
  // Beyond: low dunes, and the town in front of them.
  paint.solid(ringOf(DESERT + 4, 0, 90, (k) => 8.4 + 1.5 * Math.sin((k / 90) * Math.PI * 14) + 0.8 * Math.sin((k / 90) * Math.PI * 34), -30), HAZE);
  paint.night = 0.12;
  const random = mulberry32(31);
  for (const [x, z, r, h, kind] of TOWERS) {
    if (kind === 'round') paint.solid(new CylinderGeometry(0.62 * r, r, h, 9, 1).translate(x, h / 2 - 1, z), TOWN);
    else paint.solid(new CylinderGeometry(0.7 * r, 1.3 * r, h, 4, 1).rotateY(0.5 + x).translate(x, h / 2 - 1, z), TOWN);
    // A needle on the tall ones, a lower house beside the others.
    if (h > 32) paint.solid(new CylinderGeometry(0.05, 0.5, 8, 4, 1).translate(x, h + 3, z), TOWN);
    else paint.solid(box(1.9 * r, 0.45 * h, 1.4 * r, x + 1.8 * r, 0.22 * h - 1, z), TOWN);
    // Some of its windows are lit.
    for (let k = 0; k < 16; k++) {
      const [px, y, at] = [x + 0.24 * r * (Math.floor(5 * random()) - 2), 3 + 2.2 * Math.floor(((h - 6) / 2.2) * random()), z - 1.3 * r];
      paint.sign('washWarm', [[px + 0.35, y, at], [px - 0.35, y, at], [px - 0.35, y + 0.9, at], [px + 0.35, y + 0.9, at]], 1.1);
    }
  }
  paint.night = 0;
  for (const [x, z, w, h] of [
    [-186, 172, 9, 20], [-172, 186, 7, 31], [-160, 196, 11, 17], [-148, 206, 6, 38], [-139, 212, 8, 26], [-126, 220, 10, 15], [-112, 228, 7, 22], [-96, 235, 12, 12],
    [-206, -132, 9, 14], [-196, -146, 7, 24], [-184, -160, 10, 18],
  ] as const) paint.solid(box(0.7 * w, h + 4, 0.7 * w, x, h / 2 - 2, z), TOWN);
  paint.lamps = true;
}
