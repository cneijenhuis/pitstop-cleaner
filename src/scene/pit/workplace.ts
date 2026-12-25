import { mulberry32 } from '../../dirt/random.ts';
import { HOSE_TOP, airTop } from '../crew.ts';
import { box, cylinderY } from '../geo.ts';
import { PLACE, teamAt } from './layout.ts';
import { bar, bow, disc, hose, mechanic, openCone, person } from './paint.ts';
import type { Clothes, Paint, V3 } from './paint.ts';
import type { Sign } from './signs.ts';

/*
 * What hangs and stands over the working lane, at our box and at those of the neighbours: trusses with lamps,
 * booms with hoses, number boards, tyres, and people who wait. Nothing of it is in the way of a car.
 */

/** The trusses: two runs along the lane, joined by others across it; height of their lower edge, and thickness. */
const RUNS = [3.7, -1.1] as const;
const TRUSS_Y = 3.3;
const TRUSS = 0.3;
const TRUSS_FROM = -31.5;
const CROSS = 5;
/** Where something has to be for a number board to hang on: this far from the car, and this high; ours here, the others one place on each. */
export const BOARD_ARM = { x: RUNS[1], y: TRUSS_Y + 0.15, z: 4.9 } as const;
/** The posts of the booms stand on the ground here. */
const POST_X = 3.4;
const SILVER = 0xc4c4be;
const BLACK = 0x17181a;
const TYRE = 0x1b1c1e;

const TEAM_COLOURS = [0x0c6a72, 0x16305e, 0x2b3037, 0x1d3a78] as const;

/** What is over the places: trusses, or arms of the building with cabinets below it, or arms alone: nothing to hang a cabinet on. */
export type Over = 'trusses' | 'arms' | 'wall';

/** How much of a thing is drawn: all of it only near our box. */
type Detail = 0 | 1 | 2;

/** A truss between two points at the same height, along x or z. The further away, the coarser and stouter. */
function truss(paint: Paint, a: V3, b: V3, detail: Detail): void {
  const long = a[0] === b[0];
  const h = TRUSS / 2;
  const across = (p: V3, side: number, up: number): V3 => [p[0] + (long ? side : 0), p[1] + h + up, p[2] + (long ? 0 : side)];
  const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const along = (t: number): V3 => [a[0] + ((b[0] - a[0]) * t) / length, a[1], a[2] + ((b[2] - a[2]) * t) / length];
  if (detail === 0) {
    // From afar the bars run together to one grey.
    const [w, d] = long ? [0.2, length] : [length, 0.2];
    paint.solid(box(w, 0.16, d, (a[0] + b[0]) / 2, a[1] + h, (a[2] + b[2]) / 2), 0x9a968c, 0.5);
    return;
  }
  const thick = detail === 2 ? 0.021 : 0.034;
  for (const s of [-h, h]) for (const u of [-h, h]) paint.solid(bar(across(a, s, u), across(b, s, u), thick, 4), SILVER, 0.75);
  const pitch = detail === 2 ? 0.42 : 1.25;
  const web = detail === 2 ? 0.013 : 0.022;
  const n = Math.max(1, Math.round(length / pitch));
  for (let k = 0; k < n; k++) {
    const p = along((k * length) / n);
    const q = along(((k + 1) * length) / n);
    const up = k % 2 ? h : -h;
    for (const s of detail === 2 ? [-h, h] : [-h]) paint.solid(bar(across(p, s, up), across(q, s, -up), web, 3), SILVER, 0.6);
    paint.solid(bar(across(p, up, -h), across(q, -up, -h), web, 3), SILVER, 0.55);
  }
}

