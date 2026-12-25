import { Color } from 'three';
import { mulberry32 } from '../../../dirt/random.ts';
import { riseOf } from '../../../track/lane.ts';
import { SPANK } from '../../../track/spank.ts';
import { Grove, land, sideOf } from '../../pit/country.ts';
import type { Paint } from '../../pit/paint.ts';
import { ringOf, smooth } from '../../pit/strips.ts';
import { ENTRY_TO, EXIT_TO } from './layout.ts';

/*
 * The valley around Spank-Old-Champs, in the world and not along the lane: open ground that follows lane and track, and
 * hills with woods on either side of it.
 */

/** How far the country goes. */
export const COUNTRY = 262;
const CELL = 13;
/** The middle of all that is built, from which the hills keep their distance. */
const MIDDLE = -14;

const MEADOW = new Color(0x4c5e2c);
const EARTH = new Color(0x77705f);
const FLOOR = new Color(0x2c3a1e);

const rise = riseOf(SPANK)!;

const beside = sideOf(SPANK, MIDDLE, -EXIT_TO, ENTRY_TO);

/** From where on there are trees on either side, by the way along the lane. */
function clearing(way: number): { left: number; right: number } {
  const climb = smooth(95, 135, -way);
  const down = smooth(100, 140, way);
  // Room for the stand on the hill's edge.
  const top = smooth(150, 178, -way);
  return { left: 45 + (24 - 45) * climb + 26 * top - 14 * down, right: 82 - 62 * climb - 48 * down };
}

/** Height of the open ground. */
function ground(x: number, z: number): { y: number; wood: number } {
  const { way, off } = beside(x, z);
  const { left, right } = clearing(way);
  const out = off < 0 ? -off - left : off - right;
  const steep = off < 0 ? 0.34 : 0.27;
  const hill = 34 * (1 - Math.exp((-steep * Math.max(0, out)) / 34));
  // The paddock below the building lies lower.
  const low = off > 0 ? -1.5 * smooth(30, 60, off) * smooth(60, 20, Math.abs(way)) : 0;
  return { y: rise.height(way) - 0.55 + hill + low, wood: out };
}

/** From where on, on the side of the track, the wood begins there. */
export const edgeOfWood = (way: number): number => MIDDLE - clearing(way).left;
export const heightAt = (x: number, z: number): number => ground(x, z).y;

function woods(paint: Paint): void {
  const random = mulberry32(8);
  const grove = new Grove(random);
  const tree = (x: number, z: number, size: number, conifer: boolean) => grove.tree(x, heightAt(x, z) - 0.6, z, size, conifer);
  // Rows along the hills, the first at the wood's edge; the higher ones show only their tops.
  for (let k = 0; k < 9000; k++) {
    const a = random() * Math.PI * 2;
    const r = COUNTRY * Math.sqrt(random());
    const [x, z] = [r * Math.cos(a), r * Math.sin(a)];
    // The building hides these from everywhere in the lane.
    if (x > 14 && z > -62 && z < 160) continue;
    const { way, off } = beside(x, z);
    const { left, right } = clearing(way);
    const out = off < 0 ? -off - left : off - right;
    if (out < 0 || out > 95 || random() > (out < 16 ? 0.92 : 0.28)) continue;
    // Firs on the steep hill in the north and up on the ridges, leaves elsewhere.
    const firs = 0.12 + 0.75 * smooth(60, 130, -way) + 0.35 * smooth(20, 60, out);
    const fir = random() < firs;
    tree(x, z, fir ? 10 + 8 * random() : 6.5 + 5 * random(), fir);
  }
  // Single ones: the tall fir and bushes by the old house.
  for (const [x, z, size] of [[11, -84, 17], [32, -104, 14], [40, -84, 12], [44, -92, 16]] as const) tree(x, z, size, true);
  for (const [x, z, size] of [[13, -78, 4], [36, -74, 7], [28, -114, 9], [20, -116, 7], [36, -116, 9]] as const) tree(x, z, size, false);
  grove.plant(paint);
}

export function buildHills(paint: Paint): void {
  const { rise: before } = paint;
  paint.rise = null;
  paint.lamps = false;
  paint.night = 0.05;
  land(paint, COUNTRY, CELL, ground, [MEADOW, EARTH, FLOOR]);
  woods(paint);
  paint.night = 0;
  // What closes the view: the next ridge, a wood in the haze.
  const random = mulberry32(12);
  const n = 140;
  const ridge = (r: number, more: number, rough: number) =>
    ringOf(r, 0, n, (k) => {
      const a = (k / n) * Math.PI * 2;
      return heightAt(r * 0.97 * Math.cos(a), r * 0.97 * Math.sin(a)) + more + rough * random();
    }, -30);
  paint.solid(ridge(COUNTRY + 4, 9, 6), 0x2c3f26);
  paint.solid(ridge(COUNTRY + 34, 20, 4), 0x51614c);
  paint.lamps = true;
  paint.rise = before;
}
