import { BufferGeometry, CylinderGeometry, Float32BufferAttribute } from 'three';
import { box, prism } from '../../geo.ts';
import { furnish, towardsLane } from '../../pit/furniture.ts';
import { PLACE, teamAt } from '../../pit/layout.ts';
import { bar, openCone } from '../../pit/paint.ts';
import type { Paint, V3 } from '../../pit/paint.ts';
import type { Sign } from '../../pit/signs.ts';
import { BOARD_ARM } from '../../pit/workplace.ts';
import { BRIDGE, GARAGES_FROM, LANE_TO, TOWER, TRACK } from './layout.ts';

/*
 * The pit building of Spank-Old-Champs: low, pale walls with dark doors below, a row of glazed bays above them between
 * black posts that stand out over the roof, and a railing on it. Its tower with the leaning control room, the bridge from
 * there across the track, a pavilion with glass gables at the lower end, and the old house at the foot of the hill.
 */

const FRONT = 4.6;
const BAY = 5;
/** The upper floor hangs over the garages a little: its front, its lower and its upper edge. */
const UPPER = { x: 4.24, low: 3.4, high: 6.35 } as const;
/** Behind the places of the crew. */
const POST_X = 4.12;
const TOP = 7.9;

const BLACK = 0x1a1c1f;
const STEEL = 0x24272b;
const WALL = 0xb7aa94;
const FLOOR = 0x77736c;
const BROWN = 0x6b4a36;
const PALE = 0xb9b6ae;

function garage(paint: Paint, lamps: Paint, z: number): void {
  const team = teamAt(z + BAY / 2);
  const near = z > -20 && z < 45;
  const kind = ((Math.round(z / BAY) % 3) + 3) % 3;
  const [from, to] = [z + 0.35, z + BAY - 0.35];
  // A pier of pale blocks, and the lintel with the team's name.
  paint.solid(box(0.7, 3.4, 0.7, FRONT + 0.36, 1.7, z), WALL);
  if (z < 60) paint.spots.push([FRONT + 0.2, z, 0.75, 0.75]);
  // A post of black steel in front of each, from the ground past the roof.
  paint.solid(box(0.16, TOP, 0.2, POST_X, TOP / 2, z), BLACK);
  paint.solid(box(0.3, 0.75, BAY - 0.6, 4.8, 3.03, z + BAY / 2), 0x4c4a47);
  // Every third garage of a neighbour is closed.
  if (kind === 1 && team !== 0) paint.sign('door', towardsLane(z, z + BAY, [FRONT + 0.12, 0], [FRONT + 0.12, 3.4]));
  else {
    paint.sign(`team${team}` as Sign, towardsLane(from + 0.5, to - 0.5, [4.63, 2.72], [4.63, 3.32]), 0.7);
    const back = (['bench', `room${team}`, 'racks'] as const)[kind]! as Sign;
    if (near) {
      paint.sign(back, towardsLane(from, to, [8, 0], [8, 2.9]), [0.4, 0.62]);
      for (const [at, facing] of [[from, 1], [to, -1]] as const) paint.solid(box(2.8, 3, 0.06, 6.62, 1.5, at - facing * 0.03), 0x7a7468, 0.55);
      paint.sign('blocks', [[8, 0.02, to - 0.01], [5.22, 0.02, to - 0.01], [5.22, 2.9, to - 0.01], [8, 2.9, to - 0.01]], [0.36, 0.56]);
      paint.sign('bench', [[5.22, 0.02, from + 0.01], [8, 0.02, from + 0.01], [8, 2.9, from + 0.01], [5.22, 2.9, from + 0.01]], [0.36, 0.55]);
      paint.solid(box(3.5, 0.02, to - from, 6.35, 0.01, z + BAY / 2), FLOOR, 0.42);
      paint.sheen(6.2, 0.025, z + BAY / 2, 1.4, 1.95, 0xd2cabb, FLOOR, 0.42);
      if (team === 0) furnish(paint, kind, z + BAY / 2);
      paint.solid(box(3.5, 0.06, to - from, 6.35, 2.95, z + BAY / 2), 0x2a2927, 0.8);
      lamps.solid(box(0.2, 0.05, 3.4, 6.2, 2.88, z + BAY / 2), 0xffe9c4, 0.85);
    } else paint.sign(back, towardsLane(from, to, [5.2, 0], [5.2, 2.9]), 0.5);
  }
}

