import { box, cylinderY, prism } from '../../geo.ts';
import { PLACE, teamAt } from '../../pit/layout.ts';
import { bar, person } from '../../pit/paint.ts';
import type { Clothes, Paint, V3 } from '../../pit/paint.ts';
import { upright } from '../../pit/strips.ts';
import type { Sign } from '../../pit/signs.ts';
import { BOARD_ARM } from '../../pit/workplace.ts';
import { WALL } from './layout.ts';

/*
 * The edge of the boxes at Nightona: a low white wall with their numbers. On it stand pale blue posts, whose arms carry
 * tubes of white light over the boxes, and behind it every team has its canopy with screens, drawers, tyres and people.
 */

const BACK = WALL.x + WALL.wide;
const WHITE = 0xefece4;
const POST = 0x8fc0dc;
const STEEL = 0x9ba1a4;
const DARK = 0x1c2025;
const BLUE = 0x2873bd;
const TYRE = 0x1b1c1e;
/** The arms over each place: that of its number board, and another one. */
const ARMS = [BOARD_ARM.z, BOARD_ARM.z - PLACE / 2] as const;
const PLACES = Array.from({ length: 13 }, (_, k) => -60 + k * PLACE);
/** Where the tubes hang along the lane. */
export const TUBES: readonly number[] = PLACES.flatMap((z) => ARMS.map((dz) => z + dz));

const CREWS: readonly Clothes[] = [[0x1a7079, 0x263036, 0x8d9ba0], [0x1c3158, 0x1b2438, 0x2f62a8], [0xb4bc28, 0x1f2226, 0x33383d], [0xc9702c, 0x2a2f36, 0xd9d5ca]];

function wall(paint: Paint): void {
  const { x, high, from, to } = WALL;
  upright(paint, x, 0, high, from, to, 15, WHITE, 1);
  paint.solid(box(WALL.wide, high, to - from, x + WALL.wide / 2, high / 2, (from + to) / 2), WHITE);
  paint.solid(box(WALL.wide + 0.08, 0.05, to - from, x + WALL.wide / 2, high + 0.02, (from + to) / 2), BLUE);
  // A dark foot, and the number of the box on either side of its middle.
  paint.sign('plain', [[x - 0.012, 0, from], [x - 0.012, 0, to], [x - 0.012, 0.11, to], [x - 0.012, 0.11, from]], undefined, 0x3a3d40);
  for (const [k, z] of PLACES.entries()) {
    const u = (12 - k) / 16;
    for (const at of [z - 5.6, z + 2.4]) paint.sign('boxNumbers', [[x - 0.015, 0.2, at - 0.75], [x - 0.015, 0.2, at + 0.75], [x - 0.015, 0.84, at + 0.75], [x - 0.015, 0.84, at - 0.75]], undefined, 0xffffff, [u + 0.002, u + 0.0605, 0.02, 0.98]);
  }
  paint.spots.push([x, (from + to) / 2, 0.5, (to - from) / 2]);
}

/** A pale blue post on the wall with an arm over the box: it holds a tube of light, and one of them the number board. */
function mast(paint: Paint, lamps: Paint, z: number, board: boolean, near: boolean): void {
  const x = WALL.x + WALL.wide / 2;
  const { y } = BOARD_ARM;
  paint.solid(bar([x, WALL.high, z], [x, 4.35, z], 0.075, near ? 8 : 4), POST);
  const tip = board ? BOARD_ARM.x : 0.6;
  paint.solid(bar([x, y, z], [tip, y, z], 0.05, near ? 6 : 3), POST);
  if (near) paint.solid(bar([x, 4.3, z], [x - 2.4, y, z], 0.022, 4), STEEL), paint.solid(box(0.26, 0.05, 0.26, x, WALL.high + 0.06, z), 0x6f98b2);
  const [a, b] = [Math.max(tip + 0.3, -0.7), 3.3];
  if (near) paint.solid(box(b - a + 0.1, 0.05, 0.14, (a + b) / 2, y - 0.08, z), 0xdadfe0);
  lamps.solid(box(b - a, 0.05, 0.08, (a + b) / 2, y - 0.135, z), 0xffffff, 1);
  // A black screen on the post, turned to the lane, with the team's colour below.
  paint.solid(box(0.08, 0.62, 1, x - 0.12, 2.72, z), DARK);
  paint.sign('screens', [[x - 0.17, 2.47, z - 0.44], [x - 0.17, 2.47, z + 0.44], [x - 0.17, 2.97, z + 0.44], [x - 0.17, 2.97, z - 0.44]], 0.8, 0xffffff, [0, 0.5, 0, 1]);
}

/** Roofs of the canopies, one after the other. */
const ROOFS = [BLUE, 0xf1eee6, BLUE, 0xf1eee6, 0x23272c, 0xe3a42e] as const;

