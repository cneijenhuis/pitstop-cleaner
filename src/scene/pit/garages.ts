import { box, prism } from '../geo.ts';
import { LANE_FROM, LANE_TO, PLACE } from './layout.ts';
import { bar } from './paint.ts';
import type { Paint, V3 } from './paint.ts';
import type { Sign } from './signs.ts';

/*
 * The garages with the glazed gallery above them, and the grandstand with its large roof on top. Everything above
 * 8 m is lower than the real one, so that the roof is seen from the box in both formats.
 */

/** Front of the garages, and one of them along the lane. */
const FRONT = 4.5;
const BAY = 5;
/** Steps of the front from the garages to the seats: distance from the car and height. */
const FACE: readonly (readonly [number, number])[] = [[4.45, 4.6], [4.2, 5.85], [3.92, 7.2], [3.7, 8.3]];
/** The roof: its front edge over the car, and its back. */
const EDGE_OF_ROOF = [-1.5, 12.6] as const;
const BACK_OF_ROOF = [16, 13.4] as const;

const CONCRETE = 0xa89c86;
const PALE = 0xb7b2a6;
const FLOOR = 0x8a867c;
const STEEL = 0x24180f;

/** Which team has the place around `z`: ours is at 0. */
export function teamAt(z: number): number {
  const place = Math.round(z / PLACE);
  return place === 0 ? 0 : (((place % 3) + 3) % 3) + 1;
}

/** Corners of a piece that looks towards the lane, from (x0, y0) up to (x1, y1), between two places along it. */
const towardsLane = (z0: number, z1: number, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number]): [V3, V3, V3, V3] => [
  [x0, y0, z0], [x0, y0, z1], [x1, y1, z1], [x1, y1, z0],
];

/** What stands in one of our own garages: tool cabinets and a desk with screens, or a rack with tyres. */
function furnish(paint: Paint, kind: number, z: number): void {
  if (kind === 2) {
    const [w, d] = [2.2, 0.5];
    for (const s of [-1, 1]) for (const x of [7.3, 7.3 + d]) paint.solid(box(0.05, 2.3, 0.05, x, 1.15, z + s * w / 2), 0xb4b7b8, 0.5);
    for (const y of [0.25, 1, 1.75]) {
      paint.solid(box(d, 0.04, w, 7.3 + d / 2, y, z), 0xa4a8aa, 0.45);
      for (let k = 0; k < 6; k++) paint.solid(bar([7.56, y + 0.36, z - 1.04 + 0.35 * k], [7.56, y + 0.36, z - 0.74 + 0.35 * k], 0.32, 10), k % 2 ? 0x2a2c2f : 0x1b1c1e, 0.7);
    }
    return;
  }
  for (const [dz, hex] of [[-1.45, 0x0c6a72], [-0.15, 0x33383d]] as const) {
    paint.solid(box(0.6, 0.9, 1.2, 7.6, 0.53, z + dz), hex, 0.42);
    paint.solid(box(0.64, 0.05, 1.24, 7.6, 1, z + dz), 0xc8cbcb, 0.5);
    for (let k = 0; k < 4; k++) paint.solid(box(0.03, 0.025, 1.06, 7.29, 0.28 + 0.19 * k, z + dz), 0xaab0b4, 0.5);
  }
  // The desk, with screens that look towards the lane.
  paint.solid(box(0.7, 0.05, 1.5, 7.5, 0.85, z + 1.35), 0xd0cdc4, 0.5);
  for (const s of [-0.7, 0.7]) paint.solid(box(0.6, 0.82, 0.05, 7.5, 0.41, z + 1.35 + s), 0x4a4f55, 0.4);
  paint.solid(box(0.08, 0.5, 1.4, 7.62, 1.25, z + 1.35), 0x16191d, 0.5);
  paint.sign('screens', towardsLane(z + 0.68, z + 2.02, [7.57, 1.03], [7.57, 1.47]), 0.9, 0xffffff, [0, 0.5, 0, 1]);
}

