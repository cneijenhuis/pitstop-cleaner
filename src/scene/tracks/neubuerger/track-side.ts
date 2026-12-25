import { FIRST_TURN, LAST_TURN } from '../../../track/neubuerger.ts';
import { box, prism } from '../../geo.ts';
import { EDGE } from '../../pit/layout.ts';
import { bar, hose, person } from '../../pit/paint.ts';
import type { Clothes, Paint, V3 } from '../../pit/paint.ts';
import { at, fence, smooth, strip, upright } from '../../pit/strips.ts';
import type { Edge } from '../../pit/strips.ts';
import { ENTRY_TO, EXIT_TO, JOINED, STAND, TRACK, WALL_FROM, WALL_TO } from './layout.ts';

/*
 * Beside the lane of the Neubürgerring: a low wall, on it the teams' stands under white, blue and dark canopies, the track,
 * and close behind it one long stand with grey seats under a dark roof. At both ends track and lane become one, which turns
 * to the right around pale gravel.
 */

const ASPHALT = 0x4b4d50;
const LINE = 0xe6e8e8;
const CONCRETE = 0xaeb3b5;
const STEEL = 0x7d8588;
const DARK = 0x24282c;
const GRASS = 0x66713a;
const GRAVEL = 0xb7a98a;
const BLUE = 0x1668ba;
const WHITE = 0xe9edee;
/** White canopies: a little blue, as the light at night is warm. */
const CANOPY = 0xd6e4f2;
const TYRES = 0x1d2023;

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
  along(paint, WALL_FROM, WALL_TO, (from, to) => {
    upright(paint, x, 0, 0.62, from, to, 8, CONCRETE, 1);
    paint.solid(strip(x - 0.4, x, 0.62, from, to, 8), 0xc4c8c9);
    // Behind it a platform for the stands, and the wall towards the track.
    paint.solid(strip(TRACK.near + 0.9, x - 0.4, 0.3, from, to, 8), 0x8b9092);
    upright(paint, TRACK.near + 0.9, 0, 1.1, from, to, 10, WHITE, -1, ['wallWhite', 'plain']);
    paint.solid(strip(TRACK.near + 0.6, TRACK.near + 0.9, 1.1, from, to, 10), CONCRETE);
    // Two thin rails on the wall.
    for (const y of [0.95, 1.25]) upright(paint, x - 0.2, y - 0.025, y + 0.025, from, to, 10, STEEL, 1);
  });
  paint.solid(box(0.5, 1, 0.5, x - 0.2, 0.5, WALL_TO), CONCRETE);
  paint.spots.push([x + 0.1, 30, 0.45, 84]);
}