/** Where the tower stands, or the building is open, there is no upper floor. */
const interrupted = (z: number) => Math.abs(z + BAY / 2 - TOWER.z) < 5;

function upperFloor(paint: Paint, z: number, k: number): void {
  const end = z + BAY;
  const { x, low, high } = UPPER;
  const part = [(k % 4) / 4, (k % 4) / 4 + 0.25, 0, 1] as const;
  paint.sign('bays', towardsLane(z, end, [x, low], [x - 0.02, high]), [0.7, 1.3], 0xffffff, part);
  // What it stands out by from below, its roof, and the edge of that.
  paint.solid(box(1, 0.08, BAY, x + 0.5, low - 0.02, z + BAY / 2), 0x6f6a62, 0.35);
  paint.solid(prism([[x - 0.35, high], [x - 0.35, high + 0.2], [12, high + 0.75], [12, high]], 'z', z, end), 0x55585a);
  paint.solid(box(0.12, 0.26, BAY, x - 0.4, high + 0.12, z + BAY / 2), 0x9b9d9a);
  // Two rails between the posts, over the roof; near our box also struts that hold them.
  for (const y of [TOP - 0.12, TOP - 0.62]) paint.solid(box(0.07, 0.07, BAY, POST_X, y, z + BAY / 2), STEEL);
  if (z > -30 && z < 60) {
    paint.solid(bar([POST_X, TOP - 0.1, z], [x + 1.6, high + 0.35, z], 0.045, 3), STEEL);
    for (const dz of [1.25, 2.5, 3.75]) paint.solid(bar([POST_X, high + 0.3, z + dz], [POST_X, TOP - 0.1, z + dz], 0.022, 3), STEEL);
  }
}

/** What gives light: flat lamps on short arms from the black posts, low over the garages' doors. */
function lamp(paint: Paint, lamps: Paint, z: number): void {
  const near = z > -12 && z < 26;
  const [x, y] = [3.45, 3.3];
  paint.solid(bar([POST_X, y + 0.16, z], [x - 0.2, y + 0.1, z], 0.035, near ? 5 : 3), STEEL);
  if (near) paint.solid(box(0.5, 0.1, 0.36, x, y, z), 0x2a2c2f);
  lamps.solid(box(0.42, 0.03, 0.28, x, y - 0.06, z), 0xffffff, 1);
}

/** The thin arm of black steel that holds a team's number board over the edge of the working lane. */
function arm(paint: Paint, z: number): void {
  const { x, y } = BOARD_ARM;
  const seg = z > -12 && z < 26 ? 6 : 3;
  paint.solid(bar([POST_X, y, z], [x, y, z], 0.04, seg), STEEL);
  paint.solid(bar([POST_X, y + 1.7, z], [0.4, y, z], 0.016, 3), STEEL);
}

/** A tube with flat sides around the tower, `n` of them, from one height to the other; the picture is on each. */
function around(paint: Paint, sign: Sign, r0: number, r1: number, y0: number, y1: number, glow: number | undefined, tint = 0xffffff, share = 1): void {
  const n = 8;
  const at = (k: number, r: number, y: number): V3 => {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    return [TOWER.x + r * Math.cos(a), y, TOWER.z + r * Math.sin(a)];
  };
  for (let k = 0; k < n; k++) {
    const from = share < 1 ? (k * share) % 1 : 0;
    paint.sign(sign, [at(k + 1, r0, y0), at(k, r0, y0), at(k, r1, y1), at(k + 1, r1, y1)], glow, tint, [from, from + share, 0, 1]);
  }
}

/** A flat eight-sided plate. */
const plate = (r: number, y: number, thick: number): BufferGeometry =>
  new CylinderGeometry(r, r, thick, 8, 1).rotateY(Math.PI / 8).translate(TOWER.x, y, TOWER.z);

