import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { mulberry32 } from '../../../dirt/random.ts';
import { around } from '../../../round/bends.ts';
import { riseOf } from '../../../track/lane.ts';
import { DOWNHILL, SPANK, UPHILL } from '../../../track/spank.ts';
import type { Paint } from '../../pit/paint.ts';
import { ringOf, smooth } from '../../pit/strips.ts';
import { ENTRY_TO, EXIT_TO } from './layout.ts';

/*
 * The valley around Spank-Old-Champs, in the world and not along the lane: open ground that follows lane and track, and
 * hills with woods on either side of it. A tree is two or three faces turned towards our box.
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

/** Points on the middle line, with the way along it and the direction there. */
const line = (() => {
  const all: { x: number; z: number; way: number; dx: number; dz: number }[] = [];
  const at = (way: number) => around(way < 0 ? UPHILL : DOWNHILL, MIDDLE, way);
  for (let way = -EXIT_TO; way <= ENTRY_TO; way += 4) {
    const [x, z] = at(way);
    const [x1, z1] = at(way + 0.5);
    const long = Math.hypot(x1 - x, z1 - z);
    all.push({ x, z, way, dx: (x1 - x) / long, dz: (z1 - z) / long });
  }
  return all;
})();

/** The place along the lane that is nearest to (x, z), and how far to the side of its middle, positive towards the garages. */
function beside(x: number, z: number): { way: number; off: number } {
  let best = Infinity;
  let found = line[0]!;
  for (const p of line) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) [best, found] = [d, p];
  }
  const ahead = (x - found.x) * found.dx + (z - found.z) * found.dz;
  const across = (x - found.x) * found.dz - (z - found.z) * found.dx;
  return { way: found.way + Math.max(-4, Math.min(4, ahead)), off: Math.sign(across) * Math.sqrt(best) };
}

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

function land(paint: Paint): void {
  const n = Math.ceil(COUNTRY / CELL) * 2;
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const random = mulberry32(3);
  const c = new Color();
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const [x, z] = [(i - n / 2) * CELL, (j - n / 2) * CELL];
      const { y, wood } = ground(x, z);
      position.push(x, y, z);
      c.copy(wood > -4 ? FLOOR : random() < 0.18 ? EARTH : MEADOW).multiplyScalar(0.85 + 0.3 * random());
      colour.push(c.r, c.g, c.b);
      if (!i || !j || Math.hypot(x - CELL / 2, z - CELL / 2) > COUNTRY + CELL) continue;
      const a = j * (n + 1) + i;
      index.push(a - n - 2, a - 1, a - n - 1, a - n - 1, a - 1, a);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  paint.solid(g, 0xffffff);
  g.setAttribute('color', new Float32BufferAttribute(colour, 3));
}

const CONIFER = [new Color(0x1d2e1c), new Color(0x263a22), new Color(0x1a2a20)];
const LEAVES = [new Color(0x3a5427), new Color(0x46602b), new Color(0x31492a), new Color(0x556a30)];

function woods(paint: Paint): void {
  const random = mulberry32(8);
  const position: number[] = [];
  const normal: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const corner = (x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color, light: number) => {
    const l = Math.hypot(nx, ny, nz);
    position.push(x, y, z);
    normal.push(nx / l, ny / l, nz / l);
    colour.push(c.r * light, c.g * light, c.b * light);
    return position.length / 3 - 1;
  };
  /** `size`: height; across it is seen as wide as `wide`. */
  const tree = (x: number, z: number, size: number, conifer: boolean) => {
    const y = heightAt(x, z) - 0.6;
    const far = Math.hypot(x, z);
    // Towards our box, and to the side.
    const [fx, fz] = [-x / far, -z / far];
    const [sx, sz] = [fz, -fx];
    if (conifer) {
      const c = CONIFER[Math.floor(random() * 3)]!;
      const w = size * (0.17 + 0.05 * random());
      const top = corner(x, y + size, z, fx, 0.7, fz, c, 1.5);
      const mid = corner(x + fx * w, y, z + fz * w, fx, 0.3, fz, c, 0.6);
      const a = corner(x - sx * w, y, z - sz * w, -sx + 0.4 * fx, 0.3, -sz + 0.4 * fz, c, 0.75);
      const b = corner(x + sx * w, y, z + sz * w, sx + 0.4 * fx, 0.3, sz + 0.4 * fz, c, 0.75);
      index.push(a, mid, top, mid, b, top);
      return;
    }
    const c = LEAVES[Math.floor(random() * 4)]!;
    const w = size * (0.42 + 0.12 * random());
    // Far away without the bulge in its middle.
    const flat = far > 120;
    const centre = flat ? -1 : corner(x + fx * w * 0.7, y + size * 0.62, z + fz * w * 0.7, fx, 0.6, fz, c, 1.15);
    const ring: number[] = [];
    for (const [side, up, light] of [[-0.75, 0, 0.45], [0.75, 0, 0.45], [1, 0.5, 0.85], [0.55, 0.92, 1.25], [-0.45, 1, 1.3], [-1, 0.55, 0.9]] as const) {
      const r = 0.88 + 0.24 * random();
      ring.push(corner(x + sx * w * side * r, y + size * up * r, z + sz * w * side * r, side * sx + 0.5 * fx, up, side * sz + 0.5 * fz, c, light));
    }
    if (flat) for (let k = 2; k < 6; k++) index.push(ring[0]!, ring[k - 1]!, ring[k]!);
    else for (let k = 0; k < 6; k++) index.push(centre, ring[k]!, ring[(k + 1) % 6]!);
  };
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
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  paint.solid(g, 0xffffff);
  g.setAttribute('color', new Float32BufferAttribute(colour, 3));
}

export function buildHills(paint: Paint): void {
  const { rise: before } = paint;
  paint.rise = null;
  paint.lamps = false;
  paint.night = 0.05;
  land(paint);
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
