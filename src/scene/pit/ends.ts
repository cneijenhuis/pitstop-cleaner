import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { mulberry32 } from '../../dirt/random.ts';
import { CORNER, ENTRY, EXIT } from '../../round/bends.ts';
import { box, prism } from '../geo.ts';
import { EDGE, ENTRY_TO, EXIT_TO, LANE_FROM, LANE_TO } from './layout.ts';
import { bar } from './paint.ts';
import type { Paint, V3 } from './paint.ts';
import type { Sign } from './signs.ts';

/*
 * Both ends of the pit lane, after photographs and satellite pictures of the real one. North (-z): the pit wall ends
 * under a leaning sign, lane and track run on side by side and follow a very wide right turn, with gravel, boards,
 * terraces and tents on its outside. South (+z): the pit entry comes out of a right turn behind the garages, the track
 * comes from the same side at the far end of the straight. Around it all a ring of trees and low hills.
 *
 * Everything is planned as if lane and track went straight on (see `bends.ts`). Nothing here shines by itself: light
 * comes from the sky alone, so that it can be worked out for another hour in one place.
 */

/** Edges of the main straight: where the wall's strip ends, the track, and the grass behind it. */
export const STRAIGHT = { strip: -17.5, near: -18.5, far: -29.5, back: -33 } as const;
/** The pit wall ends here; the arch over the lane is before that. */
const WALL_END = -108;
const ARCH = -86;
/** Where the straight ends in the south, and how far its track is built around the corner. */
const CORNER_TO = CORNER.from + 290;
/** The open country: how far it goes, and the middle of it. */
const COUNTRY = { radius: 340, z: 20 } as const;

const ASPHALT = 0x26272a;
const LANE = 0x34322e;
const LINE = 0xd8d8d2;
const GRAVEL = 0xb99767;
const GRASS = 0x5d5c38;
const CONCRETE = 0x85807a;
const STEEL = 0x6c7074;
const CANVAS = 0xe2e2dc;
const YELLOW = 0xe3b21c;
const BLUE = 0x2566b4;
const GREEN = 0x2f5a3c;
const MARGIN = 0x2f8a55;

