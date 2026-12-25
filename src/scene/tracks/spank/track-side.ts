import { DOWNHILL, UPHILL } from '../../../track/spank.ts';
import { box, prism } from '../../geo.ts';
import { EDGE } from '../../pit/layout.ts';
import { bar, person } from '../../pit/paint.ts';
import type { Clothes, Paint, V3 } from '../../pit/paint.ts';
import { at, fence, smooth, strip, upright } from '../../pit/strips.ts';
import type { Edge } from '../../pit/strips.ts';
import { ENTRY_TO, EXIT_TO, JOINED, LANE_FROM, LANE_TO, STAND, TRACK, WALL_END } from './layout.ts';

/*
 * Beside the lane of Spank-Old-Champs: a white concrete wall with a wire fence on it, the track, a broad green strip, a
 * guard rail, stands with blue seats. In the north lane and track become one road, which goes through the dip to the left
 * and climbs to the right between wide painted edges in red and yellow.
 */

const ASPHALT = 0x59554f;
const LINE = 0xdedcd4;
const GRASS = 0x4f6b28;
const MOWN = 0x5d7a30;
const RUNOFF = 0x6d6963;
const CONCRETE = 0xc6c3ba;
const STEEL = 0x7d8285;
const RAIL = 0xa3a8aa;
const RED = 0xb02a20;
const YELLOW = 0xe0b526;
const GREEN = 0x2e7a44;
const SEATS = 0x2f57a0;

/** Lays what `draw` adds along the lane, around its bends, once towards the south and once towards the north. */
function along(paint: Paint, from: number, to: number, draw: (from: number, to: number) => void): void {
  for (const [bend, a, b] of [[UPHILL, from, Math.min(to, 0)], [DOWNHILL, Math.max(from, 0), to]] as const) {
    if (b - a < 0.01) continue;
    paint.bend = bend;
    draw(a, b);
  }
  paint.bend = null;
}

/** The wall between lane and track, its fence with stout posts, and the drain at its foot. */
function wall(paint: Paint): void {
  const x = EDGE.wall;
  const height = 1.12;
  along(paint, WALL_END, ENTRY_TO, (from, to) => {
    // Broader at its foot.
    upright(paint, x, 0, height, from, to, 7.5, CONCRETE, 1);
    upright(paint, x - 0.45, 0, height, from, to, 7.5, CONCRETE, -1);
    paint.solid(strip(x - 0.45, x, height, from, to, 7.5), 0xd2cfc6);
    paint.solid(strip(x - 0.95, x - 0.5, 0.012, from, to, 7.5), 0x3a322c);
    // A streak of old paint along its top.
    upright(paint, x + 0.01, height - 0.16, height - 0.06, from, Math.min(to, 112), 7.5, 0x8c8a84, 1);
  });
  paint.solid(box(0.5, height, 0.4, x - 0.22, height / 2, WALL_END), CONCRETE);
  paint.spots.push([x + 0.1, 30, 0.45, 82]);
  along(paint, WALL_END, 200, (from, to) => {
    const n = Math.round((to - from) / 2.5);
    for (let k = 0; k <= n; k++) {
      const z = from + ((to - from) * k) / n;
      const near = Math.abs(z) < 40;
      if (!near && k % 2) continue;
      paint.solid(bar([x - 0.22, height, z], [x - 0.22, 2.75, z], k % 4 ? 0.035 : 0.09, near ? 5 : 3), STEEL);
    }
    for (const y of [2.72, 1.95]) paint.solid(strip(x - 0.24, x - 0.2, y, from, to, 10), STEEL), upright(paint, x - 0.2, y - 0.04, y, from, to, 10, STEEL, 1);
    // The wire: a few threads are enough for the eye.
    for (let y = 1.4; y < 2.7; y += 0.26) upright(paint, x - 0.22, y, y + 0.012, from, Math.min(to, 60), 10, 0x9aa0a2, 1);
  });
}

