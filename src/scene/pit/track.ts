import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mulberry32 } from '../../dirt/random.ts';
import { box, prism } from '../geo.ts';
import { EDGE, LANE_FROM, LANE_TO } from './layout.ts';
import { bar, person } from './paint.ts';
import type { Clothes, Paint, V3 } from './paint.ts';

/*
 * The other side of the lane: the pit wall with the stands of the teams, the fence, the main straight, and the
 * grandstands beyond it. It lies in the dusk; only roof edges, boards and screens shine.
 */

/** The fence before the main straight, the straight, and the wall behind it. */
const FENCE = -17.5;
const TRACK_NEAR = -18.5;
const TRACK_FAR = -29.5;
const FAR_WALL = -33;
/** Grandstand blocks along the straight, with the sky between them. */
const STANDS = [[-58, -14, 'edgeWhite', 'Blue'], [-4, 40, 'edgeWhite', 'Blue'], [50, 92, 'edgeBlue', 'Green'], [112, 150, 'edgeWhite', 'Blue']] as const;
const SEATS = { Blue: 0x24407a, Green: 0x3f6a34 } as const;
/** From here on lettering seen from the side would only flicker: boards are plain. */
const PLAIN_FROM = 80;

const CAMERAMAN: Clothes = [0x9a5a20, 0x2c3036, 0x24262a];

/** Corners of a piece that looks towards the garages, from (x0, y0) up to (x1, y1). */
const towardsGarages = (z0: number, z1: number, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number]): [V3, V3, V3, V3] => [
  [x0, y0, z1], [x0, y0, z0], [x1, y1, z0], [x1, y1, z1],
];

/** 10 m of boards along a wall. */
function boards(paint: Paint, z: number, x: number, height: number, white: boolean, glow: number): void {
  const corners = towardsGarages(z, z + 10, [x, 0], [x, height]);
  if (z < PLAIN_FROM) paint.sign(white ? 'wallWhite' : 'wallGreen', corners, glow);
  else paint.sign('plain', corners, glow, white ? 0xcbc9c6 : 0x36532f);
}

function wall(paint: Paint): void {
  for (let z = LANE_FROM; z < LANE_TO; z += 10) {
    const white = z >= -10 && z < 50;
    boards(paint, z, EDGE.wall, 1.1, white, white ? 0.33 : 0.5);
  }
  const length = LANE_TO - LANE_FROM;
  const middle = (LANE_FROM + LANE_TO) / 2;
  paint.solid(box(0.36, 1.1, length, EDGE.wall - 0.2, 0.56, middle), 0x55585c);
  paint.solid(box(5.3, 0.1, length, -14.85, -0.02, middle), 0x37312b);
}

/** A stand of a team on the wall: a shell, mostly white, open towards its garage, with screens and three people. */
function stand(paint: Paint, z: number, board: number, coat: number, white: number): void {
  // The roof is rounded at its front edge.
  paint.solid(prism([[-14.95, 2.5], [-14.95, 2.74], [-12.95, 2.8], [-12.62, 2.76], [-12.45, 2.65], [-12.42, 2.54], [-12.55, 2.46]], 'z', z - 1.75, z + 1.75), white, 0.42);
  paint.solid(box(0.12, 2.2, 3.4, -14.85, 1.5, z), 0x2a2d31);
  for (const s of [-1, 1]) {
    const [near, far] = [z + s * 1.72, z + s * 1.62];
    paint.solid(prism([[-14.9, 0.1], [-13.15, 0.1], [-12.95, 0.6], [-12.75, 2.5], [-14.9, 2.5]], 'z', Math.min(near, far), Math.max(near, far)), white, 0.34);
    // A dark window, and the number of the car below it.
    paint.solid(box(0.8, 0.6, 0.02, -13.75, 1.95, near + s * 0.005), 0x15181b, 0.6);
    const [l, r] = s < 0 ? [-13.4, -14.1] : [-14.1, -13.4];
    const at = near + s * 0.012;
    if (z < PLAIN_FROM) paint.sign(`board${board as 0}`, [[l, 1.05, at], [r, 1.05, at], [r, 1.42, at], [l, 1.42, at]], 0.6, 0xffffff, [0.3, 0.7, 0, 1]);
  }
  paint.sign('screens', towardsGarages(z - 1.4, z + 1.4, [-14.75, 1.45], [-14.78, 2.1]), 0.8);
  paint.solid(box(0.6, 0.06, 3.1, -14.3, 1.25, z), 0x4a4f55);
  paint.solid(bar([-14.6, 2.7, z + 0.9], [-14.6, 4.7, z + 0.9], 0.022, 3), 0x8c9094, 0.5);
  person(paint, -13.6, z - 0.95, -Math.PI / 2 + 0.2, [coat, 0x23262a, 0x2b2622], 'arms', 0.35, true);
  person(paint, -13.5, z + 0.1, -Math.PI / 2 - 0.35, [0x23262a, 0x1b1d20, 0x3a332c], 'lean', 0.35, true);
  person(paint, -13.4, z + 1.05, Math.PI / 2 - 0.4, [coat, 0x23262a, 0x7a5f4a], 'stand', 0.35, true);
}

