import { CylinderGeometry } from 'three';
import { FIRST_TURN, LAST_TURN } from '../../../track/loosail.ts';
import { box } from '../../geo.ts';
import { EDGE } from '../../pit/layout.ts';
import { bar, hose } from '../../pit/paint.ts';
import type { Paint, V3 } from '../../pit/paint.ts';
import { at, fence, smooth, strip, upright } from '../../pit/strips.ts';
import type { Edge } from '../../pit/strips.ts';
import { ENTRY_TO, EXIT_TO, FENCE, GANTRY, JOINED, MAST, MASTS, STAND, TRACK, WALL_FROM, WALL_TO } from './layout.ts';

/*
 * Beside the lane of Loosail: a low concrete wall with a high wire fence that bends over at its top, frames of steel behind
 * it, the track, and a long stand under a flat white roof. At both ends track and lane become one, which turns far round
 * to the right between purple-red run-off and white saw-teeth. Tall masts light it all.
 */

const ASPHALT = 0x434548;
const LINE = 0xeceae4;
const CONCRETE = 0xc2bcae;
const STEEL = 0xaab0b2;
const WHITE = 0xe8e6df;
/** The colour of the place: it stays at the track, away from our box. */
const MAROON = 0x6e1836;
const BLUE = 0x23457e;
const ORANGE = 0xc77434;
const SAND = 0xcdb68e;

/** Lays what `draw` adds along the lane, around its turns, once towards the south and once towards the north. */
function along(paint: Paint, from: number, to: number, draw: (from: number, to: number) => void): void {
  for (const [bend, a, b] of [[FIRST_TURN, from, Math.min(to, 0)], [LAST_TURN, Math.max(from, 0), to]] as const) {
    if (b - a < 0.01) continue;
    paint.bend = bend;
    draw(a, b);
  }
  paint.bend = null;
}

function wall(paint: Paint): void {
  const x = EDGE.wall;
  const [from, to] = [WALL_FROM, WALL_TO];
  upright(paint, x, 0, 0.92, from, to, 10, CONCRETE, 1, ['wallJoint']);
  paint.solid(strip(x - 0.35, x, 0.92, from, to, 200), 0xd8d3c6);
  // The platform behind it, and the wall towards the track.
  paint.solid(strip(TRACK.near + 0.9, x - 0.35, 0.35, from, to, 200), 0xb5ae9f);
  upright(paint, TRACK.near + 0.9, 0, 1.1, from, to, 20, WHITE, -1, ['farBoards']);
  for (const z of [from, to]) paint.solid(box(0.5, 1, 0.5, x - 0.2, 0.5, z), CONCRETE);
  paint.spots.push([x + 0.1, (from + to) / 2, 0.45, (to - from) / 2]);
  // The fence: posts on the wall that lean over the platform at their top, and wires.
  const top: V3 = [x - 0.95, FENCE + 0.45, 0];
  for (let z = from; z <= to + 0.1; z += 2.5) {
    const near = Math.abs(z) < 30;
    paint.solid(bar([x - 0.18, 0.92, z], [x - 0.18, FENCE - 0.5, z], 0.035, near ? 4 : 3), STEEL);
    paint.solid(bar([x - 0.18, FENCE - 0.5, z], [top[0], top[1], z], 0.03, 3), STEEL);
  }
  const wire = (px: number, y: number, r: number, a: number, b: number) => paint.solid(bar([px, y, a], [px, y, b], r, 3), STEEL);
  for (const y of [1.5, 2.6, FENCE - 0.5]) wire(x - 0.18, y, 0.026, from, to);
  for (const k of [0.5, 1]) wire(x - 0.18 + k * (top[0] - x + 0.18), FENCE - 0.5 + k * 0.95, 0.024, from, to);
  // The finer ones only where they do not run together.
  for (let y = 1.13; y < FENCE - 0.5; y += 0.22) wire(x - 0.18, y, 0.009, -20, 26);
  for (let z = -10; z < 16; z += 0.25) if (Math.abs(z / 2.5 - Math.round(z / 2.5)) > 0.02) paint.solid(bar([x - 0.18, 0.92, z], [x - 0.18, FENCE - 0.5, z], 0.007, 3), STEEL);
  // Frames of steel on the platform, with steps and a rail.
  for (let z = from + 6; z < to - 6; z += 10) {
    for (const dz of [0, 1.6, 3.2]) {
      paint.solid(bar([x - 2.4, 0.35, z + dz], [x - 2.4, 2.9, z + dz], 0.035, 3), STEEL);
      paint.solid(bar([x - 0.7, 0.35, z + dz], [x - 2.4, 1.9, z + dz], 0.035, 3), STEEL);
    }
    for (const [dx, y] of [[2.4, 2.9], [2.4, 1.9], [1.5, 1.1]] as const) paint.solid(bar([x - dx, y, z], [x - dx, y, z + 3.2], 0.03, 3), STEEL);
    paint.solid(box(0.7, 0.05, 3.2, x - 2.05, 1.9, z + 1.6), 0x8f9698);
  }
}