const PEOPLE: Clothes = [0x2c4a78, 0x23262a, 0x7a5f4a];
/** Stands of the teams at the wall: a desk under a white sunshade. */
function desks(paint: Paint): void {
  for (const [k, z] of [9, 21, 30, 38, 53, 68].entries()) {
    const x = EDGE.wall + 0.75;
    paint.solid(box(0.7, 0.9, 1.9, x, 0.5, z), k % 2 ? 0x2d3238 : 0xc9cbc8);
    paint.sign('screens', [[x + 0.36, 1, z + 0.85], [x + 0.36, 1, z - 0.85], [x + 0.36, 1.5, z - 0.85], [x + 0.36, 1.5, z + 0.85]], 0.8, 0xffffff, [0, 0.66, 0, 1]);
    paint.solid(box(0.05, 0.56, 1.8, x + 0.3, 1.25, z), 0x16191d);
    paint.solid(bar([x, 0, z], [x, 2.6, z], 0.03, 4), STEEL);
    paint.night = 0.35;
    paint.solid(prism([[x - 0.7, 2.35], [x + 0.9, 2.35], [x + 0.1, 2.85]], 'z', z - 1.3, z + 1.3), 0xe7e5df);
    paint.night = 0;
    if (z > 15) person(paint, x + 0.85, z + (k % 2 ? 0.5 : -0.6), -Math.PI / 2 + 0.3, PEOPLE, k % 2 ? 'arms' : 'stand');
  }
}

/** Right edge of the road where the lane comes onto the track, and its left one. */
const right: Edge = (z) => (z > WALL_END ? TRACK.near : EDGE.wall - 0.6 + 13.6 * (1 - smooth(-WALL_END + 6, -JOINED + 14, -z)));
const NARROW = (z: number) => 1.5 * smooth(70, 110, -z);
const left: Edge = (z) => TRACK.far + NARROW(z);

function track(paint: Paint): void {
  along(paint, LANE_FROM - 30, ENTRY_TO, (from, to) => {
    paint.solid(strip(left, TRACK.near, 0, from, to, 6), ASPHALT);
    paint.solid(strip(TRACK.near, EDGE.wall - 0.4, 0.004, Math.max(from, WALL_END), to, 7.5), 0x55504a);
  });
  paint.bend = UPHILL;
  paint.solid(strip(left, right, 0.005, -EXIT_TO, WALL_END, 5), ASPHALT);
  paint.bend = null;
  along(paint, -EXIT_TO, 210, (from, to) => {
    paint.solid(strip((z) => at(left, z) + 0.1, (z) => at(left, z) + 0.28, 0.03, from, to, 5), LINE);
    paint.solid(strip((z) => at(right, z) - 0.28, (z) => at(right, z) - 0.1, 0.03, from, to, 5), LINE);
  });
  // Places on the grid: a bracket each, in two rows.
  for (let k = 0; k < 14; k++) {
    const [z, x] = [-30 + k * 8, k % 2 ? -15.8 : -21];
    paint.solid(box(2.2, 0.02, 0.13, x, 0.02, z), LINE);
    for (const s of [-1, 1]) paint.solid(box(0.13, 0.02, 0.8, x + 1.05 * s, 0.02, z + 0.4), LINE);
  }
  paint.solid(strip(TRACK.far, TRACK.near, 0.03, 1.2, 1.9, 1), LINE);
  // Dark lines of rubber down the hill.
  along(paint, -EXIT_TO + 60, 150, (from, to) => {
    for (const x of [-20.3, -18.5]) paint.solid(strip((z) => x + 1.2 * Math.sin(z / 37), (z) => x + 0.55 + 1.2 * Math.sin(z / 37), 0.05, from, to, 5), 0x47443f);
  });
}

/** The green strip between track and guard rail, mown in broad bands; and what lies behind the rail. */
function meadow(paint: Paint): void {
  along(paint, -72, ENTRY_TO, (from, to) => {
    for (let z = from, k = 0; z < to - 0.1; z += 9, k++) paint.solid(strip(TRACK.rail - 0.4, (p) => at(left, p) + 0.05, -0.02, z, Math.min(to, z + 9), 9), k % 2 ? GRASS : MOWN);
    paint.solid(strip(-37.5, TRACK.rail - 0.4, -0.04, from, to, 9), 0x827b70);
    // The rail: three beams on posts, of which one sees bright and dark lines.
    for (const [y, hex] of [[0.3, RAIL], [0.62, 0x8d9295], [0.94, RAIL]] as const) upright(paint, TRACK.rail, y, y + 0.24, from, Math.min(to, 230), 9, hex, 1);
    upright(paint, TRACK.rail - 0.03, 0.1, 1.1, from, Math.min(to, 230), 9, 0x3c4042, 1);
    fence(paint, TRACK.rail - 1.6, 0, 3, from, Math.min(to, 190), 7);
  });
  along(paint, -72, 230, (from, to) => {
    paint.lamps = false;
    for (let z = from + 6; z < to; z += 24) paint.sign(((z / 24) | 0) % 2 ? 'wallWhite' : 'bridge', [[TRACK.rail - 1.4, 1.2, z + 9], [TRACK.rail - 1.4, 1.2, z], [TRACK.rail - 1.4, 2.1, z], [TRACK.rail - 1.4, 2.1, z + 9]], 0.25);
  });
}

