import { CylinderGeometry } from 'three';
import { box, prism } from '../../geo.ts';
import { furnish, towardsLane } from '../../pit/furniture.ts';
import { PLACE, teamAt } from '../../pit/layout.ts';
import { bar, hose, person } from '../../pit/paint.ts';
import type { Paint, V3 } from '../../pit/paint.ts';
import type { Sign } from '../../pit/signs.ts';
import { BOARD_ARM } from '../../pit/workplace.ts';
import { BLOCKS, GARAGES_FROM, GARAGES_TO, PAVILIONS, ROOF, SLAB, UPPER } from './layout.ts';

/*
 * The pit building of Loosail: white doors with a strip of panes and a black number between piers of sandstone, a screen
 * over each; on them a white slab that reaches out, two open floors with round columns before dark glass, and white
 * roofs that reach out furthest, in blocks one behind the other. At both ends a pavilion on slanting columns.
 */

const FRONT = 4.6;
const BAY = 5;
const DOOR = 2.6;
const BACK = 14;

const WHITE = 0xe8e6df;
const STONE = 0xcdb68e;
const STEEL = 0xa3a9ac;
const DARK = 0x1d2023;
const FLOOR = 0x9a968c;
/** Columns and walls that are washed in light at night; by day they are as good as white. */
const WASH = ['washBlue', 'washViolet', 'washWarm'] as const;

const near = (z: number) => z > -20 && z < 45;

function pier(paint: Paint, z: number): void {
  const half = 0.5;
  paint.sign('stone', towardsLane(z - half, z + half, [FRONT, 0], [FRONT, SLAB.y]), undefined, 0xffffff, [0, 0.5, 0, 1]);
  for (const s of [-1, 1] as const) {
    const at = z + s * half;
    const [a, b] = s > 0 ? [5.3, FRONT] : [FRONT, 5.3];
    paint.sign('stone', [[b, 0, at], [a, 0, at], [a, SLAB.y, at], [b, SLAB.y, at]], undefined, 0xe8e2d8, [0.5, 0.85, 0, 1]);
  }
  if (z < 60) paint.spots.push([FRONT + 0.1, z, 0.6, 0.7]);
}

/** The number of a box in black figures at the upper right of its door. */
function figures(paint: Paint, no: number, z: number): void {
  // Who looks at the door has the lane's end, -z, on the left.
  [...String(no)].forEach((c, i) => {
    const at = z + 0.95 + 0.42 * i;
    const d = Number(c);
    paint.sign('numbers', towardsLane(at - 0.21, at + 0.21, [4.735, 1.86], [4.735, 2.46]), undefined, 0xffffff, [d / 10, (d + 1) / 10, 0, 1]);
  });
}

function garage(paint: Paint, lamps: Paint, z: number): void {
  const place = Math.round(z / PLACE);
  const team = teamAt(z);
  const k = Math.round(z / BAY);
  const kind = ((k % 3) + 3) % 3;
  const [from, to] = [z - 2, z + 2];
  // The screen in its black frame.
  paint.solid(box(0.24, 0.9, 4, FRONT + 0.14, DOOR + 0.52, z), DARK);
  paint.sign(`doorScreen${((k % 4) + 4) % 4}` as Sign, towardsLane(from + 0.12, to - 0.12, [FRONT, DOOR + 0.16], [FRONT, DOOR + 0.9]), 1.15);
  if (kind === 1 || (team === 0 && kind === 2)) {
    paint.sign('rollDoor', towardsLane(from, to, [4.75, 0], [4.75, DOOR]));
    figures(paint, 27 + place, z);
    return;
  }
  const back = (['bench', `room${team}`, 'racks'] as const)[kind]! as Sign;
  if (!near(z)) {
    paint.sign(back, towardsLane(from, to, [5.2, 0], [5.2, DOOR]), 0.5);
    return;
  }
  // An open one: the room, with strips of light under its ceiling.
  paint.sign(back, towardsLane(from, to, [8, 0], [8, 2.9]), [0.4, 0.62]);
  for (const [at, facing] of [[from, 1], [to, -1]] as const) paint.solid(box(2.8, 3, 0.06, 6.62, 1.5, at - facing * 0.03), 0xc4bfb4, 0.45);
  paint.sign('bench', [[5.32, 0.02, from + 0.01], [8, 0.02, from + 0.01], [8, 2.9, from + 0.01], [5.32, 2.9, from + 0.01]], [0.36, 0.55]);
  paint.solid(box(3.5, 0.02, to - from, 6.35, 0.01, z), FLOOR, 0.42);
  paint.sheen(6.2, 0.025, z, 1.4, 1.7, 0xdedacf, FLOOR, 0.42);
  if (team === 0) furnish(paint, kind, z);
  paint.solid(box(3.5, 0.06, to - from, 6.35, 2.95, z), 0x2a2c2e, 0.8);
  for (const x of [5.7, 6.9]) lamps.solid(box(0.12, 0.05, 3.2, x, 2.88, z), 0xf4f6ff, 0.85);
}