function tower(paint: Paint, lamps: Paint): void {
  const { x, z, r } = TOWER;
  // The foot of its uppermost storey, on which board and control room follow.
  const top = 18.4;
  paint.solid(box(2 * r - 1.4, top + 4.4, 2 * r - 1.4, x + 1, top / 2 + 2.2, z), PALE);
  // Six storeys of glass with galleries around them.
  for (const [k, y] of [0.4, 4, 7.6, 11.2, 14.8, top].entries()) {
    around(paint, k ? 'towerGlass' : 'blocks', r - 0.5, r - 0.5, y, y + 3, k ? 1 : undefined);
    paint.solid(plate(r + 0.35, y + 3.25, 0.4), k % 2 ? BROWN : PALE);
    around(paint, 'plain', r + 0.32, r + 0.32, y + 4.3, y + 4.4, undefined, STEEL);
  }
  // The board of the leading brand towards the lane, and the control room, which leans out over it all.
  for (const s of [1, -1] as const) {
    // As one looks at it: from the south, +x is on the right.
    const [l, right] = s > 0 ? [x - r + 0.6, x + 2.2] : [x + 2.2, x - r + 0.6];
    const at = z + s * (r - 0.1);
    paint.sign('towerSign', [[l, top + 0.5, at], [right, top + 0.5, at], [right, top + 2.7, at], [l, top + 2.7, at]], 1.3);
  }
  paint.sign('towerSign', towardsLane(z - 2.6, z + 2.6, [x - r - 0.05, top + 0.5], [x - r - 0.05, top + 1.8]), 1.3);
  around(paint, 'plain', r - 0.3, r + 0.9, top + 3.6, top + 4.8, undefined, BROWN);
  around(paint, 'control', r + 0.9, r + 1.5, top + 4.8, top + 7.1, 1.3, 0xffffff, 0.25);
  around(paint, 'plain', r + 1.55, r + 0.2, top + 7.1, top + 8.5, undefined, BROWN);
  paint.solid(plate(r + 0.3, top + 8.5, 0.2), 0x4a4640);
  // On its roof: a clock's board and aerials.
  paint.sign('bridge', [[x + 3, top + 9.1, z - 3.2], [x - 3, top + 9.1, z - 3.2], [x - 3, top + 10.4, z - 3.2], [x + 3, top + 10.4, z - 3.2]], 1.2, 0xffffff, [0, 0.25, 0, 1]);
  paint.sign('bridge', towardsLane(z - 3, z + 3, [x - 3.2, top + 9.1], [x - 3.2, top + 10.4]), 1.2, 0xffffff, [0.25, 0.5, 0, 1]);
  for (const [dx, dz, h] of [[2, 1, 5.5], [-1, 2, 4], [3, -2, 3.4], [0, 0, 6.4]] as const) paint.solid(bar([x + dx, top + 8.4, z + dz], [x + dx, top + 8.4 + h, z + dz], 0.06, 3), 0xd4d4d0);
  // The stairs beside it, in a cage of white steel.
  for (const dx of [0, 2.4]) for (const dz of [0, 2.4]) paint.solid(bar([x + 4.4 + dx, 0, z - 6.4 + dz], [x + 4.4 + dx, top + 7.8, z - 6.4 + dz], 0.09, 4), 0xc9ccca);
  for (let k = 0; k < 12; k++) paint.solid(box(2.5, 0.12, 2.5, x + 5.6, 2.2 + 2.1 * k, z - 5.2), 0x9da2a2);
  for (const s of [-1, 1]) lamps.solid(box(0.4, 0.14, 1.4, x - r - 0.5, top + 3.45, z + 1.8 * s), 0xffefd0, 0.9);
}

function bridge(paint: Paint): void {
  const [x0, x1] = [TOWER.x - 2, TRACK.rail - 4.5];
  const [y0, y1] = [6.7, 8.9];
  for (const s of [1, -1] as const) {
    const at = BRIDGE + s * 1.4;
    const [l, r] = s > 0 ? [x1, x0] : [x0, x1];
    paint.sign('bridge', [[l, y0, at], [r, y0, at], [r, y1, at], [l, y1, at]], 1.1);
  }
  paint.solid(box(x0 - x1, 0.12, 2.8, (x0 + x1) / 2, y0, BRIDGE), STEEL, 0.1);
  paint.solid(box(x0 - x1, 0.12, 3.1, (x0 + x1) / 2, y1, BRIDGE), 0x3a3d42);
  for (const x of [TRACK.rail - 3.5, -12]) paint.solid(box(0.5, y0, x < -20 ? 2.4 : 0.5, x, y0 / 2, BRIDGE), STEEL);
}