function garage(paint: Paint, lamps: Paint, z: number): void {
  const team = teamAt(z + BAY / 2);
  const near = z > -20 && z < 45;
  // The middle one of a team shows its wall, the others are workshop and store.
  const kind = ((Math.round(z / BAY) % 3) + 3) % 3;
  const back = (['bench', `room${team}`, 'racks'] as const)[kind]! as Sign;
  const [from, to] = [z + 0.3, z + BAY - 0.3];
  // The pillar, and the slanting fin above it.
  paint.solid(box(0.7, 3.4, 0.6, FRONT + 0.35, 1.7, z), CONCRETE);
  if (z < 60) paint.spots.push([FRONT + 0.2, z, 0.75, 0.75]);
  if (near) paint.sign('exit', towardsLane(z - 0.17, z + 0.17, [FRONT - 0.03, 1.83], [FRONT - 0.03, 2.17]), 0.7);
  // A cable duct down the pillar, and a dark foot.
  paint.solid(box(0.08, 3.4, 0.08, FRONT - 0.04, 1.7, z + 0.22), 0x6f6a60);
  paint.solid(box(0.03, 0.22, 0.62, FRONT - 0.01, 0.11, z), 0x4a463e);
  paint.solid(prism([[4.9, 3.4], [3.95, 3.4], [4.0, 3.6], [4.42, 4.6], [4.9, 4.6]], 'z', z - 0.2, z + 0.2), CONCRETE);
  paint.solid(box(0.3, 1.2, BAY - 0.3, 4.75, 4.0, z + BAY / 2), 0x8f8472);
  paint.sign(`team${team}` as Sign, towardsLane(from + 0.1, to - 0.1, [4.35, 3.52], [4.5, 4.34]), 0.8);
  // Inside: the back wall of the team, side walls, ceiling with lamps, and the shutter halfway up.
  if (near) {
    // Darker towards the floor, away from the lamp.
    paint.sign(back, towardsLane(from, to, [8, 0], [8, 3.1]), [0.4, 0.62]);
    for (const [at, facing] of [[from, 1], [to, -1]] as const) paint.solid(box(2.8, 3.2, 0.06, 6.62, 1.6, at - facing * 0.03), 0x6e6a62, 0.55);
    // Panels along the side that is seen from the front of our car.
    paint.sign(`room${team}` as Sign, [[8, 0.02, to - 0.01], [5.22, 0.02, to - 0.01], [5.22, 3.1, to - 0.01], [8, 3.1, to - 0.01]], [0.4, 0.6]);
    paint.sign('bench', [[5.22, 0.02, from + 0.01], [8, 0.02, from + 0.01], [8, 3.1, from + 0.01], [5.22, 3.1, from + 0.01]], [0.36, 0.55]);
    paint.solid(box(3.5, 0.02, to - from, 6.35, 0.01, z + BAY / 2), FLOOR, 0.42);
    paint.sheen(6.2, 0.025, z + BAY / 2, 1.4, 1.95, 0xe0d4b6, FLOOR, 0.42);
    if (team === 0) furnish(paint, kind, z + BAY / 2);
    paint.solid(box(3.5, 0.06, to - from, 6.35, 3.2, z + BAY / 2), 0x2a2927, 0.8);
    lamps.solid(box(0.2, 0.05, 3.4, 6.2, 3.13, z + BAY / 2), 0xffe9c4, 0.85);
    paint.solid(box(0.05, 0.6, to - from, 4.95, 3.1, z + BAY / 2), 0x6d7278);
    for (let k = 0; k < 4; k++) paint.solid(box(0.06, 0.02, to - from, 4.93, 2.88 + 0.14 * k, z + BAY / 2), 0x3c4044);
  } else paint.sign(back, towardsLane(from, to, [5.2, 0], [5.2, 3.4]), 0.5);
}