/** A lattice mast with an aerial or a camera on top. */
function mast(paint: Paint, z: number): void {
  const [x, h, w] = [-13.1, 4, 0.13];
  const corners = [[-w, -w], [w, -w], [0, w]] as const;
  for (const [dx, dz] of corners) paint.solid(bar([x + dx, 0, z + dz], [x + dx, h, z + dz], 0.02, 3), 0xb9b9b4, 0.42);
  for (let k = 0; k < 10; k++) {
    const [a, b] = [corners[k % 3]!, corners[(k + 1) % 3]!];
    paint.solid(bar([x + a[0], k * 0.4, z + a[1]], [x + b[0], k * 0.4 + 0.4, z + b[1]], 0.012, 3), 0xb9b9b4, 0.36);
  }
  paint.solid(box(0.3, 0.22, 0.42, x, h + 0.1, z), 0x1d2023, 0.8);
}

function fence(paint: Paint, x: number, height: number, base: number, until: number, step: number): void {
  for (let z = LANE_FROM; z < until; z += step) {
    paint.solid(bar([x, base, z], [x, height - 0.5, z], 0.04, 3), 0x6c7074);
    paint.solid(bar([x, height - 0.5, z], [x + 0.4, height, z], 0.035, 3), 0x6c7074);
  }
  for (const y of [height - 0.5, (base + height) / 2]) paint.solid(box(0.03, 0.03, until - LANE_FROM, x, y, (LANE_FROM + until) / 2), 0x585c60);
}

function straight(paint: Paint): void {
  const [from, to] = [LANE_FROM - 30, LANE_TO + 60];
  const middle = (from + to) / 2;
  const flat = (x0: number, x1: number, y: number, hex: number) => paint.solid(box(x1 - x0, 0.1, to - from, (x0 + x1) / 2, y - 0.05, middle), hex);
  flat(FENCE - 0.3, -17.2, 0.6, 0x5b564d);
  flat(TRACK_FAR, FENCE, -0.02, 0x26272a);
  flat(FAR_WALL, TRACK_FAR, 0, 0x3a361f);
  for (const x of [TRACK_NEAR, TRACK_FAR]) flat(x - 0.09, x + 0.09, 0.005, 0xd8d8d2);
  // Places on the grid: a bracket each, in two rows.
  for (let k = 0; k < 16; k++) {
    const z = -40 + k * 8;
    const x = k % 2 ? -21.2 : -26.2;
    paint.solid(box(2.1, 0.02, 0.12, x, 0.005, z), 0xe2e2dc);
    for (const s of [-1, 1]) paint.solid(box(0.12, 0.02, 0.7, x + s, 0.005, z + 0.35), 0xe2e2dc);
  }
  for (let z = LANE_FROM; z < LANE_TO; z += 10) {
    const white = (z >= 0 && z < 60) || z >= 110;
    boards(paint, z, FAR_WALL, 1.2, white, 0.5);
  }
}

const ROWS = 9;

function grandstand(paint: Paint, lamps: Paint, from: number, to: number, edge: 'edgeWhite' | 'edgeBlue', seats: keyof typeof SEATS): void {
  const middle = (from + to) / 2;
  const length = to - from;
  paint.solid(box(0.4, 2.4, length, -35, 1.2, middle), 0x6b675e, 0.12);
  // Nine steps, each with a row of people as an upright strip; the uppermost are empty. All stand on one slope.
  paint.sign('plain', towardsGarages(from, to, [-35, 2.4], [-52, 7.8]), 0.3, 0x24262c);
  for (let row = 0; row < ROWS; row++) {
    const [x, y] = [-35.05 - 1.89 * row, 2.4 + 0.6 * row];
    const empty = row >= ROWS - 2 || (row === ROWS - 3 && seats === 'Green');
    for (let z = from; z < to; z += 20) {
      const end = Math.min(to, z + 20);
      const turn = ((row + Math.round(z / 20)) & 1) as 0 | 1;
      const part = [turn, turn ? 1 - (end - z) / 20 : (end - z) / 20, 0, 1] as const;
      paint.sign(empty ? 'farEmpty' : `far${seats}${(row % 3) as 0 | 1 | 2}`, towardsGarages(z, end, [x, y], [x, y + 0.9]), 0.55, empty ? SEATS[seats] : 0xffffff, part);
    }
  }
  // Rear wall with light on it, side walls, columns, and the roof with its shining edge.
  paint.solid(box(0.3, 2.6, length, -52, 9, middle), 0xa08c68, 0.6);
  for (const z of [from, to]) paint.solid(prism([[-35, 0], [-35, 2.7], [-52, 8.2], [-52, 0]], 'z', z - 0.15, z + 0.15), 0x74706a, 0.2);
  for (let z = from + 3; z < to; z += 8) paint.solid(bar([-44, 5, z], [-44, 10.2, z], 0.16, 5), 0x4a4a48, 0.6);
  paint.solid(prism([[-33.6, 10.25], [-33.6, 11.1], [-53, 10.7], [-53, 10.1]], 'z', from - 0.6, to + 0.6), 0x4a4030, 0.35);
  for (let z = from - 0.6; z < to; z += 12) {
    const end = Math.min(to + 0.6, z + 12);
    const corners = towardsGarages(z, end, [-33.55, 10.2], [-33.5, 11.15]);
    if (z < 100) paint.sign(edge, corners, 0.95, 0xffffff, [0, (end - z) / 12, 0, 1]);
    else paint.sign('plain', corners, 0.95, 0xdfdcd6);
  }
  for (let z = from + 4; z < to; z += 8) lamps.solid(box(1.2, 0.08, 0.5, -41, 10.12, z), 0xffe6b8, 0.9);
}