/** Rows of seats on a slope: a step each, with people on most of them. */
function rows(paint: Paint, front: number, y: number, count: number, from: number, to: number, share: number): void {
  const [deep, high] = [1.55, 0.62];
  paint.sign('plain', [[front, y, to], [front, y, from], [front - deep * count, y + high * count, from], [front - deep * count, y + high * count, to]], 0.12, 0x75757a);
  for (let row = 0; row < count; row++) {
    for (let z = from, k = 0; z < to - 0.1; z += 20, k++) {
      const end = Math.min(to, z + 20);
      const [x, up] = [front - 0.05 - deep * row, y + high * row];
      const empty = ((row * 5 + k * 3) % 10) / 10 >= share;
      const turn = ((row + k) & 1) as 0 | 1;
      const part = [turn, turn ? 1 - (end - z) / 20 : (end - z) / 20, 0, 1] as const;
      paint.sign(empty ? 'farEmpty' : `farBlue${(row % 3) as 0 | 1 | 2}`, [[x, up, end], [x, up, z], [x, up + 0.9, z], [x, up + 0.9, end]], 0.3, empty ? SEATS : 0xffffff, part);
    }
  }
}

/** The covered stand: pale girders carry a roof that rises towards the track. */
function stand(paint: Paint, lamps: Paint): void {
  const { from, to, front, back } = STAND;
  const middle = (from + to) / 2;
  paint.solid(box(0.4, 2.6, to - from, front - 0.1, 1.3, middle), 0x9a968c, 0.1);
  rows(paint, front - 0.3, 2.6, 10, from, to, 0.55);
  const [y0, y1] = [13.4, 9.6];
  const f = front + 3.5;
  for (let z = from; z < to; z += 15.5) {
    const end = Math.min(to, z + 15.5);
    paint.sign('roofSheet', [[f, y0, end], [f, y0, z], [back, y1, z], [back, y1, end]], 0.3);
    paint.sign('roofSheet', [[f, y0 + 0.35, z], [f, y0 + 0.35, end], [back, y1 + 0.35, end], [back, y1 + 0.35, z]], 0.05);
  }
  paint.solid(box(0.25, 0.75, to - from, f, y0 + 0.1, middle), 0xe4e6e4, 0.3);
  for (let z = from; z <= to + 0.1; z += 7.75) {
    paint.solid(bar([back + 1.2, 0, z], [back + 1.2, y1, z], 0.24, 4), 0xd9dbd8, 0.15);
    paint.solid(bar([back + 1.2, y1 - 1.6, z], [f + 0.6, y0 - 0.25, z], 0.16, 4), 0xd9dbd8, 0.2);
    paint.solid(bar([back + 1.2, 5, z], [front - 7, y0 - 2, z], 0.12, 4), 0xd9dbd8, 0.2);
  }
  for (const z of [from, to]) paint.solid(prism([[front, 0], [front, 2.6], [back + 0.5, 8.8], [back + 0.5, 0]], 'z', z - 0.15, z + 0.15), 0x8f8b82, 0.1);
  paint.solid(box(0.3, 9, to - from, back, 4.6, middle), 0x66686a, 0.12);
  for (let z = from + 4; z < to; z += 7.75) lamps.solid(box(1, 0.08, 0.5, front - 5, 11.4, z), 0xffe9c0, 0.75);
}

