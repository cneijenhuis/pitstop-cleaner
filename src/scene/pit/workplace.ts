import { mulberry32 } from '../../dirt/random.ts';
import { HOSE_TOP } from '../crew.ts';
import { box, cylinderY } from '../geo.ts';
import { teamAt } from './garages.ts';
import { LANE_TO, PLACE } from './layout.ts';
import { bar, bow, disc, hose, openCone, person } from './paint.ts';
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
const SILVER = 0xc4c4be;
const BLACK = 0x17181a;
const TYRE = 0x1b1c1e;

/** A truss between two points at the same height, along x or z. The further away, the coarser and stouter. */
function truss(paint: Paint, a: V3, b: V3, detail: 0 | 1 | 2): void {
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
function boom(paint: Paint, z: number, y: number, bend: number, reach: number, cable: number | null, fine: boolean): void {
  const [post, joint, tip]: V3[] = [[3.35, y, z], [1.75, y, z + bend], [reach, y + 0.04, z + bend * 0.3]];
  paint.solid(bar(post!, joint!, 0.045, fine ? 7 : 4), BLACK);
  paint.solid(bar([joint![0], y + 0.11, joint![2]], [tip![0], tip![1] + 0.08, tip![2]], 0.036, fine ? 7 : 4), BLACK);
  paint.solid(box(0.13, 0.24, 0.13, joint![0], y + 0.05, joint![2]), 0x4d5054);
  if (!fine) return;
  const hang: V3 = [tip![0] + 0.75, y + 0.05, tip![2] + bend * 0.2];
  paint.solid(hose([...bow([tip![0] - 0.02, tip![1], tip![2]], hang, 0.42), ...bow(hang, [joint![0], y, joint![2]], 0.16).slice(1)], 0.017, 22, 5), BLACK);
  if (cable !== null) paint.solid(hose(bow([3.4, y - 0.05, z], [joint![0], y + 0.05, joint![2]], 0.24), 0.011, 10, 4), cable);
}

/** Tyres on top of each other; the uppermost with its rim and a ring of lettering. */
function tyres(paint: Paint, x: number, z: number, count: number): void {
  paint.spots.push([x, z, 0.55, 0.55]);
  for (let k = 0; k < count; k++) {
    const y = 0.015 + k * 0.3;
    const at = x + 0.02 * (k % 2);
    paint.solid(bar([at, y + 0.04, z], [at, y + 0.25, z], 0.33, 14), TYRE);
    // Rounded shoulders: they catch the light from above.
    for (const [r0, y0, r1, y1] of [[0.29, y, 0.33, y + 0.04], [0.33, y + 0.25, 0.285, y + 0.29]] as const) {
      paint.solid(openCone(r1, r0, y1 - y0, at, (y0 + y1) / 2, z, 14), 0x232527);
    }
    if (k < count - 1) continue;
    for (const [r, up, hex] of [[0.29, 0, 0x26282a], [0.262, 0.004, 0xb9952a], [0.243, 0.008, TYRE], [0.2, 0.012, 0x3a3d40]] as const) paint.solid(disc(r, at, y + 0.288 + up, z, 14), hex);
  }
}

/** What the crews wear, by team; and an official in blue. */
const CREWS: readonly Clothes[] = [[0x1a7079, 0x263036, 0xd8d6cc], [0x23407a, 0x1b2b4e, 0xd9dde2], [0x31353b, 0x24272b, 0xc4cc2c], [0x8f979e, 0x2a3e6c, 0xd8d6cc]];
const OFFICIAL: Clothes = [0x2f62a8, 0xb9b7ae, 0xd8d6cc];

/** One team's place around `z`: our own only gets what does not move. */
function place(paint: Paint, z: number, random: () => number): void {
  const own = z === 0;
  const team = teamAt(z);
  const far = Math.abs(z) > 32;
  // Posts with their arms, before the garages.
  for (const [dz, bend, reach] of [[-2.1, 0.7, -0.35], [2.5, -0.6, -0.2]] as const) {
    paint.solid(bar([3.4, 1.35, z + dz], [3.4, TRUSS_Y + 0.4, z + dz], 0.06, far ? 5 : 9), 0xa9adb0);
    boom(paint, z + dz, 3.02, bend, reach, dz < 0 ? 0xc89a1c : 0x2b5aa8, !far);
    boom(paint, z + dz + 0.12, 2.76, -bend * 0.8, reach + 0.5, null, !far);
  }
  // Cabinets hanging at the pillars, in the team's colours or plain metal.
  for (const [dz, plain] of [[-5, false], [0, true], [5, false]] as const) {
    if (own && dz === 0) continue;
    paint.solid(box(0.5, 1.05, 1.5, 4.15, 2.72, z + dz), plain ? 0x9a9da0 : [0x0f7d86, 0x1b3b74, 0x2b3037, 0xcfd3d3][team]!);
    if (!plain && !far) paint.sign(`team${team}` as Sign, [[3.89, 2.55, z + dz - 0.62], [3.89, 2.55, z + dz + 0.62], [3.89, 2.9, z + dz + 0.62], [3.89, 2.9, z + dz - 0.62]], 0.8, 0xffffff, [0.28, 1, 0.12, 0.88]);
  }
  numberBoard(paint, `board${(team * 2 + (Math.abs(z / PLACE) > 3 ? 1 : 0)) as 0}`, z + 4.9);
  // The tower for the fuel, with thick grey hoses.
  const rig = own ? 1.15 : 0.9;
  paint.spots.push([3.85, z + rig, 0.62, 0.62]);
  paint.solid(box(0.62, 1.15, 0.62, 3.85, 0.62, z + rig), own ? 0x0f7d86 : 0x8d9194);
  paint.solid(bar([3.6, 1.1, z + rig], [3.6, 3.3, z + rig], 0.07, 7), 0xb4b8ba);
  if (!far) {
    for (const [dz, out] of [[-0.12, 0.42], [0.12, 0.62]] as const) {
      const path: V3[] = [[3.55, 2.8, z + rig + dz], [3.42, 2, z + rig + dz * 1.5], [3.3, 0.9, z + rig + dz * 2], [3.35 - out * 0.3, 0.25, z + rig + dz * 3], [3.45 - out, 0.07, z + rig + 0.3 + dz * 4], [3.3 - out * 0.6, 0.07, z + rig + 0.95 + dz]];
      paint.ribbed(hose(path, 0.052, own ? 84 : 24, own ? 8 : 5), 0x9a9da0, own ? 8 : 5);
    }
  }
  if (own) {
    // The arm that holds our fuel hose.
    const top: V3 = [Math.abs(HOSE_TOP[0]), HOSE_TOP[1], HOSE_TOP[2]];
    paint.solid(bar([3.6, 2.7, z + rig], [top[0], top[1] + 0.12, top[2]], 0.045, 7), BLACK);
    paint.solid(cylinderY(0.055, 0.055, 0.2, top[0], top[1] + 0.05, top[2], 10), 0xd8a020);
  }
  tyres(paint, 4.05, z - 3.4, 4);
  tyres(paint, 4.05, z + 3.5, 3);
  if (own) return;
  for (const dz of [-1.7, 1.4]) tyres(paint, 2.5, z + dz + 0.3 * random(), 1);
  // Some wait at the garage, one or two are busy with wheels.
  const people = far ? 3 : 5;
  for (let k = 0; k < people; k++) {
    const pose = k === 1 ? 'crouch' : k % 2 ? 'arms' : 'stand';
    person(paint, k === 1 ? 2 : 2.4 + 1.2 * random(), z - 3.2 + (6.4 * (k + 0.6 * random())) / people, -Math.PI / 2 + (random() - 0.5) * 1.8, k === 3 ? OFFICIAL : CREWS[team]!, pose);
  }
}

export function buildWorkplaces(paint: Paint, lamps: Paint): void {
  const random = mulberry32(91);
  for (let z = -30; z <= 90; z += PLACE) place(paint, z, random);
  for (let z = TRUSS_FROM; z < LANE_TO; z += CROSS) {
    const detail = z > -12 && z < 26 ? 2 : z < 58 && z > -22 ? 1 : 0;
    for (const x of RUNS) truss(paint, [x, TRUSS_Y, z], [x, TRUSS_Y, Math.min(LANE_TO, z + CROSS)], detail);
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
