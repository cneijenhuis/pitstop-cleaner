import { Color, CylinderGeometry } from 'three';
import { mulberry32 } from '../../../dirt/random.ts';
import { riseOf } from '../../../track/lane.ts';
import { NEUBUERGER } from '../../../track/neubuerger.ts';
import { box, prism } from '../../geo.ts';
import { Grove, land, sideOf } from '../../pit/country.ts';
import { bar, openCone } from '../../pit/paint.ts';
import type { Paint } from '../../pit/paint.ts';
import { ringOf, smooth } from '../../pit/strips.ts';
import { CASTLE, ENTRY_TO, EXIT_TO } from './layout.ts';

/*
 * The country around the Neubürgerring: dry meadows, dark woods before long hills, and on one of them a ruin with its round
 * keep, over the lane's far end. And the stand at the outside of the first turn, which widens upwards.
 */

const COUNTRY = 262;
const CELL = 16;
const MIDDLE = -14;
const COLOURS = [new Color(0x6a7040), new Color(0x8a8260), new Color(0x27351f)] as const;
const STONE = 0x7d7a74;

const rise = riseOf(NEUBUERGER)!;
const beside = sideOf(NEUBUERGER, MIDDLE, -EXIT_TO, ENTRY_TO);

/** Height of the open ground, and how far inside the woods a place is. */
function ground(x: number, z: number): { y: number; wood: number } {
  const { way, off } = beside(x, z);
  const turn = smooth(95, 150, Math.abs(way));
  const wood = off < 0 ? -off - (74 - 24 * turn) : off - (84 - 40 * turn);
  const out = Math.max(0, wood - 8);
  const d = Math.hypot(x - CASTLE.x, z - CASTLE.z);
  // The ruin's hill keeps clear of the track before it.
  const hill = CASTLE.y * Math.exp(-((d / 25) ** 2)) * smooth(32, 54, -off);
  return { y: rise.height(way) - 0.5 + 15 * (1 - Math.exp(-0.011 * out)) + hill, wood };
}
const heightAt = (x: number, z: number) => ground(x, z).y;

function castle(paint: Paint): void {
  const { x, z } = CASTLE;
  const y = heightAt(x, z) - 1;
  // The keep, round and with a jagged top; a square tower, and walls that have fallen in part.
  paint.solid(new CylinderGeometry(3.4, 3.8, 16, 10, 1).translate(x, y + 8, z), STONE);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    paint.solid(box(1.6, 1.5, 1.6, x + 2.5 * Math.cos(a), y + 16.4, z + 2.5 * Math.sin(a)), STONE);
  }
  paint.solid(box(4.2, 9.6, 4.2, x - 13, y + 3.8, z - 2), 0x74716b);
  paint.solid(prism([[x - 11, y - 4], [x + 12, y - 4], [x + 12, y + 3], [x + 8, y + 5], [x + 4, y + 3.6], [x - 4, y + 6], [x - 7, y + 3.4], [x - 11, y + 5.2]], 'z', z - 5, z - 4), 0x86837b);
}

/** The stand at the first turn: its roof is far wider than its foot. */
function flare(paint: Paint, lamps: Paint): void {
  const [x, z] = [-34, -218];
  const y = heightAt(x, z);
  paint.solid(box(24, 6, 12, x, y + 3, z), 0x9aa1a4);
  for (const [y0, y1, a, b] of [[6, 11.6, 12, 17], [13, 15.4, 17, 22]] as const) {
    // Seen from the track: a face that leans out.
    paint.sign(y0 === 6 ? 'greySeats0' : 'boards', [[x - a, y + y0, z + 6], [x + a, y + y0, z + 6], [x + b, y + y1, z + (y0 === 6 ? 1 : 10)], [x - b, y + y1, z + (y0 === 6 ? 1 : 10)]], 0.25);
    paint.solid(prism([[x - a, y + y0], [x + a, y + y0], [x + b, y + y1], [x - b, y + y1]], 'z', z - 6, z + 0.9), 0x59646a);
  }
  paint.solid(box(45, 0.7, 17, x, y + 15.7, z + 2), 0xdfe4e6);
  for (const dx of [-10, 0, 10]) paint.solid(bar([x + dx, y + 11, z], [x + dx * 1.5, y + 15.4, z + 8], 0.25, 4), 0xc2c9cc);
  for (let k = 0; k < 5; k++) lamps.solid(box(3, 0.1, 0.8, x - 14 + 7 * k, y + 15.1, z + 8), 0xf0f6ff, 0.8);
}

/** Lorries and tents of the teams behind the northern tower, seen when the car has left. */
function paddock(paint: Paint): void {
  for (const [k, [x, z]] of ([[24, -58], [27, -66], [23, -74], [36, -62], [37, -72], [46, -60], [47, -76], [33, -84]] as const).entries()) {
    const y = heightAt(x, z);
    paint.solid(box(9, 3.6, 2.9, x, y + 2.2, z), [0xe9edee, 0x1f5f9f, 0xe9edee, 0x2c3238][k % 4]!);
    if (k % 3 === 2) paint.solid(openCone(0.1, 3.6, 2, x - 8, y + 3.6, z + 2, 4), 0xf0f3f4);
  }
}

function woods(paint: Paint): void {
  const random = mulberry32(15);
  const grove = new Grove(random);
  const tree = (x: number, z: number, size: number, fir: boolean) => grove.tree(x, heightAt(x, z) - 0.6, z, size, fir);
  for (let k = 0; k < 7000; k++) {
    const a = random() * Math.PI * 2;
    const r = COUNTRY * Math.sqrt(random());
    const [x, z] = [r * Math.cos(a), r * Math.sin(a)];
    // The building and the long stand hide these from everywhere in the lane.
    if (x > 16 && z > -46 && z < 190) continue;
    if (x < -60 && Math.abs(z - 20) < -1.35 * x - 30) continue;
    const { wood } = ground(x, z);
    // None before the ruin.
    if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < 17) continue;
    if (wood < 0 || wood > 90 || random() > (wood < 12 ? 0.8 : 0.22)) continue;
    const fir = random() < 0.62;
    tree(x, z, fir ? 9 + 7 * random() : 6 + 5 * random(), fir);
  }
  for (const [x, z, size] of [[28, -92, 7], [34, -96, 9], [20, 150, 7], [27, 152, 8]] as const) tree(x, z, size, false);
  grove.plant(paint);
}

export function buildCountry(paint: Paint, lamps: Paint): void {
  const before = paint.rise;
  paint.rise = lamps.rise = null;
  paint.lamps = false;
  paint.night = 0.04;
  land(paint, COUNTRY, CELL, ground, COLOURS);
  woods(paint);
  castle(paint);
  paint.night = 0.22;
  flare(paint, lamps);
  paddock(paint);
  paint.night = 0;
  // What closes the view: long hills, one behind the other.
  const random = mulberry32(21);
  const n = 90;
  const hills = (r: number, high: number, wave: number, rough: number) =>
    ringOf(r, 0, n, (k) => {
      const a = (k / n) * Math.PI * 2;
      return Math.max(heightAt(r * 0.96 * Math.cos(a), r * 0.96 * Math.sin(a)) + 5, high + wave * Math.sin(3 * a + r) + 0.6 * wave * Math.sin(5 * a + 2)) + rough * random();
    }, -30);
  paint.solid(hills(COUNTRY + 4, 20, 3, 4), 0x2c3c27);
  paint.solid(hills(COUNTRY + 38, 31, 5, 2), 0x566658);
  paint.lamps = true;
  paint.rise = lamps.rise = before;
}