/** What a team has behind the wall. */
function camp(paint: Paint, lamps: Paint, z: number, k: number): void {
  const team = teamAt(z);
  const detail = z >= 0 && z < 46;
  const [x0, x1] = [BACK + 0.55, 9.4];
  const middle = (x0 + x1) / 2;
  // Two canopies with ridges across the lane, and a lamp in each.
  for (const [i, dz] of [-3.7, 3.7].entries()) {
    const c = z + dz;
    const half = 3.45;
    const roof = ROOFS[(k * 2 + i) % ROOFS.length]!;
    const outline: [number, number][] = [[c - half, 2.95], [c + half, 2.95], [c + half, 3.2], [c, 4.35], [c - half, 3.2]];
    paint.solid(prism(outline.map(([p, y]) => [p, y]), 'x', x0, x1), roof);
    // Its lit underside, and its gable towards the lane with a stripe.
    paint.sign('plain', [[x0, 2.93, c - half], [x1, 2.93, c - half], [x1, 2.93, c + half], [x0, 2.93, c + half]], 0.42, roof === 0x23272c ? 0x8a8478 : 0xf4e8d0);
    paint.sign('plain', [[x0 - 0.02, 2.95, c - half], [x0 - 0.02, 2.95, c + half], [x0 - 0.02, 3.12, c + half], [x0 - 0.02, 3.12, c - half]], undefined, roof === 0xf1eee6 ? BLUE : 0xf4f1e8);
    lamps.solid(box(2.6, 0.05, 0.12, middle, 2.88, c), 0xfff4dc, 0.95);
    for (const s of [-1, 1]) for (const x of [x0 + 0.08, x1 - 0.08]) paint.solid(bar([x, 0, c + s * (half - 0.1)], [x, 2.95, c + s * (half - 0.1)], 0.045, detail ? 5 : 3), 0xd9dcda);
    paint.sign('tentBack', [[x1 - 0.1, 0, c - half], [x1 - 0.1, 0, c + half], [x1 - 0.1, 2.93, c + half], [x1 - 0.1, 2.93, c - half]], [0.4, 0.78]);
  }
  paint.solid(box(x1 - x0 + 0.5, 0.06, PLACE - 0.3, middle, 0.03, z), 0xa89f8e);
  // The cart with the screens looks over the wall; beside it steps, and stools with people who watch.
  const cart = z - 5.1;
  paint.solid(box(0.8, 2.3, 2.6, x0 + 1.75, 1.18, cart), DARK);
  paint.sign('pitCart', [[x0 + 1.34, 0.12, cart - 1.25], [x0 + 1.34, 0.12, cart + 1.25], [x0 + 1.34, 2.3, cart + 1.25], [x0 + 1.34, 2.3, cart - 1.25]], [0.4, 0.95]);
  for (const s of [-1, 1]) {
    // Its ends, with the colours of the team.
    const [l, r, at] = [x0 + 1.75 - 0.39 * s, x0 + 1.75 + 0.39 * s, cart + 1.31 * s];
    paint.sign(`team${team}` as Sign, [[l, 0.95, at], [r, 0.95, at], [r, 1.6, at], [l, 1.6, at]], 0.5, 0xffffff, [0, 0.25, 0, 1]);
  }
  for (let s = 0; s < 3; s++) paint.solid(box(0.3, 0.27 * (s + 1), 0.9, BACK + 0.95 - 0.3 * s, 0.135 * (s + 1), z + 2.1), 0xb9bdbd);
  // The tank that feeds the tower before the wall, and a rack with tyres.
  const tank = z + (z === 0 ? 0.75 : 1);
  paint.solid(cylinderY(0.34, 0.34, 1.5, BACK + 0.36, 0.85, tank, detail ? 14 : 7), 0xd9dcda);
  paint.solid(cylinderY(0.36, 0.36, 0.12, BACK + 0.36, 1.2, tank, detail ? 14 : 7), 0xd9822b);
  paint.solid(bar([BACK + 0.36, 1.58, tank], [BACK + 0.36, 1.78, tank], 0.05, 5), STEEL);
  paint.solid(bar([BACK + 0.38, 1.78, tank], [WALL.x + 0.1, 1.78, tank], 0.045, 5), STEEL);
  for (const y of [0.42, 1.12]) {
    paint.solid(box(0.6, 0.05, 2.5, x0 + 1.8, y - 0.37, z + 4.6), STEEL);
    for (let t = 0; t < 6; t++) paint.solid(bar([x0 + 1.8, y, z + 3.5 + 0.4 * t], [x0 + 1.8, y, z + 3.82 + 0.4 * t], 0.33, detail ? 10 : 6), t % 2 ? 0x2a2c2f : TYRE);
  }
  if (z < -20 || z > 95) return;
  const watch: readonly (readonly [number, number, 'stand' | 'arms' | 'lean'])[] = [[x0 + 0.62, -5.7, 'arms'], [x0 + 0.7, -4.5, 'stand'], [x0 + 0.95, 3, 'lean'], [x0 + 0.4, 5.9, 'arms']];
  for (const [i, [x, dz, pose]] of watch.entries()) {
    if (!detail && i % 2) continue;
    person(paint, x, z + dz, -Math.PI / 2 + 0.4 * ((i % 3) - 1), CREWS[(team + (i === 2 ? 1 : 0)) % 4]!, pose, 0.06);
  }
}

/** Flags of all colours on the wall, blown along it. */
function flags(paint: Paint): void {
  for (const [k, z] of PLACES.entries()) {
    const at = z + 7.4;
    const x = BACK + 0.2;
    paint.solid(bar([x, 0, at], [x, 5.9, at], 0.03, 3), 0xe4e6e2);
    const colour = [0x2873bd, 0xe8b32a, 0xf1eee6, 0x2f9a6a, 0xe07a28][k % 5]!;
    const quad = (s: 1 | -1): [V3, V3, V3, V3] => {
      const c: [V3, V3, V3, V3] = [[x, 4.9, at], [x + 0.35, 4.75, at + 1.5], [x + 0.35, 5.65, at + 1.5], [x, 5.85, at]];
      return s > 0 ? c : [c[1], c[0], c[3], c[2]];
    };
    for (const s of [1, -1] as const) paint.sign('plain', quad(s), undefined, colour);
  }
}

export function buildPitWall(paint: Paint, lamps: Paint): void {
  paint.night = 0.12;
  wall(paint);
  for (const z of PLACES) for (const [i, dz] of ARMS.entries()) mast(paint, lamps, z + dz, i === 0, z > -10 && z < 40);
  paint.night = 0.2;
  for (const [k, z] of PLACES.entries()) camp(paint, lamps, z, k);
  flags(paint);
  paint.night = 0;
}