/** The glass tower of the race control, some way down the straight. */
function tower(paint: Paint): void {
  const [z0, z1] = [96, 108];
  paint.solid(box(11, 17, z1 - z0 - 1, -45, 8.5, (z0 + z1) / 2), 0x2f3338, 0.6);
  for (let k = 0; k < 4; k++) {
    const y = 4 + k * 3.4;
    const lean = 0.15 * k;
    for (const sign of [k % 2 ? 'upper' : 'lower'] as const) {
      paint.sign(sign, towardsGarages(z0, z1, [-39.2 + lean, y], [-39 + lean, y + 2.3]), 0.9, 0xffffff, [0.1 * k, 0.1 * k + 0.55, 0, 1]);
      paint.sign(sign, [[-39.2 + lean, y, z0], [-50, y, z0], [-50, y + 2.3, z0], [-39 + lean, y + 2.3, z0]], 0.8, 0xffffff, [0.3, 0.8, 0, 1]);
    }
    paint.solid(box(13.5, 0.35, z1 - z0 + 2, -44, y + 2.6, (z0 + z1) / 2), 0x85888a, 0.5);
  }
  paint.solid(box(15, 0.4, z1 - z0 + 4, -43.6, 18, (z0 + z1) / 2), 0x5d6165, 0.5);
  paint.solid(bar([-45, 18, z0 + 3], [-45, 24, z0 + 3], 0.1, 4), 0x33363a, 0.6);
}

/** The far edge of a wood across the end of the straight: 4 to 7 m high. */
function trees(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const random = mulberry32(12);
  let tall = 5;
  for (let x = -86, k = 0; x <= 66; x += 1.6, k++) {
    tall = Math.min(6.6, Math.max(4.2, tall + (random() - 0.5) * 1.6));
    position.push(x, 0, LANE_TO + 58, x, tall + 0.4 * (random() - 0.5), LANE_TO + 58);
    normal.push(0, 0, -1, 0, 0, -1);
    if (k) index.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k, 2 * k - 1, 2 * k + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

export function buildTrackSide(paint: Paint, lamps: Paint): void {
  wall(paint);
  paint.spots.push([EDGE.wall, 45, 0.5, 105]);
  [3, 11.2, 19, 27.5, 35.5, 43.5, 51.5, 60].forEach((z, k) => stand(paint, z, (k * 3 + 2) % 8, [0x1a7079, 0x1c2f55, 0x2c2f34, 0x2b4a7a][k % 4]!, [0xd9d8d2, 0xd9d8d2, 0x8e9498, 0xd9d8d2, 0xb9bcbc][k % 5]!));
  for (const z of [7.2, 32, 48]) mast(paint, z);
  // A cabin and a scaffold with a camera, as they stand between the teams.
  paint.solid(box(1.5, 2.5, 1.5, -14.6, 1.3, 15.1), 0xc9c9c4, 0.34);
  paint.solid(box(1.54, 0.9, 1.54, -14.6, 1.7, 15.1), 0x22262a, 0.6);
  for (const x of [-15.6, -13.6]) for (const z of [22.3, 24.3]) paint.solid(bar([x, 0, z], [x, 4.4, z], 0.035, 4), 0xb9b9b4);
  for (const y of [1.5, 3, 4.4]) for (const z of [22.3, 24.3]) paint.solid(bar([-15.6, y, z], [-13.6, y, z], 0.03, 3), 0xb9b9b4);
  paint.solid(box(2.1, 0.08, 2.1, -14.6, 3.05, 23.3), 0x77736a);
  person(paint, -14.4, 23.5, 0.6, CAMERAMAN, 'arms', 3.1, true);
  fence(paint, FENCE, 3.5, 0.6, 70, 2.5);
  straight(paint);
  fence(paint, -34.2, 3.9, 0, 80, 5);
  for (const [from, to, edge, seats] of STANDS) grandstand(paint, lamps, from, to, edge, seats);
  tower(paint);

  // A bridge for signs over the straight, and what closes the view: trees.
  for (const x of [-32, -13.4]) paint.solid(box(0.8, 8.4, 0.8, x, 4.2, 134), 0x35523c, 0.7);
  paint.sign('wallGreen', [[-12.8, 6.6, 133.5], [-32.6, 6.6, 133.5], [-32.6, 8.6, 133.5], [-12.8, 8.6, 133.5]], 1);
  paint.solid(trees(), 0x3a3d38, 0.6);
}