const PEOPLE: readonly Clothes[] = [[0x1f4f86, 0x23262a, 0x7a5f4a], [0x2b3036, 0x1d2024, 0x8a6c54]];
/** The teams' stands: a box open towards the lane, under a canopy that reaches out over the wall. */
function stalls(paint: Paint, lamps: Paint): void {
  let k = 0;
  for (let z = -33.5; z < 118; z += 7.5, k++) {
    if (Math.abs(z - 74) < 3) continue;
    const [x0, x1] = [-14.3, -12.3];
    const wide = 2.4 + 0.35 * (k % 3);
    const colour = [CANOPY, BLUE, DARK, CANOPY, 0x0b8f63][k % 5]!;
    paint.sign('stall', [[x0, 0.3, z + wide], [x0, 0.3, z - wide], [x0, 2.9, z - wide], [x0, 2.9, z + wide]], [0.5, 0.95], 0xffffff, [0.125 * ((k * 2) % 4), 0.125 * ((k * 2) % 4) + 0.625, 0, 1]);
    for (const s of [-1, 1]) paint.solid(box(x1 - x0, 2.6, 0.08, (x0 + x1) / 2, 1.6, z + s * wide), colour);
    paint.solid(box(0.08, 2.6, 2 * wide, x0 - 0.06, 1.6, z), colour);
    // A board on either side.
    const part = [(k % 4) / 4 + 0.03, (k % 4) / 4 + 0.22, 0.14, 0.8] as const;
    for (const [at, a, b] of [[z + wide + 0.05, x0 + 0.1, x1 - 0.1], [z - wide - 0.05, x1 - 0.1, x0 + 0.1]] as const) paint.sign('boards', [[a, 1.9, at], [b, 1.9, at], [b, 2.55, at], [a, 2.55, at]], 0.3, 0xffffff, part);
    paint.solid(prism([[x0 - 0.2, 2.9], [x0 - 0.2, 3.1], [x1 + 0.75, 3.36], [x1 + 0.75, 3.12]], 'z', z - wide - 0.12, z + wide + 0.12), colour);
    paint.solid(box(0.6, 0.06, 2 * wide - 0.3, x1 - 0.1, 1.02, z), 0xc8ced2);
    paint.solid(box(0.05, 0.7, 2 * wide - 0.3, x1 + 0.12, 0.66, z), colour === CANOPY ? 0xd5dadc : colour);
    lamps.solid(box(0.08, 0.05, 2 * wide - 0.6, x0 + 0.6, 2.84, z), 0xe8f2ff, 0.9);
    // A coloured line along the canopy's edge.
    lamps.solid(box(0.05, 0.06, 2 * wide, x1 + 0.78, 3.2, z), [0x3a86ff, 0x5affb4, 0xffb03a][k % 3]!, 0.8);
    if (z > 5) person(paint, x1 - 0.75, z + (k % 2 ? 0.7 : -0.9), Math.PI / 2 + 0.3, PEOPLE[k % 2]!, k % 3 ? 'arms' : 'stand', 0.3);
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
      paint.solid(strip(left + 0.15, left + 0.35, 0.03, from, to, 5), LINE);
      paint.solid(strip((z) => at(right, z) - 0.35, (z) => at(right, z) - 0.15, 0.03, from, to, 5), LINE);
    });
  }
  // Rubber on the way through both turns.
  along(paint, -210, 240, (from, to) => {
    for (const x of [-22.6, -20.8]) paint.solid(strip((z) => x + 1.6 * Math.sin(z / 41), (z) => x + 0.55 + 1.6 * Math.sin(z / 41), 0.045, from, to, 5), 0x3a3c3f);
  });
  // The grid, and the line in chequers.
  for (let k = 0; k < 14; k++) {
    const [z, x] = [-38 + k * 8, k % 2 ? -18.4 : -24];
    paint.solid(box(2.2, 0.02, 0.13, x, 0.02, z), LINE);
    for (const s of [-1, 1]) paint.solid(box(0.13, 0.02, 0.8, x + 1.05 * s, 0.02, z + 0.4), LINE);
  }
  for (let k = 0; k < 14; k++) for (const s of [0, 1]) if ((k + s) % 2) paint.solid(box(0.8, 0.02, 0.7, TRACK.far + 0.8 + 0.82 * k, 0.035, 66 + 0.7 * s), LINE);
}

/** The strip between track and stand: a wall with boards, and a high fence. */
function opposite(paint: Paint): void {
  along(paint, -96, 150, (from, to) => {
    paint.solid(strip(TRACK.rail - 1.6, (z) => at(left, z), -0.02, from, to, 10), 0x7c8078);
    upright(paint, TRACK.rail, 0, 1.15, from, to, 10, WHITE, 1, ['wallWhite', 'plain', 'plain']);
    paint.solid(strip(TRACK.rail - 0.4, TRACK.rail, 1.15, from, to, 10), CONCRETE);
    fence(paint, TRACK.rail - 0.2, 1.15, 3.9, from, to, 5);
  });
}

/** Rows of grey seats on a slope, a step each. */
function rows(paint: Paint, front: number, y: number, count: number, from: number, to: number, [deep, high]: readonly [number, number]): void {
  paint.sign('plain', [[front, y, to], [front, y, from], [front - deep * count, y + high * count, from], [front - deep * count, y + high * count, to]], 0.08, 0x787e82);
  for (let row = 0; row < count; row++) {
    for (let z = from, k = 0; z < to - 0.1; z += 20, k++) {
      const end = Math.min(to, z + 20);
      const [x, up] = [front - 0.05 - deep * row, y + high * row];
      paint.sign((row * 3 + k * 5) % 7 < 3 ? 'greySeats0' : 'greySeats1', [[x, up, end], [x, up, z], [x, up + 0.9, z], [x, up + 0.9, end]], 0.22, 0xffffff, [0, (end - z) / 20, 0, 1]);
    }
  }
}