/** Glass gables side by side, on red-brown posts: hospitality at the lower end of the building. */
function pavilion(paint: Paint, z0: number, count: number): void {
  const wide = 6;
  for (let k = 0; k < count; k++) {
    const [a, b] = [z0 - k * wide, z0 - (k + 1) * wide];
    const middle = (a + b) / 2;
    const x = 4.5;
    paint.sign('gable', towardsLane(b, a, [x, 3.3], [x, 6.6]), 0.85);
    const tip = new BufferGeometry();
    tip.setAttribute('position', new Float32BufferAttribute([x, 6.6, b, x, 6.6, a, x, 8.9, middle], 3));
    tip.setIndex([0, 1, 2]);
    tip.computeVertexNormals();
    paint.solid(tip, 0x59646c, 0.4);
    // A slate roof over each, with its ridge away from the lane.
    for (const [from, to] of [[a, middle], [middle, b]] as const) {
      const [y0, y1] = from === middle ? [9.1, 6.5] : [6.5, 9.1];
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute([x - 0.6, y0, from, 13, y0, from, 13, y1, to, x - 0.6, y1, to], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.computeVertexNormals();
      paint.solid(g, 0x3b4046);
    }
    paint.sign(k % 2 ? 'door' : 'blocks', towardsLane(b, a, [x + 0.3, 0], [x + 0.3, 3.3]));
    paint.solid(box(0.2, 6.6, 0.2, x - 0.15, 3.3, a), BLACK);
    paint.solid(box(1.2, 0.2, wide, x + 0.2, 3.3, middle), 0x8a857b, 0.3);
  }
  // Its end towards the north.
  const end = z0 - count * wide;
  paint.sign('gable', [[13, 0, end], [4.4, 0, end], [4.4, 6.6, end], [13, 6.6, end]], 0.6);
}

/** The old house: white plaster between black beams under a steep slate roof. In the world, not along the lane. */
export function house(paint: Paint, x: number, y: number, z: number): void {
  const [w, d, h] = [13, 10, 6];
  const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
  paint.sign('house', [[x0, y, z1], [x1, y, z1], [x1, y + h, z1], [x0, y + h, z1]], 0.12);
  paint.sign('houseEnd', [[x0, y, z0], [x0, y, z1], [x0, y + h, z1], [x0, y + h, z0]], 0.12);
  paint.solid(box(w - 0.1, h, d - 0.1, x, y + h / 2, z), 0xd8d3c6);
  // The steep roof, and a gable that looks towards the track.
  const slope = prism([[z0 - 0.7, y + h - 0.4], [z1 + 0.7, y + h - 0.4], [z + 1, y + h + 5.6], [z - 1, y + h + 5.6]], 'x', x0 - 0.7, x1 + 0.7);
  paint.solid(slope, 0x34373c);
  paint.solid(prism([[x - 2.6, y + h - 0.2], [x + 2.6, y + h - 0.2], [x, y + h + 4]], 'z', z, z1 + 0.5), 0xe6e1d4);
  for (const [a, b] of [[x - 2.9, x], [x + 2.9, x]] as const) paint.solid(bar([a, y + h - 0.4, z1 + 0.6], [b, y + h + 4.3, z1 + 0.6], 0.2, 4), 0x1d1a18);
  paint.solid(box(1, 3, 1, x + 3.6, y + h + 5, z), 0x7c6a5c);
  paint.solid(openCone(0.1, 3.4, 1.4, x - 1, y + 3.1, z1 + 2.4, 4), 0x2c4a3a);
}

export function buildBuilding(paint: Paint, lamps: Paint): void {
  const from = GARAGES_FROM;
  for (let z = from; z < LANE_TO - 1; z += BAY) garage(paint, lamps, z);
  for (let z = from, k = 0; z < LANE_TO - 1; z += BAY, k++) if (!interrupted(z)) upperFloor(paint, z, k);
  for (let z = from; z < LANE_TO + 1; z += BAY) lamp(paint, lamps, z);
  for (let z = BOARD_ARM.z - 2 * PLACE; z < 90; z += PLACE) arm(paint, z);
  // The gable end that one sees from the north.
  paint.solid(box(7.5, UPPER.high, 0.3, 8.2, UPPER.high / 2, LANE_TO + 0.2), WALL);
  pavilion(paint, from, 2);
  tower(paint, lamps);
  bridge(paint);
}