/** Right edge of the track, or of the one road that it becomes together with the lane, and its left one. */
const right: Edge = (z) => {
  const wide = z > 0 ? 1 - smooth(WALL_TO, JOINED.south, z) : 1 - smooth(-WALL_FROM + 4, -JOINED.north, -z);
  return z < WALL_FROM || z > WALL_TO ? TRACK.near + (EDGE.wall + 14 - TRACK.near) * wide : TRACK.near;
};
const left = TRACK.far;

function track(paint: Paint): void {
  along(paint, -EXIT_TO, ENTRY_TO, (from, to) => {
    paint.solid(strip(left, right, 0.006, from, Math.min(to, WALL_FROM), 5), ASPHALT);
    paint.solid(strip(left, TRACK.near + 0.6, 0, Math.max(from, WALL_FROM), Math.min(to, WALL_TO), 9), ASPHALT);
    if (to > WALL_TO) paint.solid(strip(left, right, 0.006, WALL_TO, to, 5), ASPHALT);
  });
  for (const [a, b] of [[-EXIT_TO, WALL_FROM], [WALL_FROM, WALL_TO], [WALL_TO, ENTRY_TO]] as const) {
    along(paint, a, b, (from, to) => {
      paint.solid(strip(left + 0.15, left + 0.4, 0.03, from, to, 5), LINE);
      paint.solid(strip((z) => at(right, z) - 0.4, (z) => at(right, z) - 0.15, 0.03, from, to, 5), LINE);
    });
  }
  // Rubber on the way through both turns.
  along(paint, -210, 240, (from, to) => {
    for (const x of [-22.6, -20.8]) paint.solid(strip((z) => x + 1.6 * Math.sin(z / 41), (z) => x + 0.55 + 1.6 * Math.sin(z / 41), 0.045, from, to, 5), 0x333538);
  });
  // The grid.
  for (let k = 0; k < 14; k++) {
    const [z, x] = [-38 + k * 8, k % 2 ? -18.4 : -24];
    paint.solid(box(2.2, 0.02, 0.13, x, 0.02, z), LINE);
    for (const s of [-1, 1]) paint.solid(box(0.13, 0.02, 0.8, x + 1.05 * s, 0.02, z + 0.4), LINE);
  }
  for (let k = 0; k < 14; k++) for (const s of [0, 1]) if ((k + s) % 2) paint.solid(box(0.8, 0.02, 0.7, TRACK.far + 0.8 + 0.82 * k, 0.035, 56 + 0.7 * s), LINE);
}

/** The strip between track and stand: a wall with boards, and a high fence. */
function opposite(paint: Paint): void {
  along(paint, -78, 146, (from, to) => {
    paint.solid(strip(TRACK.rail - 1.6, (z) => at(left, z), -0.02, from, to, 10), 0xaaa18c);
    upright(paint, TRACK.rail, 0, 1.15, from, to, 20, 0xffffff, 1, ['farBoards']);
    paint.solid(strip(TRACK.rail - 0.4, TRACK.rail, 1.15, from, to, 10), CONCRETE);
    fence(paint, TRACK.rail - 0.2, 1.15, 4.4, from, to, 5);
  });
}