export function buildGarages(paint: Paint, lamps: Paint): void {
  for (let z = LANE_FROM; z < LANE_TO; z += BAY) garage(paint, lamps, z);

  const length = LANE_TO - LANE_FROM;
  const middle = (LANE_FROM + LANE_TO) / 2;
  for (let z = LANE_FROM; z < LANE_TO; z += 20) {
    const end = Math.min(LANE_TO, z + 20);
    const part = [0, (end - z) / 20, 0, 1] as const;
    paint.sign('lower', towardsLane(z, end, FACE[0]!, FACE[1]!), 0.95, 0xffffff, part);
    // Lettering seen from the side only flickers from afar.
    if (z < 80) paint.sign('banner', towardsLane(z, end, FACE[1]!, FACE[2]!), 1, 0xffffff, part);
    else paint.sign('plain', towardsLane(z, end, FACE[1]!, FACE[2]!), 1, 0x3c5532);
    paint.sign('upper', towardsLane(z, end, FACE[2]!, FACE[3]!), 0.9, 0xffffff, part);
    paint.sign('crowd', towardsLane(z, end, [4.5, 8.9], [15, 13.2]), 0.62, 0xffeccc, part);
  }
  // The white edge under the seats, with a rail and lamps.
  paint.solid(box(1.2, 0.45, length, 4.1, 8.52, middle), PALE, 0.5);
  paint.solid(box(0.04, 0.4, length, 3.52, 8.93, middle), 0x5d646c, 0.35);
  paint.solid(box(0.05, 0.05, length, 3.52, 9.5, middle), 0x9a9a94, 0.4);
  for (let z = LANE_FROM; z < 60; z += 2.5) paint.solid(bar([3.52, 8.8, z], [3.52, 9.5, z], 0.025, 3), 0x9a9a94, 0.35);
  for (let z = LANE_FROM + 5; z < LANE_TO; z += 10) lamps.solid(box(0.3, 0.06, 0.4, 3.4, 8.24, z), 0xffefd0, 0.8);

  // The roof: lit sheets seen from below, dark beams under them, and a pale front edge against the sky.
  const [ex, ey] = EDGE_OF_ROOF;
  const [bx, by] = BACK_OF_ROOF;
  for (let z = LANE_FROM; z < LANE_TO; z += 12) {
    const end = Math.min(LANE_TO, z + 12);
    paint.sign('soffit', [[ex, ey, end], [ex, ey, z], [bx, by, z], [bx, by, end]], 1.45, 0xffffff, [0, (end - z) / 12, 0, 1]);
  }
  paint.solid(prism([[ex - 0.1, ey], [ex - 0.35, ey + 0.55], [ex, ey + 0.72], [ex, ey]], 'z', LANE_FROM, LANE_TO), 0x9b9b8e, 0.62);
  paint.solid(prism([[ex, ey + 0.05], [ex, ey + 0.72], [bx, by + 0.7], [bx, by + 0.05]], 'z', LANE_FROM, LANE_TO), 0x6a7f9c, 0.5);
  paint.solid(box(0.4, 5.5, length, 15.4, 12, middle), 0x6a5030, 0.4);
  const high = (x: number) => ey - 0.05 - ((x - ex) / (bx - ex)) * (ey - by);
  const low = (x: number) => high(x) - 0.45 - 0.9 * Math.min(1, (x - ex) / 7);
  for (let z = LANE_FROM; z <= LANE_TO; z += 6) {
    // A lattice girder across, and the prop it stands on.
    paint.solid(bar([ex, high(ex) - 0.1, z], [7, low(7), z], 0.09, 4), STEEL, 1);
    paint.solid(bar([7, low(7), z], [14.5, low(14.5), z], 0.09, 4), STEEL, 1);
    if (z < 75) for (let x = ex + 1; x < 13; x += 2) paint.solid(bar([x, high(x), z], [x + 1, low(x + 1), z], 0.05, 3), STEEL, 1), paint.solid(bar([x + 1, low(x + 1), z], [x + 2, high(x + 2), z], 0.05, 3), STEEL, 1);
    if (z % 12 === 0) paint.solid(bar([9, 10.6, z], [9, low(9), z], 0.12, 5), 0xc98a34, 0.6);
  }
  for (const x of [2.5, 6, 10]) paint.solid(box(0.16, 0.16, length, x, low(x) + 0.05, middle), STEEL, 1);
}