/** A long board with pointed ends and a number, hanging over the edge of the working lane. */
function numberBoard(paint: Paint, sign: Sign, z: number): void {
  const [x0, x1, y0, y1] = [-3.25, -1.6, 3.42, 3.94];
  const tip = 0.2;
  const u = tip / (x1 - x0);
  const y = (y0 + y1) / 2;
  for (const s of [-1, 1]) {
    // Seen along the lane, +x is on the left; seen against it, on the right.
    const [l, r] = s < 0 ? [x1, x0] : [x0, x1];
    const d = Math.sign(r - l);
    const at = z + s * 0.03;
    paint.sign(sign, [[l + d * tip, y0, at], [r - d * tip, y0, at], [r - d * tip, y1, at], [l + d * tip, y1, at]], 0.95, 0xffffff, [u, 1 - u, 0, 1]);
    paint.sign(sign, [[l, y, at], [l + d * tip, y0, at], [l + d * tip, y1, at], [l, y, at]], 0.95, 0xffffff, [0, u, 0, 1]);
    paint.sign(sign, [[r - d * tip, y0, at], [r, y, at], [r, y, at], [r - d * tip, y1, at]], 0.95, 0xffffff, [1 - u, 1, 0, 1]);
  }
  for (const y2 of [y0 + 0.08, y1 - 0.08]) paint.solid(bar([RUNS[1], y2, z], [x1 - 0.1, y2, z], 0.022, 4), SILVER, 0.6);
}

/** A swinging arm of two black tubes from a post, with its hose in loose bows below it. */
function boom(paint: Paint, z: number, y: number, bend: number, reach: number, cable: number | null, detail: Detail): void {
  const [post, joint, tip]: V3[] = [[3.35, y, z], [1.75, y, z + bend], [reach, y + 0.04, z + bend * 0.3]];
  paint.solid(bar(post!, joint!, 0.045, detail === 2 ? 7 : 4), BLACK);
  paint.solid(bar([joint![0], y + 0.11, joint![2]], [tip![0], tip![1] + 0.08, tip![2]], 0.036, detail === 2 ? 7 : 4), BLACK);
  paint.solid(box(0.13, 0.24, 0.13, joint![0], y + 0.05, joint![2]), 0x4d5054);
  if (detail === 0) return;
  const hang: V3 = [tip![0] + 0.75, y + 0.05, tip![2] + bend * 0.2];
  paint.solid(hose([...bow([tip![0] - 0.02, tip![1], tip![2]], hang, 0.42), ...bow(hang, [joint![0], y, joint![2]], 0.16).slice(1)], 0.017, detail === 2 ? 22 : 10, detail === 2 ? 5 : 3), BLACK);
  if (cable !== null && detail === 2) paint.solid(hose(bow([3.4, y - 0.05, z], [joint![0], y + 0.05, joint![2]], 0.24), 0.011, 10, 4), cable);
}

/** Tyres on top of each other; the uppermost with its rim and a ring of lettering. */
function tyres(paint: Paint, x: number, z: number, count: number, detail: Detail): void {
  const seg = [7, 9, 14][detail]!;
  paint.spots.push([x, z, 0.55, 0.55]);
  for (let k = 0; k < count; k++) {
    const y = 0.015 + k * 0.3;
    const at = x + 0.02 * (k % 2);
    paint.solid(bar([at, y + 0.04, z], [at, y + 0.25, z], 0.33, seg), TYRE);
    // Rounded shoulders: they catch the light from above.
    if (detail) paint.solid(openCone(0.285, 0.33, 0.04, at, y + 0.27, z, seg), 0x232527);
    if (detail === 2) paint.solid(openCone(0.33, 0.29, 0.04, at, y + 0.02, z, seg), 0x232527);
    if (k < count - 1) continue;
    const top = [[0.29, 0, 0x26282a], [0.262, 0.004, 0xb9952a], [0.243, 0.008, TYRE], [0.2, 0.012, 0x3a3d40]] as const;
    for (const [r, up, hex] of detail ? top : [top[0], top[3]]) paint.solid(disc(r, at, y + 0.288 + up, z, seg), hex);
  }
}