/** The long stand: seats the colour of sand under a flat white roof on slender columns, with its name along the edge. */
function stand(paint: Paint, lamps: Paint): void {
  const { from, to, front, back, roof } = STAND;
  const long = to - from;
  const middle = (from + to) / 2;
  const [count, deep, high] = [10, 1.6, 0.7];
  paint.sign('plain', [[front, 0, to], [front, 0, from], [front, 2.4, from], [front, 2.4, to]], 0.05, 0xb8ae9a);
  const top = front - 0.2 - deep * count;
  paint.sign('plain', [[front - 0.2, 2.4, to], [front - 0.2, 2.4, from], [top, 2.4 + high * count, from], [top, 2.4 + high * count, to]], 0.08, 0x8f877a);
  for (let row = 0; row < count; row++) {
    for (let z = from, k = 0; z < to - 0.1; z += 20, k++) {
      const end = Math.min(to, z + 20);
      const [x, up] = [front - 0.25 - deep * row, 2.4 + high * row];
      paint.sign((row * 3 + k * 5) % 7 < 4 ? 'sandSeats0' : 'sandSeats1', [[x, up, end], [x, up, z], [x, up + 0.9, z], [x, up + 0.9, end]], 0.1, 0xffffff, [0, (end - z) / 20, 0, 1]);
    }
  }
  paint.sign('plain', [[top, 9.4, to], [top, 9.4, from], [top, 12, from], [top, 12, to]], 0.04, 0x4a5358);
  const f = front + 2;
  // The roof: thin and level, its edge with the name of the place, its underside lit blue at night.
  paint.sign('washBlue', [[f, roof - 0.2, from - 3], [f, roof - 0.2, to + 3], [back, roof - 1, to + 3], [back, roof - 1, from - 3]], 0.26);
  // A line of light along its edge.
  paint.solid(box(0.16, 0.24, to - from + 6, f + 0.1, roof - 0.34, middle), 0xffffff, 1, 'washViolet');
  paint.sign('plain', [[f, roof + 0.7, to + 3], [f, roof + 0.7, from - 3], [back, roof, from - 3], [back, roof, to + 3]], undefined, 0xf0eee8);
  paint.sign('plain', [[f, roof - 0.2, to + 3], [f, roof - 0.2, from - 3], [f, roof + 0.7, from - 3], [f, roof + 0.7, to + 3]], 0.2, WHITE);
  for (const z of [-28, 24, 76]) paint.sign('standName', [[f + 0.05, roof - 0.9, z + 11], [f + 0.05, roof - 0.9, z - 11], [f + 0.05, roof + 0.8, z - 11], [f + 0.05, roof + 0.8, z + 11]], 0.55);
  for (let z = from; z <= to + 0.1; z += 13.5) {
    paint.solid(bar([top - 1, 0, z], [top - 1, roof - 0.7, z], 0.26, 4), WHITE);
    paint.solid(bar([top - 0.8, 10, z], [front - 4, roof - 0.3, z], 0.14, 4), WHITE);
  }
  paint.solid(box(0.3, 9.4, long, top - 1.4, 4.7, middle), 0xb3aa98);
  for (const [z, s] of [[from, 1], [to, -1]] as const) paint.solid(box(top - front + 1.2 < 0 ? front - top : 1, 2.4, 0.3, (front + top) / 2, 1.2, z - 0.15 * s), 0xb8ae9a);
  for (let z = from + 5; z < to; z += 10) lamps.solid(box(1.4, 0.08, 0.6, front - 4, roof - 0.5, z), 0xffffff, 0.75);
  // Stairs that wind around a white drum, at both ends.
  for (const z of [from - 13, to + 13]) {
    const [cx, r] = [-44, 5.2];
    paint.solid(new CylinderGeometry(2.6, 2.6, 13.6, 14, 1, true).translate(cx, 6.8, z), 0xe2dfd6);
    const way: V3[] = Array.from({ length: 33 }, (_, k) => [cx + r * Math.cos(k * 0.62), 0.6 + 0.4 * k, z + r * Math.sin(k * 0.62)] as const);
    paint.solid(hose(way, 0.55, 100, 4), WHITE);
    paint.solid(new CylinderGeometry(6, 6, 0.4, 20).translate(cx, 13.9, z), WHITE);
  }
}

/** The board over the track, in the colour of the place. */
function gantry(paint: Paint): void {
  const { z, low, high } = GANTRY;
  const [x0, x1] = [TRACK.rail - 0.6, TRACK.near + 1.4];
  for (const x of [x0, x1]) paint.solid(box(0.6, high, 0.6, x, high / 2, z), 0x8f9698);
  paint.solid(box(x1 - x0, high - low, 0.9, (x0 + x1) / 2, (high + low) / 2, z), MAROON);
  for (const s of [-1, 1]) {
    const [l, r] = s > 0 ? [x0, x1] : [x1, x0];
    const at = z + 0.47 * s;
    paint.sign('gantryName', [[l, low, at], [r, low, at], [r, high, at], [l, high, at]], 0.8);
  }
}