/** The slab over the garages, all along: lamps let into it from below, and boards along its edge. */
function ledge(paint: Paint, lamps: Paint): void {
  const [z0, z1] = [GARAGES_FROM, GARAGES_TO];
  const { x, y } = SLAB;
  paint.solid(prism([[x, y], [x, y + 0.5], [BACK, y + 0.5], [BACK, y]], 'z', z0, z1), WHITE);
  for (let z = z0 + 1.25; z < Math.min(z1, 90); z += 2.5) lamps.solid(box(0.34, 0.03, 0.34, x + 0.65, y - 0.005, z), 0xffffff, 1);
  for (let z = z0; z < z1 - 0.1; z += 20) {
    const end = Math.min(z1, z + 20);
    paint.sign('ledgeBoards', towardsLane(z, end, [x + 0.05, y + 0.5], [x + 0.05, y + 1.5]), 0.45, 0xffffff, [0, (end - z) / 20, 0, 1]);
  }
}

/** What stands on the ledge from `z0` to `z1`: two floors with columns and glass, and a roof. */
function block(paint: Paint, lamps: Paint, z0: number, z1: number): void {
  const middle = (z0 + z1) / 2;
  const long = z1 - z0;
  const low = SLAB.y + 0.5;
  const high = UPPER.y + 0.45;
  // The glass, set back. No lamp of the lane shines into the rooms.
  paint.lamps = false;
  for (let z = z0, k = 0; z < z1 - 0.1; z += 10, k++) {
    const end = Math.min(z1, z + 10);
    const part = [0.5 * (k % 2), 0.5 * (k % 2) + (0.5 * (end - z)) / 10, 0, 1] as const;
    paint.sign('warmRooms', towardsLane(z, end, [6.4, low], [6.4, UPPER.y]), 0.62, 0xffffff, part);
    paint.sign('blueRooms', towardsLane(z, end, [6.8, high], [6.8, ROOF.y - 0.1]), 0.8, 0xffffff, part);
    // A railing of glass on the upper one.
    paint.sign('railing', towardsLane(z, end, [UPPER.x + 0.1, high], [UPPER.x + 0.1, high + 1]), 0.1, 0xffffff, [0, (end - z) / 10, 0, 1]);
  }
  paint.lamps = true;
  const seg = z0 < 0 ? 12 : 8;
  for (let z = z0 + 3.75, k = 0; z < z1; z += 7.5, k++) {
    paint.solid(new CylinderGeometry(0.3, 0.3, UPPER.y - low, seg, 1, true).translate(4, (UPPER.y + low) / 2, z), 0xffffff, 0.4, WASH[2]);
    paint.solid(new CylinderGeometry(0.3, 0.3, ROOF.y - high, seg, 1, true).translate(3.4, (ROOF.y + high) / 2, z), 0xffffff, 0.6, WASH[k % 2 ? 1 : 0]);
  }
  // The slab between them, and the roof, which thins out towards its edge.
  paint.night = 0.1;
  paint.solid(prism([[UPPER.x, UPPER.y], [UPPER.x, high], [BACK, high], [BACK, UPPER.y]], 'z', z0, z1), WHITE);
  // Lit from below: blue and violet under the roof, warm under the slab.
  paint.solid(prism([[ROOF.x, ROOF.y + 0.2], [ROOF.x, ROOF.y + 0.38], [5.5, ROOF.y + 0.75], [BACK, ROOF.y + 0.75], [BACK, ROOF.y], [1.6, ROOF.y]], 'z', z0 - 1.5, z1 + 1.5), WHITE);
  paint.night = 0;
  paint.solid(box(4.8, 0.02, long - 1, 4.2, ROOF.y - 0.03, middle), 0xffffff, 0.34, WASH[1]);
  // Also under its edge, the only part of it that is seen from the box.
  paint.sign(WASH[1], [[ROOF.x + 0.1, ROOF.y + 0.18, z0 - 1.4], [1.7, ROOF.y - 0.02, z0 - 1.4], [1.7, ROOF.y - 0.02, z1 + 1.4], [ROOF.x + 0.1, ROOF.y + 0.18, z1 + 1.4]], 0.34);
  paint.solid(box(3, 0.02, long - 1, 4.8, UPPER.y - 0.03, middle), 0xffffff, 0.3, WASH[2]);
  for (let z = z0 + 2.5; z < z1; z += 5) lamps.solid(box(0.8, 0.04, 0.8, 0.75, ROOF.y + 0.04, z), 0xffffff, 1);
  // Its ends: walls of sandstone behind the galleries.
  for (const [z, s] of [[z0, -1], [z1, 1]] as const) {
    paint.solid(box(BACK - 6.6, ROOF.y - low, 0.3, (BACK + 6.6) / 2, (ROOF.y + low) / 2, z - 0.15 * s), STONE);
    paint.solid(bar([UPPER.x + 0.1, high + 1, z], [6.6, high + 1, z], 0.04, 3), STEEL);
  }
  for (const [z, s] of [[z0 + 1.2, 0], [z1 - 1.2, 1]] as const) if (z > -30) roofScreen(paint, z, s);
  if (z0 < 0) for (const [z, pose] of [[9, 'arms'], [9.7, 'stand'], [14, 'arms']] as const) person(paint, SLAB.x + 0.7, z, -Math.PI / 2 + 0.4, [0xe6e2d6, 0x2b3036, 0x8a6446], pose, low);
}