/** The long stand: a glazed walk behind the last row, and a dark roof that rises towards the track. */
function stand(paint: Paint, lamps: Paint): void {
  const { from, to, front, back } = STAND;
  const middle = (from + to) / 2;
  const long = to - from;
  paint.sign('plain', [[front, 0, to], [front, 0, from], [front, 2.4, from], [front, 2.4, to]], 0.05, 0x9aa0a3);
  rows(paint, front - 0.2, 2.4, 11, from, to, [1.6, 0.7]);
  const top = front - 0.2 - 1.6 * 11;
  // The walk: dark glass, lit here and there.
  for (let z = from, k = 0; z < to - 1; z += 20, k++) {
    const end = Math.min(to, z + 20);
    paint.sign('glass', [[top, 10.2, end], [top, 10.2, z], [top, 13, z], [top, 13, end]], 0.04, 0x8fa4ac, [0, (end - z) / 20, 0, 1]);
  }
  const f = front + 1.5;
  const [y0, y1] = [16.6, 13.6];
  paint.sign('plain', [[f, y0, to], [f, y0, from], [back, y1, from], [back, y1, to]], 0.05, 0x3a4046);
  paint.sign('plain', [[f, y0 + 0.5, from], [f, y0 + 0.5, to], [back, y1 + 0.5, to], [back, y1 + 0.5, from]], undefined, 0x2c3136);
  // Its edge: a dark girder with a pale line, and boards.
  paint.sign('plain', [[f + 0.02, y0 - 0.35, to], [f + 0.02, y0 - 0.35, from], [f + 0.02, y0 + 0.6, from], [f + 0.02, y0 + 0.6, to]], 0.05, 0x343b41);
  paint.sign('plain', [[f + 0.04, y0 + 0.42, to], [f + 0.04, y0 + 0.42, from], [f + 0.04, y0 + 0.6, from], [f + 0.04, y0 + 0.6, to]], 0.05, 0xb9c1c5);
  for (let z = from + 14; z < to - 10; z += 40) paint.sign('boards', [[f + 0.3, y0 - 1.5, z + 10], [f + 0.3, y0 - 1.5, z], [f + 0.3, y0 - 0.45, z], [f + 0.3, y0 - 0.45, z + 10]], 0.3, 0xffffff, [0, 0.5, 0.05, 0.95]);
  for (let z = from; z <= to + 0.1; z += 10) {
    paint.solid(bar([top - 1, 0, z], [top - 1, y1 + 0.6, z], 0.28, 4), DARK);
    paint.solid(bar([top - 0.6, 10.4, z], [f, y0 - 0.2, z], 0.16, 4), 0x4a5258);
    paint.solid(bar([top, y1 + 0.5, z], [f, y0 - 0.1, z], 0.12, 3), 0x4a5258);
  }
  for (const z of [from, to]) paint.solid(prism([[front, 0], [front, 2.6], [top, 10.4], [top, 13.4], [back, 13.6], [back, 0]], 'z', z - 0.15, z + 0.15), 0x8d9497);
  paint.solid(box(0.3, 13.6, long, back, 6.8, middle), 0x5a6166);
  for (let z = from + 5; z < to; z += 10) lamps.solid(box(1.2, 0.08, 0.5, front - 7, 15, z), 0xf0f6ff, 0.6);
}