/** Both ends of a cabinet in the colour of its team, with the team's number. */
function cabinetEnds(paint: Paint, z: number, team: number): void {
  for (const s of [-1, 1]) {
    const [l, r, at] = [4.15 - 0.25 * s, 4.15 + 0.25 * s, z + 0.76 * s];
    const quad = (x0: number, x1: number, y0: number, y1: number): [V3, V3, V3, V3] => [[x0, y0, at], [x1, y0, at], [x1, y1, at], [x0, y1, at]];
    paint.sign('plain', quad(l, r, 2.195, 2.5), undefined, TEAM_COLOURS[team]!);
    paint.sign('plain', quad(l, r, 2.9, 3.245), undefined, TEAM_COLOURS[team]!);
    paint.sign(`team${team}` as Sign, quad(l, r, 2.5, 2.9), 0.8, 0xffffff, [0, 0.25, 0, 1]);
  }
}

/** The same with all its sides in the colour of its team. */
function namedCabinet(paint: Paint, z: number, team: number): void {
  paint.solid(box(0.5, 1.05, 1.5, 4.15, 2.72, z), TEAM_COLOURS[team]!);
  paint.sign(`team${team}` as Sign, [[3.89, 2.5, z - 0.7], [3.89, 2.5, z + 0.7], [3.89, 2.94, z + 0.7], [3.89, 2.94, z - 0.7]], 0.8, 0xffffff, [0.28, 1, 0.06, 0.94]);
  cabinetEnds(paint, z, team);
}

/** A cabinet that hangs before a pillar, closed by a door in the colours of the team or of plain metal. */
function cabinet(paint: Paint, z: number, team: number | null, detail: Detail): void {
  const door = team === null ? 0xa4a7aa : [0x0f7d86, 0x1b3b74, 0x2b3037, 0xcfd3d3][team]!;
  paint.solid(box(0.48, 1.05, 1.5, 4.16, 2.72, z), 0x9a9da0);
  paint.solid(box(0.03, 1.01, 1.46, 3.915, 2.72, z), door);
  if (team !== null && detail) paint.sign(`team${team}` as Sign, [[3.89, 2.55, z - 0.62], [3.89, 2.55, z + 0.62], [3.89, 2.9, z + 0.62], [3.89, 2.9, z - 0.62]], 0.8, 0xffffff, [0.28, 1, 0.12, 0.88]);
  if (detail < 2) return;
  // The joint of the door, its handle and hinges, what it hangs on, and two cables.
  paint.solid(box(0.012, 0.02, 1.46, 3.897, 2.4, z), 0x14171a);
  paint.solid(box(0.03, 0.05, 0.22, 3.885, 2.31, z + 0.5), 0x2b2e31);
  for (const s of [-0.5, 0.5]) paint.solid(box(0.02, 0.06, 0.1, 3.892, 3.19, z + s), 0x55595d), paint.solid(box(0.06, 0.34, 0.05, 4.0, 3.38, z + s), 0x6b6f73);
  for (const s of [-0.2, 0.05]) paint.solid(hose(bow([4.05, 3.24, z + s], [3.72, 3.5, z + s + 0.9], 0.16), 0.014, 8, 3), BLACK);
}

/** The tower for the fuel, with thick grey hoses. */
function tower(paint: Paint, z: number, own: boolean, detail: Detail): void {
  paint.spots.push([3.85, z, 0.62, 0.62]);
  paint.solid(box(0.7, 0.12, 0.7, 3.85, 0.06, z), 0x1c1f22);
  paint.solid(box(0.62, 1.08, 0.62, 3.85, 0.66, z), own ? 0x0f7d86 : 0x8d9194);
  paint.solid(bar([3.6, 1.1, z], [3.6, 3.3, z], 0.07, detail === 2 ? 7 : 4), 0xb4b8ba);
  if (!detail) return;
  if (detail === 2) {
    // Lid, gauges on a plate, and the pipe that comes from the garage.
    paint.solid(box(0.66, 0.05, 0.66, 3.85, 1.22, z), 0x24282c);
    paint.solid(box(0.02, 0.3, 0.42, 3.53, 0.94, z), 0xd4d6d4);
    for (const s of [-0.1, 0.1]) {
      paint.solid(box(0.02, 0.15, 0.15, 3.515, 0.99, z + s), 0x22262a);
      paint.solid(box(0.02, 0.02, 0.1, 3.508, 0.99, z + s), 0xe59a1c, 0.8);
    }
    paint.solid(hose([[4.05, 1.2, z + 0.1], [4.06, 1.6, z + 0.1], [4.2, 1.75, z + 0.1], [4.75, 1.78, z + 0.1]], 0.035, 10, 6), 0xa9adb0);
  }
  // They lie in a bow on the ground: ours where none of the crew stands.
  const way = own ? -1 : 1;
  const [steps, seg] = own ? [64, 7] : detail === 2 ? [24, 5] : [12, 4];
  for (const [dz, out] of [[-0.12 * way, 0.42], [0.12 * way, 0.62]] as const) {
    const path: V3[] = [[3.55, 2.8, z + dz], [3.42, 2, z + dz * 1.5], [3.3, 0.9, z + dz * 2], [3.35 - out * 0.3, 0.25, z + dz * 2.5], [3.45 - out, 0.07, z + way * 0.45 + dz * 3], [3.3 - out * 0.6, 0.07, z + way * 0.95 + dz]];
    paint.ribbed(hose(path, 0.052, steps, seg), 0x9a9da0, seg);
  }
}