/** A tall screen that stands on the edge of a roof, seen both ways along the lane. */
function roofScreen(paint: Paint, z: number, k: number): void {
  const [x0, x1, y0, y1] = [-1.2, 1.2, ROOF.y + 0.3, ROOF.y + 3.3];
  paint.solid(box(x1 - x0 + 0.3, y1 - y0 + 0.3, 0.4, (x0 + x1) / 2, (y0 + y1) / 2, z), DARK);
  for (const s of [-1, 1]) {
    const at = z + 0.21 * s;
    // Seen along the lane, +x is on the right; seen against it, on the left.
    const [l, r] = s > 0 ? [x0, x1] : [x1, x0];
    paint.sign(`roofScreen${k}` as Sign, [[l, y0, at], [r, y0, at], [r, y1, at], [l, y1, at]], 1.05);
  }
  paint.solid(box(0.2, 1, 0.2, 0.6, ROOF.y + 0.5, z), DARK);
}

/** Open floors on slanting columns, washed in coloured light, over a base of sandstone. */
function pavilion(paint: Paint, lamps: Paint, z0: number, z1: number): void {
  const out = z0 < 0 ? z0 : z1;
  const low = SLAB.y + 0.5;
  const middle = (z0 + z1) / 2;
  for (let z = z0; z < z1 - 0.1; z += 5) paint.sign('stone', towardsLane(z, Math.min(z1, z + 5), [FRONT + 0.6, 0], [FRONT + 0.6, SLAB.y]), 0.12);
  const s = Math.sign(out);
  const [l, r] = s > 0 ? [FRONT + 0.6, BACK] : [BACK, FRONT + 0.6];
  paint.sign('stone', [[l, 0, out], [r, 0, out], [r, SLAB.y, out], [l, SLAB.y, out]], 0.12);
  paint.sign('houseName', towardsLane(middle - 5, middle + 5, [FRONT + 0.55, 1.2], [FRONT + 0.55, 2.7]), 0.22);
  paint.night = 0.12;
  for (const [y, h, x, over] of [[SLAB.y, 0.5, SLAB.x + 0.6, 0.6], [UPPER.y, 0.45, UPPER.x + 0.6, 1.4], [ROOF.y, 0.6, ROOF.x + 0.8, 3]] as const) {
    const [a, b] = s > 0 ? [z0, z1 + over] : [z0 - over, z1];
    paint.solid(prism([[x, y], [x, y + h], [BACK, y + h], [BACK, y]], 'z', a, b), WHITE);
  }
  paint.night = 0;
  const legs = (y0: number, y1: number, wash: Sign, x: number) => {
    for (let z = z0 + 2.5, k = 0; z < z1; z += 5, k++) for (const d of [-1, 1]) paint.solid(bar([x, y0, z], [x + 0.3, y1, z + 1.9 * d], 0.26, 6), 0xffffff, 0.62, wash);
    for (const x2 of [8, 11.5]) for (const d of [-1, 1]) paint.solid(bar([x2, y0, out - s], [x2 + 1.5 * d, y1, out - s], 0.26, 6), 0xffffff, 0.62, wash);
  };
  legs(low, UPPER.y, WASH[2], 4.9);
  legs(UPPER.y + 0.45, ROOF.y, WASH[1], 4.3);
  paint.lamps = false;
  paint.sign('blueRooms', towardsLane(z0, z1, [9, UPPER.y + 0.45], [9, ROOF.y]), 0.7);
  paint.sign('warmRooms', towardsLane(z0, z1, [9, low], [9, UPPER.y]), 0.62);
  paint.lamps = true;
  for (let z = z0 + 2.5; z < z1; z += 5) lamps.solid(box(0.8, 0.04, 0.8, ROOF.x + 2, ROOF.y - 0.03, z), 0xffffff, 1);
}