/** What stands beyond the stand's ends: a white hall, a second stand under a bowed white roof, and rails that loop. */
function beyond(paint: Paint, lamps: Paint): void {
  // The hall.
  const [x, z0, z1] = [-38, 112, 176];
  paint.sign('hall', [[x, 0, z1], [x, 0, z0], [x, 13, z0], [x, 13, z1]], 0.06);
  paint.sign('hall', [[x - 50, 0, z0], [x, 0, z0], [x, 13, z0], [x - 50, 13, z0]].reverse().map((_, i, all) => all[(i + 2) % 4]!) as unknown as [V3, V3, V3, V3], 0.12);
  paint.solid(box(50, 12.8, z1 - z0 - 0.4, x - 25.2, 6.4, (z0 + z1) / 2), 0xd9dfe1);
  // The white stand, along the way to the first turn.
  paint.bend = FIRST_TURN;
  const [a, b] = [-134, -80];
  rows(paint, -34, 1.6, 7, a, b, [1.5, 0.65]);
  paint.sign('plain', [[-33.9, 0, b], [-33.9, 0, a], [-33.9, 1.7, a], [-33.9, 1.7, b]], undefined, 0xc9ced0);
  const bow = [[-31.5, 10.2], [-36, 11.6], [-42, 11.4], [-48, 9.4]] as const;
  for (let k = 1; k < bow.length; k++) {
    const [[xa, ya], [xb, yb]] = [bow[k - 1]!, bow[k]!];
    for (let z = a; z < b; z += 13.5) {
      paint.sign('plain', [[xa, ya, z + 13.5], [xa, ya, z], [xb, yb, z], [xb, yb, z + 13.5]], 0.12, 0xd5dbdd);
      paint.sign('plain', [[xa, ya + 0.3, z], [xa, ya + 0.3, z + 13.5], [xb, yb + 0.3, z + 13.5], [xb, yb + 0.3, z]], undefined, 0xf0f3f4);
    }
  }
  for (let z = a; z <= b + 0.1; z += 13.5) {
    paint.solid(bar([-46, 0, z], [-46, 10.6, z], 0.2, 4), WHITE);
    paint.solid(bar([-46, 6, z], [-33, 10.4, z], 0.13, 4), WHITE);
    lamps.bend = FIRST_TURN;
    lamps.solid(box(1, 0.08, 0.5, -38, 11, z), 0xf0f6ff, 0.6);
    lamps.bend = null;
  }
  paint.bend = null;
  // The ride: a green rail on white posts, between both stands.
  const way: V3[] = [];
  for (let k = 0; k <= 10; k++) way.push([-54 + k * 0.4, 8 + 8 * (1 - Math.cos((k / 10) * Math.PI * 2)), -62 + 8 * Math.sin((k / 10) * Math.PI * 2)]);
  const rail: V3[] = [[-60, 3, -50], [-58, 20, -52], [-56, 24, -56], [-55, 14, -60], ...way.slice(1), [-46, 6, -70], [-42, 10, -77]];
  for (const s of [0, 0.7]) paint.solid(hose(rail.map(([px, py, pz]) => [px + s, py + s * 0.5, pz] as const), 0.2, 54, 3), 0x3aa06a);
  for (const [px, py, pz] of [rail[1]!, rail[2]!, [-54, 23.6, -62] as V3]) for (const s of [-2, 2]) paint.solid(bar([px + s, 0, pz + s], [px, py, pz], 0.18, 3), WHITE);
}