const smooth = (a: number, b: number, v: number) => {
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

type Edge = number | ((z: number) => number);
const at = (edge: Edge, z: number) => (typeof edge === 'number' ? edge : edge(z));

/** A level strip between two edges along the lane, in steps short enough for a bend. */
function strip(x0: Edge, x1: Edge, y: number, from: number, to: number, step: number, calm?: number): BufferGeometry {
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
function upright(paint: Paint, x: Edge, y0: number, y1: number, from: number, to: number, step: number, hex: number, face: 1 | -1, signs: Sign | readonly Sign[] = 'plain', part = 1, calm?: number): void {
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
function wall(paint: Paint, x: number, height: number, wide: number, from: number, to: number, step: number, hex: number, calm?: number): void {
  upright(paint, x + wide / 2, 0, height, from, to, step, hex, 1, 'plain', 1, calm);
  upright(paint, x - wide / 2, 0, height, from, to, step, hex, -1, 'plain', 1, calm);
  paint.solid(strip(x - wide / 2, x + wide / 2, height, from, to, step, calm), hex);
}

/** Posts with two rails, and one bent top. */
function fence(paint: Paint, x: Edge, base: number, height: number, from: number, to: number, step: number): void {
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
function tent(paint: Paint, x: number, z: number, wide: number, long: number, high: number): void {
  const [l, r] = [x - wide / 2, x + wide / 2];
  const g = prism([[l, -0.4], [r, -0.4], [r, high], [x, high + wide * 0.22], [l, high]], 'z', z - long / 2, z + long / 2);
  const normal = g.getAttribute('normal');
  const roof = Array.from({ length: normal.count }, (_, i) => normal.getY(i) > 0.3);
  paint.solid(g, 0xbfc2c0);
  const c = new Color(ROOFS[Math.abs(Math.round((x + z) / 5)) % ROOFS.length]);
  roof.forEach((yes, i) => yes && g.getAttribute('color').setXYZ(i, c.r, c.g, c.b));
}

/** The tall sign at the end of the pit wall: a column that leans over the lane, and a screen that reaches out over the track. */
function leaningSign(paint: Paint, z: number): void {
  const thick = 0.45;
  const foot = [-15.3, -13] as const;
  const neck = [-11.9, -9.6] as const;
  const [y1, y2] = [11.2, 14.6];
  for (const side of [1, -1] as const) {
    // As one looks at it: from the north, west is on the right.
    const f = z - side * thick;
    const [bl, br] = side > 0 ? [foot[1], foot[0]] : foot;
    const [tl, tr] = side > 0 ? [neck[1], neck[0]] : neck;
    // The name is read upwards.
    paint.sign('totem', [[br, 0, f], [tr, y1, f], [tl, y1, f], [bl, 0, f]]);
    const [hl, hr] = side > 0 ? [-9, -20.4] : [-20.4, -9];
    paint.sign('totemHead', [[hl, y1, f], [hr, y1, f], [hr, y2, f], [hl, y2, f]], 0.75);
  }
  paint.solid(prism([foot, neck].flatMap(([a], i) => [[a, i * y1]]).concat([[neck[1], y1], [foot[1], 0]]) as [number, number][], 'z', z - thick + 0.15, z + thick - 0.15), YELLOW);
  paint.solid(box(11.4, y2 - y1, 2 * thick - 0.3, -14.7, (y1 + y2) / 2, z), YELLOW);
}

/** A green arch from `x0` to `x1`. */
function arch(paint: Paint, x0: number, x1: number, z: number, high: number): void {
  for (const x of [x0, x1]) paint.solid(box(0.9, high, 0.9, x, high / 2, z), GREEN);
  const [y0, y1] = [high - 1.9, high];
  paint.solid(box(x1 - x0, y1 - y0, 0.84, (x0 + x1) / 2, (y0 + y1) / 2, z), GREEN);
  paint.sign('wallGreen', [[x1, y0, z - 0.6], [x0, y0, z - 0.6], [x0, y1, z - 0.6], [x1, y1, z - 0.6]]);
  paint.sign('wallGreen', [[x0, y0, z + 0.6], [x1, y0, z + 0.6], [x1, y1, z + 0.6], [x0, y1, z + 0.6]]);
}

/** Terraces on the outside of the turn: a slope with rows of people, a few of them empty. */
function terrace(paint: Paint, x: Edge, from: number, to: number, step: number): void {
  const n = Math.round((to - from) / step);
  for (let k = 0; k < n; k++) {
    const [a, b] = [from + ((to - from) * k) / n, from + ((to - from) * (k + 0.94)) / n];
    const face = (dx0: number, y0: number, dx1: number, y1: number, sign: Sign, hex: number) =>
      paint.sign(sign, [[at(x, b) - dx0, y0, b], [at(x, a) - dx0, y0, a], [at(x, a) - dx1, y1, a], [at(x, b) - dx1, y1, b]], undefined, hex);
    face(1.5, 0.6, 9, 3.4, 'plain', 0x6a6258);
    for (let row = 0; row < 4; row++) {
      const [dx, y] = [2 + 1.9 * row, 0.9 + 0.7 * row];
      face(dx, y, dx, y + 0.9, row === 3 && k % 2 ? 'farEmpty' : `far${k % 3 ? 'Blue' : 'Green'}${((row + k) % 3) as 0 | 1 | 2}`, row === 3 && k % 2 ? 0x24407a : 0xffffff);
    }
  }
}

function north(paint: Paint): void {
  paint.bend = EXIT;
  const end = -EXIT_TO;
  const { strip: edge, near, far, back } = STRAIGHT;
  const from = LANE_FROM;
  // Lane, wall and what lies between them; past the wall all is one wide road that leads onto the track.
  wall(paint, EDGE.wall - 0.2, 1.1, 0.4, WALL_END, from, 12, 0x777a7c);
  upright(paint, EDGE.wall + 0.02, 0.08, 1.06, WALL_END, from, 12, 0xffffff, 1, 'wallWhite');
  paint.solid(strip(edge, EDGE.wall - 0.4, 0.04, WALL_END, from, 12), 0x4a443c);
  fence(paint, edge, 0.04, 3.4, WALL_END, from, 9);
  paint.solid(box(1.6, 1, 2.4, -13.4, 0.5, WALL_END - 1.4), YELLOW);
  paint.solid(strip(near, EDGE.wall, -0.02, end, WALL_END, 10), LANE);
  paint.solid(strip(far, near, -0.02, end, from, 10), ASPHALT);
  for (let k = 0; k < 9; k++) {
    // The marks before the place where both join: broad, and slanting towards the track.
    const [z, x] = [WALL_END - 6 - 4 * k, -14.6 + 0.12 * k];
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([x - 1.7, 0.05, z - 1.9, x - 1.7, 0.05, z - 1.1, x + 1.7, 0.05, z + 0.4, x + 1.7, 0.05, z - 0.4], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    paint.solid(g, LINE);
  }
  for (const [x, until] of [[near, WALL_END], [far, -190], [EDGE.wall + 0.4, -190]] as const) paint.solid(strip(x - 0.1, x + 0.1, 0.05, until, from, 7), LINE);
  // Kerbs on the outside in two colours, then gravel that grows ever wider, and boards behind it.
  for (let z = from - 4, k = 0; z > -230; z -= 4, k++) paint.solid(strip(far - 1.3, far - 0.1, 0.03, z - 4, z, 4), [YELLOW, BLUE, LINE][k % 3]!);
  // The green margin that one sees from the air.
  paint.solid(strip(far - 2.9, far - 1.3, 0.02, end, from - 40, 10), MARGIN);
  const outer = (z: number) => back - 1 - 34 * smooth(from - 10, from - 150, z);
  paint.solid(strip((z) => outer(z), far - 0.1, -0.04, end, from, 10), GRAVEL);
  upright(paint, outer, 0, 1.3, -180, from, 10, 0xffffff, 1, ['wallGreen', 'edgeBlue', 'wallGreen', 'wallWhite']);
  upright(paint, outer, 0, 1.3, end, -180, 14, 0xcbc9c6, 1);
  fence(paint, (z) => outer(z) - 0.4, 0, 3.8, -250, from, 13);
  terrace(paint, outer, -250, from - 6, 14);
  // Behind them white tents, a yellow tower for the race stewards, and flags.
  for (let k = 0; k < 6; k++) tent(paint, outer(-78 - 33 * k) - 19, -78 - 33 * k, 13, 25, 5.2);
  const tower = [outer(-118) - 6, -118] as const;
  for (const dx of [-1.6, 1.6]) for (const dz of [-1.6, 1.6]) paint.solid(bar([tower[0] + dx, 0, tower[1] + dz], [tower[0] + dx, 7, tower[1] + dz], 0.12, 4), YELLOW);
  paint.solid(box(4, 1.1, 4, tower[0], 5, tower[1]), YELLOW);
  paint.solid(box(4.8, 0.3, 4.8, tower[0], 7.6, tower[1]), YELLOW);
  // The inner side: a low wall with a fence, and the tents of the paddock behind the garages' end.
  wall(paint, 2.6, 1, 0.35, end + 60, from - 4, 14, CONCRETE);
  upright(paint, 2.4, 0.06, 0.96, -150, from - 4, 14, 0xffffff, -1, 'wallWhite');
  fence(paint, 2.7, 1, 3.6, -150, from - 4, 12);
  // The gable of the garages and their roof, towards the north.
  for (const [k, x] of [27, 41, 56].entries()) tent(paint, x, from - 40 - 14 * k, 11, 22, 4.5);
  // One arch over the lane, one over the straight, and between the first and the garages a blue line and a pale strip.
  arch(paint, EDGE.wall - 1.2, 3.4, ARCH, 6.4);
  arch(paint, far - 1.8, edge + 0.6, ARCH, 7.6);
  paint.solid(strip(-0.3, 0.4, 0.05, ARCH, from, 7), BLUE);
  paint.solid(strip(0.4, 2.4, 0.05, ARCH, from, 7), 0xa39d92);
  leaningSign(paint, WALL_END + 6);
  paint.bend = null;
}

function south(paint: Paint): void {
  const { near, far, back } = STRAIGHT;
  // The pit entry, around its turn, between two walls.
  paint.bend = ENTRY;
  // It leaves the track there, so the outer wall ends first.
  const end = ENTRY_TO - 10;
  const outside = ENTRY_TO - 36;
  const calm = ENTRY.from + 66;
  wall(paint, EDGE.wall - 0.2, 1.05, 0.4, LANE_TO, outside, 7, 0x777a7c, calm);
  upright(paint, EDGE.wall + 0.02, 0.06, 1, LANE_TO, calm, 7, 0xffffff, 1, 'wallGreen', 0.7);
  fence(paint, EDGE.wall - 0.3, 1, 3.3, LANE_TO, 190, 9);
  wall(paint, 1.2, 1.05, 0.4, LANE_TO + 2, end, 7, CONCRETE, calm);
  upright(paint, 0.98, 0.06, 1, LANE_TO + 2, calm, 7, 0xffffff, -1, 'wallWhite', 0.7);
  paint.bend = null;

  // The straight goes on to where the track comes in from the right turn before it.
  paint.bend = CORNER;
  const [from, to] = [LANE_TO, CORNER_TO];
  const straight = CORNER.from + 76;
  paint.solid(strip(far, STRAIGHT.strip, -0.02, CORNER.from, to, 7, straight), ASPHALT);
  paint.solid(strip(far, STRAIGHT.strip, -0.02, from, CORNER.from, 100), ASPHALT);
  for (const x of [near, far]) paint.solid(strip(x - 0.12, x + 0.12, 0.05, from, CORNER.from, 100), LINE);
  for (const x of [near, far]) paint.solid(strip(x - 0.12, x + 0.12, 0.05, CORNER.from, straight, 7), LINE);
  for (let z = CORNER.from - 10, k = 0; z < CORNER.from + 40; z += 4, k++) {
    paint.solid(strip(near + 0.1, near + 1.3, 0.03, z, z + 4, 4), [YELLOW, BLUE, LINE][k % 3]!);
    paint.solid(strip(far - 1.3, far - 0.1, 0.03, z, z + 4, 4), [YELLOW, BLUE, LINE][(k + 1) % 3]!);
  }
  paint.solid(strip(far - 2.9, far - 1.3, 0.02, 150, CORNER.from + 40, 7), MARGIN);
  const outer = (z: number) => back - 16 * smooth(150, 200, z);
  paint.solid(strip(outer, far - 0.1, -0.04, 150, to, 7, straight), GRAVEL);
  paint.solid(strip(back, far, -0.04, from, 150, 60), GRASS);
  upright(paint, outer, 0, 1.2, 150, to, 10, 0xffffff, 1, 'wallWhite', 1, straight);
  fence(paint, (z) => outer(z) - 0.4, 0, 3.6, 150, 290, 14);
  paint.bend = null;
  // Gravel and grass between the entry and the track, with a wall of tyres where they part.
  paint.solid(strip(STRAIGHT.strip, EDGE.wall - 0.4, 0, LANE_TO, ENTRY.from + 12, 14), 0x4a443c);

  // The circuit's white building beyond the corner, with people on its roof, and the big wheel of the fair.
  const [bx, bz] = [-34, 296];
  paint.solid(box(44, 8, 16, bx, 4, bz + 8), 0xd8d8d4);
  paint.sign('centre', [[bx + 22, 0.6, bz - 0.1], [bx - 22, 0.6, bz - 0.1], [bx - 22, 8, bz - 0.1], [bx + 22, 8, bz - 0.1]]);
  paint.solid(box(30, 3.4, 12, bx + 5, 9.7, bz + 9), 0x3a3d40);
  paint.sign('farBlue1', [[bx + 22, 8, bz + 0.6], [bx - 22, 8, bz + 0.6], [bx - 22, 9.1, bz + 0.6], [bx + 22, 9.1, bz + 0.6]]);
  bigWheel(paint, -76, 21, 282, 18);
  for (const [x, z] of [[-70, 200], [-74, 236], [34, 236], [50, 210]] as const) tent(paint, x, z, 14, 24, 5);
  // Paddock behind the garages' end: vans and tents.
  for (const [k, z] of [106, 122, 141].entries()) tent(paint, 27 + 9 * k, z, 12, 13, 4.2);
}

function bigWheel(paint: Paint, x: number, y: number, z: number, r: number): void {
  const n = 14;
  paint.night = 3;
  const p = (k: number, f = 1, dz = 0): V3 => [x + f * r * Math.cos((k * 2 * Math.PI) / n), y + f * r * Math.sin((k * 2 * Math.PI) / n), z + dz];
  for (let k = 0; k < n; k++) {
    paint.solid(bar(p(k), p(k + 1), 0.2, 3), CANVAS);
    paint.solid(bar([x, y, z], p(k), 0.08, 3), CANVAS);
    const [cx, cy] = p(k, 1.05);
    paint.solid(box(1.5, 1.5, 1.5, cx, cy - 0.5, z), CANVAS);
  }
  for (const s of [-1, 1]) paint.solid(bar([x, y, z + 1], [x + s * 9, 0, z + 1], 0.4, 4), CANVAS);
  paint.night = 0;
}

/** What closes the view on all sides: open ground, a wood in front of low hills. */
function country(paint: Paint): void {
  const { radius, z } = COUNTRY;
  const random = mulberry32(12);
  const ring = (r: number, n: number, hex: number, height: (k: number) => number, foot = -0.5) => {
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
    paint.solid(g, hex);
  };
  const wave = (k: number, n: number, m: number, shift: number) => Math.sin((k / n) * Math.PI * 2 * m + shift);
  ring(radius, 60, 0x66745f, (k) => 15 + 3 * wave(k, 60, 3, 1) + 2.2 * wave(k, 60, 7, 2));
  let tall = 9;
  const wood = Array.from({ length: 150 }, () => (tall = Math.min(12, Math.max(6.5, tall + (random() - 0.5) * 3))));
  ring(radius - 8, 150, 0x3a4a2c, (k) => wood[k]! + 1.4 * wave(k, 150, 5, 0));
  // The ground, lower than all that lies on it.
  const n = 40;
  const position = [0, -0.3, z];
  const index: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    position.push((radius + 1) * Math.cos(a) * 1.01, -0.3, z + (radius + 1) * Math.sin(a) * 1.01);
    index.push(0, 1 + ((k + 1) % n), 1 + k);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  paint.solid(g, GRASS);
}

export function buildEnds(paint: Paint): void {
  paint.lamps = false;
  north(paint);
  south(paint);
  country(paint);
  paint.lamps = true;
}