/** One of the turns: a kerb of white teeth, purple-red run-off with blue and orange beyond it, a wall with boards, and sand. */
function turn(paint: Paint, way: 1 | -1): void {
  paint.bend = way < 0 ? FIRST_TURN : LAST_TURN;
  paint.lamps = false;
  paint.night = 0.5;
  /** Metres beyond our box, as places along the lane in rising order. */
  const span = (near: number, far: number): readonly [number, number] => (way < 0 ? [-far, -near] : [near, far]);
  const end = way < 0 ? EXIT_TO : ENTRY_TO;
  const [begin, full] = way < 0 ? [78, 112] : [146, 178];
  const kerb = (edge: Edge, side: 1 | -1, near: number, far: number) => {
    const e = (off: number) => (p: number) => at(edge, p) + off * side;
    const lay = (a: number, b: number, y: number, hex: number) => paint.solid(strip(side > 0 ? e(a) : e(b), side > 0 ? e(b) : e(a), y, ...span(near, far), 4), hex);
    lay(0, 1.5, 0.05, MAROON);
    for (let m = near; m < far; m += 3) {
      const [z0, z1] = span(m, m + 1.7);
      // A tooth: broad at the track and pointed away from it.
      const tooth = (z: number) => e(0.1 + 1.3 * ((z - z0) / (z1 - z0)))(z);
      paint.solid(strip(side > 0 ? e(0) : tooth, side > 0 ? tooth : e(0), 0.075, z0, z1, 1.7), LINE);
    }
  };
  kerb(left, -1, begin - 16, end - 8);
  kerb(right, 1, full - 4, full + 74);
  const wide = (z: number) => 3 + 23 * smooth(begin, full + 6, Math.abs(z)) * (1 - 0.4 * smooth(full + 70, end, Math.abs(z)));
  const outer = (z: number) => at(left, z) - wide(z);
  const [z0, z1] = span(way < 0 ? 78 : 146, end);
  const lane = (a: number, b: number, hex: number) => paint.solid(strip((z) => at(left, z) - 1.5 - (wide(z) - 1.5) * b, (z) => at(left, z) - 1.4 - (wide(z) - 1.4) * a, 0.0, z0, z1, 5), hex);
  lane(0, 0.42, MAROON);
  lane(0.42, 0.72, BLUE);
  lane(0.72, 1, way < 0 ? ORANGE : 0x3d3f43);
  upright(paint, outer, 0, 1.2, z0, z1, 6, 0xffffff, 1, ['turnBoards']);
  paint.solid(strip((z) => outer(z) - 0.5, outer, 1.2, z0, z1, 6), CONCRETE);
  fence(paint, (z) => outer(z) - 0.3, 1.2, 4.2, z0, z1, 8);
  paint.solid(strip((z) => outer(z) - 16, outer, -0.1, z0, z1, 6), SAND);
  const inner = (z: number) => at(right, z) + 7;
  const [i0, i1] = span(way < 0 ? 66 : 138, end);
  paint.solid(strip((z) => at(right, z) - 0.05, (z) => inner(z) + 5, -0.03, i0, i1, 6), SAND);
  upright(paint, inner, 0, 1, i0, i1, 7, CONCRETE, 1);
  upright(paint, (z) => inner(z) - 0.02, 0, 1, i0, i1, 7, CONCRETE, -1);
  paint.night = 0;
  paint.lamps = true;
  paint.bend = null;
}

/** A tall mast with three rows of lamps at its top, turned to the box. */
function mast(paint: Paint, lamps: Paint, x: number, z: number): void {
  paint.solid(bar([x, -0.3, z], [x, MAST - 1.5, z], 0.34, 6), 0x9ea4a6);
  const far = Math.hypot(x, z);
  const [ux, uz] = [-z / far, x / far];
  const corner = (s: number, y: number, off: number): V3 => [x + ux * s - (x / far) * off, y, z + uz * s - (z / far) * off];
  const quad = (off: number, w: number, y0: number, y1: number): [V3, V3, V3, V3] => [corner(-w, y0, off), corner(w, y0, off), corner(w, y1, off), corner(-w, y1, off)];
  paint.sign('plain', quad(0.3, 3.4, MAST - 2.2, MAST + 2.2), undefined, 0x595f63);
  paint.sign('plain', [...quad(0.28, 3.4, MAST - 2.2, MAST + 2.2)].map((_, i, all) => all[[1, 0, 3, 2][i]!]!) as unknown as [V3, V3, V3, V3], undefined, 0x595f63);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) {
    const s = -2.6 + 1.3 * k;
    const y = MAST - 1.4 + 1.4 * r;
    lamps.sign('plain', [corner(s - 0.45, y - 0.42, 0.4), corner(s + 0.45, y - 0.42, 0.4), corner(s + 0.45, y + 0.42, 0.4), corner(s - 0.45, y + 0.42, 0.4)], 1);
  }
}

export function buildTrackSide(paint: Paint, lamps: Paint): void {
  // At night the masts light wall, fence and track, and less of it all beyond.
  paint.night = 0.22;
  wall(paint);
  paint.lamps = false;
  paint.night = 0.42;
  track(paint);
  opposite(paint);
  paint.night = 0.1;
  stand(paint, lamps);
  paint.night = 0.3;
  gantry(paint);
  turn(paint, -1);
  turn(paint, 1);
  paint.lamps = false;
  paint.night = 0.25;
  for (const [x, z] of MASTS) mast(paint, lamps, x, z);
  paint.night = 0;
  paint.lamps = true;
}