/** What the crews wear, by team; and an official in blue. */
const CREWS: readonly Clothes[] = [[0x1a7079, 0x263036, 0x1d4a50], [0x1c3158, 0x1b2438, 0x8b9299], [0x26292e, 0x1f2226, 0xb4bc28], [0x3a4148, 0x1f2839, 0x33393f]];
const OFFICIAL: Clothes = [0x2f62a8, 0x27303c, 0xd8d6cc];
/** The same at the next two boxes, where more of them is seen: suits, two kinds of helmet, armband. */
const SUITS: readonly (readonly [suit: number, legs: number, helmets: readonly [number, number], band: number])[] = [
  [0x153c43, 0x132c31, [0x161d20, 0x11474d], 0x2f9a4a], [0x172744, 0x121b2e, [0x1a2232, 0xb9bec4], 0x2f9a4a], [0x1d2023, 0x16181b, [0xb4bc28, 0x1a1d20], 0xb4bc28], [0x33393f, 0x1c2430, [0x20262b, 0x8f9698], 0x2f9a4a],
];

/** Groups of neighbours: middle along the place and distance from its middle line. */
const GROUPS = [[-5.4, 2.9], [-0.1, 2.75], [4.9, 3]] as const;

/** Two or three stand or crouch close together, turned to each other or to something else. */
function crowd(paint: Paint, x: number, z: number, team: number, detail: Detail, random: () => number): void {
  const count = random() < 0.5 ? 2 : 3;
  for (let k = 0; k < count; k++) {
    const pick = random();
    const pose = pick < 0.15 ? 'crouch' : pick < 0.3 ? 'lean' : pick < 0.65 ? 'arms' : 'stand';
    const official = random() < 0.14;
    const [px, pz, yaw] = [x + (k % 2 ? -0.35 : 0.1) + 0.2 * random(), z + (k - (count - 1) / 2) * 0.6, random() * Math.PI * 2];
    if (z > 2.5 * PLACE || detail === 0) person(paint, px, pz, yaw, official ? OFFICIAL : CREWS[team]!, pose);
    else {
      const [suit, legs, helmets, band] = SUITS[team]!;
      mechanic(paint, px, pz, yaw, official ? OFFICIAL : [suit, legs, helmets[k % 2]!], pose, band);
    }
  }
}