/** One of the turns: kerbs in blue and white, gravel on its outside, tyres and a fence behind it, grass inside. */
function turn(paint: Paint, lamps: Paint, way: 1 | -1): void {
  paint.bend = lamps.bend = way < 0 ? FIRST_TURN : LAST_TURN;
  paint.lamps = false;
  paint.night = 0.3;
  /** Metres beyond our box, as places along the lane in rising order. */
  const span = (near: number, far: number): readonly [number, number] => (way < 0 ? [-far, -near] : [near, far]);
  const end = way < 0 ? EXIT_TO : ENTRY_TO;
  const [begin, full] = way < 0 ? [100, 132] : [150, 180];
  const kerb = (edge: Edge, side: 1 | -1, near: number, far: number) => {
    for (let m = near, k = 0; m < far; m += 4, k++) {
      const [e0, e1] = [(p: number) => at(edge, p), (p: number) => at(edge, p) + 1.7 * side];
      paint.solid(strip(side > 0 ? e0 : e1, side > 0 ? e1 : e0, 0.06, ...span(m, m + 4), 4), k % 2 ? 0xf0f3f4 : BLUE);
    }
  };
  kerb(left, -1, begin - 14, begin + 26);
  kerb(right, 1, full - 2, full + 62);
  kerb(left, -1, full + 56, end - 8);
  const wide = (z: number) => 3 + 17 * smooth(begin, full, Math.abs(z)) * (1 - 0.45 * smooth(full + 60, end, Math.abs(z)));
  const outer = (z: number) => at(left, z) - wide(z);
  const [z0, z1] = span(way < 0 ? 96 : 150, end);
  paint.solid(strip((z) => outer(z) - 9, (z) => at(left, z) + 0.1, -0.04, z0, z1, 6), GRASS);
  paint.solid(strip((z) => outer(z) + 1.2, (z) => Math.max(outer(z) + 1.2, at(left, z) - 2.6), 0.004, z0, z1, 6), GRAVEL);
  // Tyres before the wall, with a band in blue and white.
  for (const [y, high, hex] of [[0, 0.5, TYRES], [0.5, 0.34, 0xd9dfe1], [0.84, 0.36, TYRES]] as const) upright(paint, outer, y, y + high, z0, z1, 6, hex, 1);
  upright(paint, (z) => outer(z) - 0.7, 0, 1.5, z0, z1, 6, 0xffffff, 1, ['plain', 'wallWhite', 'plain']);
  fence(paint, (z) => outer(z) - 0.8, 1.5, 4, z0, z1, 9);
  const inner = (z: number) => at(right, z) + 7;
  const [i0, i1] = span(way < 0 ? 72 : 136, end);
  paint.solid(strip((z) => at(right, z) - 0.05, (z) => inner(z) + 3, -0.03, i0, i1, 6), GRASS);
  upright(paint, inner, 0, 1, i0, i1, 7, 0xbcc3c5, way < 0 ? 1 : 1);
  upright(paint, (z) => inner(z) - 0.02, 0, 1, i0, i1, 7, 0xbcc3c5, -1);
  // Masts, boards on the outside, and a post of the marshals.
  for (const m of [begin + 4, full + 22, full + 60]) {
    const z = way * m;
    paint.solid(bar([outer(z) - 2, 0, z], [outer(z) - 2, 14, z], 0.16, 4), STEEL);
    lamps.solid(box(1.6, 0.5, 1.6, outer(z) - 1.6, 14, z), 0xf4f8ff, 0.9);
    paint.solid(box(1.8, 0.7, 1.8, outer(z) - 2, 14.1, z), DARK);
  }
  for (const m of [full + 8, full + 34]) paint.sign('banner2', facingIn(outer, way * m, 9, [1.8, 3.6]), 0.3, 0xffffff, [0, 0.5, 0, 1]);
  paint.solid(box(2.4, 2.4, 2.4, outer(way * (full - 6)) - 2.6, 2.6, way * (full - 6)), 0xe08a1e);
  paint.night = 0;
  paint.lamps = true;
  paint.bend = lamps.bend = null;
}
/** A board on the outer side of a turn, seen from the track. */
function facingIn(edge: (z: number) => number, z: number, half: number, [y0, y1]: readonly [number, number]): [V3, V3, V3, V3] {
  const [l, r] = [z + half, z - half];
  return [[edge(l) - 1, y0, l], [edge(r) - 1, y0, r], [edge(r) - 1, y1, r], [edge(l) - 1, y1, l]];
}

export function buildTrackSide(paint: Paint, lamps: Paint): void {
  // At night the light of lane and stands also reaches the wall, the canopies and the track.
  paint.night = 0.1;
  wall(paint);
  paint.night = 0.15;
  stalls(paint, lamps);
  paint.night = 0.14;
  track(paint);
  paint.lamps = false;
  opposite(paint);
  paint.night = 0.2;
  stand(paint, lamps);
  paint.night = 0.16;
  beyond(paint, lamps);
  paint.night = 0;
  paint.lamps = true;
  turn(paint, lamps, -1);
  turn(paint, lamps, 1);
}