/** Open rows of blue seats further down, and sheds and light masts between them. */
function beside(paint: Paint, lamps: Paint): void {
  for (const [from, to] of [[-52, -34], [-31, -13], [-10, 8]] as const) {
    rows(paint, -38, 0.8, 6, from, to, 0.5);
    paint.solid(box(0.3, 1, to - from, -37.9, 0.4, (from + to) / 2), 0x8d8b84);
    for (const z of [from, to]) paint.solid(prism([[-38, 0], [-38, 1], [-47.4, 4.9], [-47.4, 0]], 'z', z - 0.1, z + 0.1), 0x77767a);
  }
  paint.solid(prism([[-47, 0], [-38.5, 0], [-38.5, 3], [-42.7, 4.9], [-47, 3]], 'z', 11.5, 22), 0x80868a);
  for (const z of [-62, 10, 24, 96, 140]) {
    paint.solid(bar([-36.4, 0, z], [-36.4, 12.5, z], 0.13, 4), 0x9ea2a2);
    paint.solid(box(0.4, 0.5, 2.6, -36.2, 12.4, z), 0x3c4042);
    lamps.solid(box(0.05, 0.34, 2.3, -35.97, 12.4, z), 0xfff3da, 0.85);
  }
}

/** The way up the hill: kerbs, painted run-off outside the right bend, green inside it, barriers, boards and the stand at its top. */
function uphill(paint: Paint, lamps: Paint): void {
  paint.bend = lamps.bend = UPHILL;
  paint.lamps = false;
  // Masts light it at night.
  paint.night = 0.42;
  for (const [z, side] of [[-84, 1], [-118, -1], [-152, -1], [-186, -1], [-222, -1]] as const) {
    const x = side > 0 ? 6.5 : at(left, z) - 13 * smooth(92, 130, -z) * (1 - 0.6 * smooth(200, 260, -z)) - 7;
    paint.solid(bar([x, 0, z], [x, 13, z], 0.15, 4), 0x9ea2a2);
    paint.solid(box(0.4, 0.6, 3, x, 13, z), 0x3c4042);
    lamps.solid(box(0.4, 0.5, 2.8, x - 0.25 * side, 13.05, z + 0.25), 0xfff3da, 0.9);
  }
  const kerb = (edge: Edge, side: 1 | -1, wide: number, from: number, to: number) => {
    for (let z = from, k = 0; z > to; z -= 4, k++) {
      const [near, far] = [(p: number) => at(edge, p), (p: number) => at(edge, p) + side * wide];
      paint.solid(strip(side > 0 ? near : far, side > 0 ? far : near, 0.07, z - 4, z, 4), k % 2 ? YELLOW : RED);
    }
  };
  kerb(left, -1, 1.7, -60, -104);
  kerb(right, 1, 1.9, -82, -122);
  kerb(right, 1, 1.9, -138, -196);
  kerb(left, -1, 1.7, -190, -250);
  // Broad bands of paint that follow the bend up the hill on its outside.
  const run = (z: number) => 13 * smooth(92, 130, -z) * (1 - 0.6 * smooth(200, 260, -z));
  const bands = [RED, YELLOW, RED, RUNOFF, YELLOW, RED, RUNOFF];
  bands.forEach((hex, k) => {
    const n = bands.length;
    paint.solid(strip((z) => at(left, z) - (run(z) * (k + 1)) / n, (z) => at(left, z) - (run(z) * k) / n, 0.02 + (k ? 0 : 0.004), -262, -92, 5), hex);
  });
  const rightRun = (z: number) => 1.9 + 5 * smooth(100, 128, -z) * (1 - smooth(196, 230, -z));
  paint.solid(strip((z) => at(right, z) + 1.85, (z) => at(right, z) + rightRun(z), 0.015, -230, -100, 5), GREEN);
  // Grass on both sides, a white wall with boards on the outside, a rail on the inside.
  const outer = (z: number) => at(left, z) - Math.max(run(z), 9 * (1 - smooth(72, 120, -z)) + 3) - 0.5;
  const inner = (z: number) => at(right, z) + Math.max(rightRun(z), 3) + 1.5;
  paint.solid(strip((z) => outer(z) - 4, (z) => at(left, z) - run(z) + 0.05, -0.03, -EXIT_TO, -72, 5), GRASS);
  paint.solid(strip((z) => at(right, z) - 0.05, (z) => inner(z) + 5, -0.03, -EXIT_TO, WALL_END - 6, 5), GRASS);
  upright(paint, outer, 0, 1.15, -262, -72, 6, 0xffffff, 1, ['plain', 'wallWhite', 'plain', 'plain']);
  upright(paint, outer, 0, 1, -EXIT_TO, -262, 10, RAIL, 1);
  upright(paint, inner, 0, 1.05, -EXIT_TO, -92, 7, 0xb9bcbc, -1);
  upright(paint, inner, 0, 1.05, -250, WALL_END - 6, 7, 0xb9bcbc, 1);
  fence(paint, (z) => outer(z) - 0.3, 1, 3.6, -250, -72, 9);
  fence(paint, inner, 1, 3.2, -226, -92, 9);
  // Orange and yellow barriers where the lane ends.
  for (let k = 0; k < 7; k++) paint.solid(box(0.6, 0.9, 1.9, 4.6 + 0.5 * k, 0.45, WALL_END - 10 - 2.2 * k), k % 2 ? 0xe2831f : YELLOW);
  // Marshals' posts, and two bridges of boards.
  for (const z of [-112, -176]) {
    paint.solid(box(2.6, 2.4, 2.6, outer(z) - 2.4, 2.6, z), GREEN, 0.06);
    paint.solid(box(3, 0.2, 3, outer(z) - 2.4, 3.9, z), CONCRETE);
  }
  // On the hill's edge: a stand with a dark roof, over the outside of the last bend.
  const [a, b] = [-250, -196];
  const base = (z: number) => outer(z) - 5;
  const n = 4;
  for (let k = 0; k < n; k++) {
    const [z0, z1] = [a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n];
    const slope = (dx0: number, y0: number, dx1: number, y1: number, hex: number, glow: number, sign: 'plain' | 'farBlue0' | 'farBlue1' | 'farEmpty' = 'plain') =>
      paint.sign(sign, [[base(z1) - dx0, y0, z1], [base(z0) - dx0, y0, z0], [base(z0) - dx1, y1, z0], [base(z1) - dx1, y1, z1]] as [V3, V3, V3, V3], glow, hex);
    slope(0, 0, 0, 3, CONCRETE, 0.05);
    slope(0, 3, 12, 9, 0x54555a, 0.05);
    for (let row = 0; row < 6; row++) slope(0.1 + 2 * row, 3 + row, 0.1 + 2 * row, 4.1 + row, (row + k) % 3 ? 0xffffff : SEATS, 0.2, (row + k) % 3 ? (row % 2 ? 'farBlue0' : 'farBlue1') : 'farEmpty');
    slope(-3, 13.6, 13, 12, 0x2f3338, 0.05);
    slope(-3, 13.6, -3, 14.6, 0xd4d6d4, 0.2);
    slope(12.6, 8, 12.8, 12, 0x3a3e42, 0.05);
    for (const z of [z0 + 1, (z0 + z1) / 2]) paint.solid(bar([base(z) - 12, 0, z], [base(z) - 12, 12.4, z], 0.25, 4), 0x50555a);
    for (const z of [z0 + 5]) lamps.solid(box(1.4, 0.1, 0.8, base(z) - 5, 12.3, z), 0xffe9c0, 0.7);
  }
  paint.bend = lamps.bend = null;
  paint.lamps = true;
  paint.night = 0;
}

/** Between lane and hill in the south, where the building ends: a wall and a bank. */
function above(paint: Paint): void {
  along(paint, LANE_TO, ENTRY_TO, (from, to) => {
    upright(paint, 2.6, 0, 1.1, from, to, 8, CONCRETE, -1);
    paint.solid(strip(2.6, 3.1, 1.1, from, to, 8), 0xd2cfc6);
    paint.solid(strip(3.1, 12, 0.9, from, to, 8), GRASS);
    fence(paint, 3, 1.1, 3, from, 200, 9);
  });
}

export function buildTrackSide(paint: Paint, lamps: Paint): void {
  // At night the light of lane and stands also reaches the wall and the track.
  paint.night = 0.12;
  wall(paint);
  paint.night = 0;
  desks(paint);
  paint.night = 0.16;
  track(paint);
  meadow(paint);
  paint.night = 0;
  paint.lamps = false;
  paint.night = 0.2;
  stand(paint, lamps);
  paint.night = 0.16;
  beside(paint, lamps);
  paint.night = 0;
  paint.lamps = true;
  uphill(paint, lamps);
  above(paint);
}