/** One team's place around `z`: our own only gets what does not move. */
function place(paint: Paint, z: number, random: () => number, over: Over): void {
  const own = z === 0;
  const team = teamAt(z);
  const detail: Detail = own || z === PLACE ? 2 : z > 0 && z < 50 ? 1 : 0;
  // Posts with their arms, before the garages.
  for (const [dz, bend, reach] of [[-2.1, 0.7, -0.35], [2.5, -0.6, -0.2]] as const) {
    paint.solid(bar([POST_X, 0.03, z + dz], [POST_X, TRUSS_Y + 0.4, z + dz], 0.06, [4, 5, 9][detail]!), 0xa9adb0);
    if (detail) {
      paint.solid(box(0.3, 0.04, 0.3, POST_X, 0.02, z + dz), 0x74787c);
      paint.spots.push([POST_X, z + dz, 0.3, 0.3]);
    }
    boom(paint, z + dz, 3.02, bend, reach, dz < 0 ? 0xc89a1c : 0x2b5aa8, detail);
    if (!own) boom(paint, z + dz + 0.12, 2.76, -bend * 0.8, reach + 0.5, null, detail);
    else {
      // An arm of ours holds the hose of an air gun, which moves (`crew.ts`).
      const top = airTop(dz > 0);
      paint.solid(bar([3.35, top[1], z + dz], [top[0], top[1] + 0.12, top[2]], 0.04, 7), BLACK);
      paint.solid(cylinderY(0.045, 0.045, 0.16, top[0], top[1] + 0.06, top[2], 10), 0x4d5054);
    }
  }
  const named = over === 'arms';
  if (over === 'wall') { /* There is nothing to hang them on. */ }
  else if (named && !own) for (const dz of [-5, 0, 5]) namedCabinet(paint, z + dz, team);
  else {
    cabinet(paint, z - 5, team, detail);
    if (!own) cabinet(paint, z, null, detail);
    cabinet(paint, z + 5, team, detail);
    if (named) for (const dz of [-5, 5]) cabinetEnds(paint, z + dz, team);
  }
  numberBoard(paint, `board${(team * 2 + (Math.abs(z / PLACE) > 3 ? 1 : 0)) as 0}`, z + 4.9);
  const rig = z + (own ? 0.65 : 0.9);
  tower(paint, rig, own, detail);
  if (own) {
    // The arm that holds our fuel hose.
    const top: V3 = [Math.abs(HOSE_TOP[0]), HOSE_TOP[1], HOSE_TOP[2]];
    paint.solid(bar([3.6, 2.7, rig], [top[0], top[1] + 0.12, top[2]], 0.045, 7), BLACK);
    paint.solid(cylinderY(0.055, 0.055, 0.2, top[0], top[1] + 0.05, top[2], 10), 0xd8a020);
  }
  tyres(paint, 4.05, z - 3.4, 4, detail);
  tyres(paint, 4.05, z + 3.5, 3, detail);
  if (own) return;
  for (const dz of [-1.7, 1.4]) tyres(paint, 2.5, z + dz + 0.3 * random(), 1, detail);
  for (const [dz, x] of detail ? GROUPS : [GROUPS[0], GROUPS[2]]) {
    // The group nearest to us on the way out is seen when the car leaves.
    crowd(paint, x, z + dz + 0.3 * random(), team, z === -PLACE && dz > 0 ? 1 : detail, random);
  }
}

/**
 * The places of the teams, and the trusses over them, as far as `to` along the lane. Without trusses the track has to
 * bring something of its own that ends at `BOARD_ARM` and holds the number boards, one for each team;
 * and the cabinets, which no truss hides there, are in the colours of their teams on all sides.
 */
export function buildWorkplaces(paint: Paint, lamps: Paint, to: number, over: Over = 'trusses'): void {
  const random = mulberry32(91);
  for (let z = -30; z < to - PLACE / 2; z += PLACE) place(paint, z, random, over);
  if (over !== 'trusses') return;
  for (let z = TRUSS_FROM; z < to; z += CROSS) {
    const detail = z > -9 && z < 20 ? 2 : z > 0 && z < 52 ? 1 : 0;
    for (const x of RUNS) truss(paint, [x, TRUSS_Y, z], [x, TRUSS_Y, Math.min(to, z + CROSS)], detail);
    truss(paint, [4.5, TRUSS_Y, z], [RUNS[1] + 0.15, TRUSS_Y, z], detail);
    // Two flat lamps on either run, turned to the middle.
    for (const x of [3.45, -0.8]) {
      for (const dz of detail ? [1.3, 3.7] : [2.5]) {
        if (detail) paint.solid(box(0.34, 0.09, 0.26, x, TRUSS_Y - 0.05, z + dz), 0x2a2c2f);
        lamps.solid(box(0.28, 0.03, 0.2, x, TRUSS_Y - 0.11, z + dz), 0xffffff, 1);
      }
    }
  }
}