/** The arm that holds a team's board, black like the booms; and at the neighbours' the bright yellow hoses that hang down from theirs. */
function arms(paint: Paint): void {
  for (let z = BOARD_ARM.z - 2 * PLACE; z < 60; z += PLACE) {
    const { x, y } = BOARD_ARM;
    const seg = z > -12 && z < 26 ? 6 : 3;
    paint.solid(bar([FRONT + 0.1, y, z], [x, y, z], 0.045, seg), 0x17181a);
    paint.solid(bar([SLAB.x, SLAB.y + 0.1, z], [0.6, y, z], 0.014, 3), STEEL);
    const place = Math.round(z - BOARD_ARM.z);
    if (place === 0) continue;
    for (const [dz, x0] of [[-1.6, 0.4], [2.2, 0.7]] as const) {
      const at = place + dz;
      const way: V3[] = [[x0 + 1.7, 3.12, at], [x0 + 1.3, 2.72, at + 0.06], [x0 + 1.12, 2.1, at], [x0 + 1.1, 1.5, at - 0.04], [x0 + 1.22, 1.16, at - 0.06], [x0 + 1.42, 1.24, at - 0.04]];
      paint.solid(hose(way, 0.026, place > 0 && place < 40 ? 40 : 14, place > 0 && place < 20 ? 6 : 3), 0xf2cf12, 0.75);
    }
  }
}

export function buildBuilding(paint: Paint, lamps: Paint): void {
  for (let z = GARAGES_FROM + BAY / 2; z < GARAGES_TO; z += BAY) garage(paint, lamps, z);
  for (let z = GARAGES_FROM; z <= GARAGES_TO; z += BAY) pier(paint, z);
  ledge(paint, lamps);
  for (const [z0, z1] of BLOCKS) block(paint, lamps, z0, z1);
  for (const [z0, z1] of PAVILIONS) pavilion(paint, lamps, z0, z1);
  arms(paint);
}
