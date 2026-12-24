import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { prism } from '../geo.ts';
import { bar } from './paint.ts';
import type { Paint, V3 } from './paint.ts';
import type { Sign } from './signs.ts';

/* What runs along a lane in short pieces, so that it can be laid around a bend: strips, walls, fences; and tents. */

const STEEL = 0x6c7074;

export const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Places from `from` to `to`, `step` apart; between `calm` and the end, where the road is straight again, far apart. */
function steps(from: number, to: number, step: number, calm = to): number[] {
  const until = Math.max(from, Math.min(to, calm));
  const n = Math.max(1, Math.round((until - from) / step));
  const all = Array.from({ length: n + 1 }, (_, k) => from + ((until - from) * k) / n);
  if (to - until > 1) all.push(...steps(until, to, 60).slice(1));
  return all;
}

/** Where something runs along the lane: always at the same distance from its middle line, or as the place along it says. */
export type Edge = number | ((z: number) => number);
export const at = (edge: Edge, z: number) => (typeof edge === 'number' ? edge : edge(z));

/** A level strip between two edges along the lane, in steps short enough for a bend. */
export function strip(x0: Edge, x1: Edge, y: number, from: number, to: number, step: number, calm?: number): BufferGeometry {
  const places = steps(from, to, step, calm);
  const position: number[] = [];
  const index: number[] = [];
  for (const [k, z] of places.entries()) {
    position.push(at(x0, z), y, z, at(x1, z), y, z);
    const a = 2 * k;
    if (k) index.push(a - 2, a, a - 1, a - 1, a, a + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Upright faces along the lane, `face` 1: seen from the side of the garages, -1: from the other side. */
export function upright(paint: Paint, x: Edge, y0: number, y1: number, from: number, to: number, step: number, hex: number, face: 1 | -1, signs: Sign | readonly Sign[] = 'plain', part = 1, calm?: number): void {
  const places = steps(from, to, step, calm);
  for (const [k, b] of places.entries()) {
    if (!k) continue;
    const a = places[k - 1]!;
    // From the lower left on, as one looks at it.
    const [l, r] = face > 0 ? [b, a] : [a, b];
    const corners: [V3, V3, V3, V3] = [[at(x, l), y0, l], [at(x, r), y0, r], [at(x, r), y1, r], [at(x, l), y1, l]];
    paint.sign(typeof signs === 'string' ? signs : signs[k % signs.length]!, corners, undefined, hex, [0, part, 0, 1]);
  }
}

/** A wall along the lane with a top, seen from both sides. */
export function wall(paint: Paint, x: number, height: number, wide: number, from: number, to: number, step: number, hex: number, calm?: number): void {
  upright(paint, x + wide / 2, 0, height, from, to, step, hex, 1, 'plain', 1, calm);
  upright(paint, x - wide / 2, 0, height, from, to, step, hex, -1, 'plain', 1, calm);
  paint.solid(strip(x - wide / 2, x + wide / 2, height, from, to, step, calm), hex);
}

/** Posts with two rails, and one bent top. */
export function fence(paint: Paint, x: Edge, base: number, height: number, from: number, to: number, step: number): void {
  const n = Math.round((to - from) / step);
  for (let k = 0; k <= n; k++) {
    const z = from + ((to - from) * k) / n;
    paint.solid(bar([at(x, z), base, z], [at(x, z), height, z], 0.05, 3), STEEL);
    if (k === n) continue;
    const next = z + (to - from) / n;
    for (const y of [height - 0.05, (base + height) / 2]) paint.solid(bar([at(x, z), y, z], [at(x, next), y, next], 0.025, 3), STEEL);
  }
}

/** Colours of the tents' roofs, by their place. */
const ROOFS = [0xf2f0ea, 0x4a78a8, 0xf2f0ea, 0xd2ab52, 0xf2f0ea, 0x4f8a78] as const;

/** A long tent with a ridge along the lane: pale grey walls, and a roof of its own colour. */
export function tent(paint: Paint, x: number, z: number, wide: number, long: number, high: number): void {
  const [l, r] = [x - wide / 2, x + wide / 2];
  const g = prism([[l, -0.4], [r, -0.4], [r, high], [x, high + wide * 0.22], [l, high]], 'z', z - long / 2, z + long / 2);
  const normal = g.getAttribute('normal');
  const roof = Array.from({ length: normal.count }, (_, i) => normal.getY(i) > 0.3);
  paint.solid(g, 0xbfc2c0);
  const c = new Color(ROOFS[Math.abs(Math.round((x + z) / 5)) % ROOFS.length]);
  roof.forEach((yes, i) => yes && g.getAttribute('color').setXYZ(i, c.r, c.g, c.b));
}

/** An upright ring around (0, z) of `n` faces that look inwards, each corner as high as `height` says. */
export function ringOf(r: number, z: number, n: number, height: (k: number) => number, foot = -0.5): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  for (let k = 0; k <= n; k++) {
    const a = ((k % n) / n) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    position.push(r * c, foot, z + r * s, r * c, height(k % n), z + r * s);
    normal.push(-c, 0, -s, -c, 0, -s);
    if (k) index.push(2 * k - 2, 2 * k, 2 * k - 1, 2 * k, 2 * k + 1, 2 * k - 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
