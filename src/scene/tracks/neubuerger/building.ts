import { CylinderGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { box, prism } from '../../geo.ts';
import { furnish, towardsLane } from '../../pit/furniture.ts';
import { PLACE, teamAt } from '../../pit/layout.ts';
import { bar, hose } from '../../pit/paint.ts';
import type { Paint, V3 } from '../../pit/paint.ts';
import type { Sign } from '../../pit/signs.ts';
import { BOARD_ARM } from '../../pit/workplace.ts';
import { BRIDGE, GARAGES_FROM, GARAGES_TO, STAND, TOWERS } from './layout.ts';

/*
 * The pit building of the Neubürgerring: white piers and doors, over each door a lit panel, over that a bay of green glass
 * that stands out over the paving, with the number of the box below it, or a balcony; and along it all a white band with
 * boards. A round tower of glass at either end, and the white bridge from the building to the stand.
 */

const FRONT = 4.6;
const BAY = 5;
/** Front of the glass bays, the edges of their sill, their glass and the band above. */
const OUT = 3.3;
const SILL = 3.98;
const GLASS = 4.5;
const BAND = 6.75;
const ROOF = 8.3;

const WHITE = 0xe9edee;
const GREY = 0xb4babd;
const STEEL = 0x8b9296;
const GREEN = 0x17403a;
const FLOOR = 0x8b8f91;
/** A line of light under the bays, and rooms that are lit blue. */
const BLUE_LIGHT = 0x3a86ff;

const isBalcony = (k: number) => k % 4 === 3;

function garage(paint: Paint, lamps: Paint, z: number): void {
  const team = teamAt(z + BAY / 2);
  const near = z > -20 && z < 45;
  const kind = ((Math.round(z / BAY) % 3) + 3) % 3;
  const [from, to] = [z + 0.35, z + BAY - 0.35];
  const middle = z + BAY / 2;
  paint.solid(box(0.7, 3.9, 0.7, FRONT + 0.36, 1.95, z), WHITE);
  if (z < 60) paint.spots.push([FRONT + 0.2, z, 0.75, 0.75]);
  // The lit panel, and the wall above it.
  paint.sign(`panel${team}` as Sign, towardsLane(from, to, [4.64, 2.46], [4.6, 3.36]), [1.2, 1.5]);
  paint.solid(box(0.3, 0.6, BAY - 0.6, 4.86, 3.66, middle), WHITE);
  if (kind === 1 && team !== 0) {
    paint.sign('door2', towardsLane(from, to, [4.8, 0], [4.8, 2.5]));
    return;
  }
  // The door is not quite up: its lowest part hangs into the opening.
  const down = 0.5 + 0.12 * ((Math.round(z / BAY) * 7) % 3);
  paint.sign('door2', towardsLane(from, to, [4.8, 2.5 - down], [4.8, 2.5]), undefined, 0xffffff, [0, 1, 0, down / 2.5]);
  const back = (['bench', `room${team}`, 'racks'] as const)[kind]! as Sign;
  if (!near) {
    paint.sign(back, towardsLane(from, to, [5.2, 0], [5.2, 2.5]), 0.5);
    return;
  }
  paint.sign(back, towardsLane(from, to, [8, 0], [8, 2.9]), [0.4, 0.62]);
  for (const [at, facing] of [[from, 1], [to, -1]] as const) paint.solid(box(2.8, 3, 0.06, 6.62, 1.5, at - facing * 0.03), 0xb9bec0, 0.45);
  paint.sign('bench', [[5.22, 0.02, from + 0.01], [8, 0.02, from + 0.01], [8, 2.9, from + 0.01], [5.22, 2.9, from + 0.01]], [0.36, 0.55]);
  paint.solid(box(3.5, 0.02, to - from, 6.35, 0.01, middle), FLOOR, 0.42);
  paint.sheen(6.2, 0.025, middle, 1.4, 1.95, 0xd6dadb, FLOOR, 0.42);
  if (team === 0) furnish(paint, kind, middle);
  paint.solid(box(3.5, 0.06, to - from, 6.35, 2.95, middle), 0x2a2c2e, 0.8);
  lamps.solid(box(0.2, 0.05, 3.4, 6.2, 2.88, middle), 0xeef4ff, 0.85);
}

/** The number of a box, in figures 0.46 m high on the sill, for who comes along the lane. */
function figures(paint: Paint, no: number, z: number): void {
  const text = String(no);
  [...text].forEach((c, i) => {
    const at = z + (i - (text.length - 1) / 2) * 0.38;
    const d = Number(c);
    paint.sign('digits', towardsLane(at - 0.21, at + 0.21, [OUT - 0.012, SILL + 0.02], [OUT - 0.012, SILL + 0.5]), 0.6, 0xffffff, [d / 10, (d + 1) / 10, 0, 1]);
  });
}

function upperFloor(paint: Paint, lamps: Paint, z: number, k: number): void {
  const end = z + BAY;
  const middle = z + BAY / 2;
  const near = z > -30 && z < 50;
  const part = [(k % 4) / 4, (k % 4) / 4 + 0.25, 0, 1] as const;
  if (isBalcony(k)) {
    paint.sign('louvre', towardsLane(z, end, [FRONT + 0.3, SILL + 0.1], [FRONT + 0.3, BAND]), 0.1);
    paint.solid(box(FRONT + 0.4 - OUT, 0.16, BAY, (FRONT + 0.4 + OUT) / 2, SILL + 0.02, middle), GREY);
    // A railing of thin bars, and somebody at it.
    for (let r = 0; r < (near ? 6 : 3); r++) paint.solid(bar([OUT + 0.05, SILL + 0.2 + r * (near ? 0.18 : 0.45), z], [OUT + 0.05, SILL + 0.2 + r * (near ? 0.18 : 0.45), end], near ? 0.016 : 0.03, 3), STEEL);
    for (let r = 0; r <= (near ? 4 : 2); r++) paint.solid(bar([OUT + 0.05, SILL, z + (r * BAY) / (near ? 4 : 2)], [OUT + 0.05, SILL + 1.12, z + (r * BAY) / (near ? 4 : 2)], 0.025, 3), STEEL);
    for (const dz of near ? [1.3, 1.95, 3.7] : [2]) {
      paint.solid(box(0.3, 0.72, 0.44, OUT + 0.42, SILL + 1.2, z + dz), [0x2f5a8a, 0x23282e, 0x8a9298][Math.round(dz) % 3]!);
      paint.solid(box(0.22, 0.24, 0.2, OUT + 0.4, SILL + 1.7, z + dz), 0x9a7a62);
    }
  } else {
    // A few rooms are lit blue; the others only mirror, and are dark at night.
    const lit = k % 5 === 1 || k % 7 === 4;
    // No lamp of the lane shines into them.
    paint.lamps = false;
    paint.sign(lit ? 'litRooms' : 'glass', towardsLane(z, end, [OUT, GLASS], [OUT, BAND]), lit ? 1.1 : 0.025, 0xffffff, part);
    paint.lamps = true;
    paint.solid(prism([[OUT, SILL], [OUT, GLASS], [FRONT + 0.2, GLASS], [FRONT + 0.2, 3.72]], 'z', z, end), GREEN);
    if (z > -20 && z < 65) figures(paint, 30 - k, middle);
    // A white frame between two bays.
    paint.solid(box(0.24, BAND - SILL, 0.16, OUT, (BAND + SILL) / 2, z), WHITE);
    // The sides of a bay beside a balcony.
    for (const [at, s] of [[z, -1], [end, 1]] as const) {
      if (!isBalcony(k + s)) continue;
      const [a, b] = s > 0 ? [OUT, FRONT + 0.3] : [FRONT + 0.3, OUT];
      paint.sign('glass', [[a, GLASS, at], [b, GLASS, at], [b, BAND, at], [a, BAND, at]], 0.03, 0xffffff, [0, 0.07, 0, 1]);
    }
    lamps.solid(box(0.05, 0.05, BAY - 0.3, OUT + 0.05, SILL - 0.04, middle), BLUE_LIGHT, 0.9);
  }
  // The lamps are below: at night the band is dark.
  paint.lamps = false;
  paint.night = 0.035;
  paint.sign('boards', towardsLane(z, end, [OUT - 0.05, BAND], [OUT - 0.05, ROOF]), 0.06, 0xffffff, part);
  paint.lamps = true;
  paint.night = 0;
  paint.solid(box(FRONT + 0.3 - OUT, 0.08, BAY, (FRONT + 0.3 + OUT) / 2, BAND, middle), WHITE);
  paint.solid(prism([[OUT - 0.18, ROOF], [OUT - 0.18, ROOF + 0.16], [13, ROOF + 0.8], [13, ROOF]], 'z', z, end), GREY);
}

/** A flat lamp on an arm at every pier, low over the paving. */
function lamp(paint: Paint, lamps: Paint, z: number): void {
  const near = z > -12 && z < 26;
  const [x, y] = [3.45, 3.3];
  paint.solid(bar([FRONT, y + 0.2, z], [x - 0.2, y + 0.1, z], 0.03, near ? 5 : 3), STEEL);
  if (near) paint.solid(box(0.5, 0.1, 0.36, x, y, z), 0x3a4044);
  lamps.solid(box(0.42, 0.03, 0.28, x, y - 0.06, z), 0xffffff, 1);
  // And a coloured one on the pier, another at each box.
  lamps.solid(box(0.08, 0.3, 0.16, FRONT - 0.03, 3.6, z), [0x3a86ff, 0x5affb4, 0xffb03a][(((z / BAY) % 3) + 3) % 3]!, 0.9);
}

/** The thin arm that holds a team's board, on a rope from the band above. */
function arm(paint: Paint, z: number): void {
  const { x, y } = BOARD_ARM;
  const seg = z > -12 && z < 26 ? 6 : 3;
  paint.solid(bar([FRONT + 0.1, y, z], [x, y, z], 0.035, seg), STEEL);
  paint.solid(bar([OUT, BAND + 0.1, z], [0.3, y, z], 0.014, 3), STEEL);
}

type Tower = { readonly x: number; readonly z: number; readonly r: number };
const FACES = 14;
/** Glass around a round floor. */
function round(paint: Paint, { x, z }: Tower, r: number, y0: number, y1: number, glow: number, sign: Sign = 'ringGlass', hex = 0xffffff): void {
  paint.lamps = false;
  const at = (k: number, y: number): V3 => {
    const a = (k / FACES) * Math.PI * 2;
    return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
  };
  for (let k = 0; k < FACES; k++) {
    const lit = sign === 'ringGlass' && (k * 5 + Math.round(y0)) % 7 < 4;
    paint.sign(lit ? 'litRooms' : sign, [at(k + 1, y0), at(k, y0), at(k, y1), at(k + 1, y1)], sign === 'plain' ? undefined : lit ? glow : 0.025, hex, lit ? [0.25 * (k % 4), 0.25 * (k % 4) + 0.25, 0, 1] : undefined);
  }
  paint.lamps = true;
}
const plate = ({ x, z }: Tower, r: number, y: number, thick: number): BufferGeometry => new CylinderGeometry(r, r, thick, 2 * FACES, 1).translate(x, y, z);

/** Round floors of glass between white slabs, on a narrower foot; the last one set back. */
function tower(paint: Paint, lamps: Paint, place: Tower, foot: number, floors: number): void {
  const { x, z, r } = place;
  const base = { x: x + 4, z, r: r - 4 };
  round(paint, base, r - 3.6, 0, foot, 0.2, 'plain', WHITE);
  let y = foot;
  for (let k = 0; k < floors; k++) {
    const top = k === floors - 1;
    const [wide, high] = [top ? r - 2.6 : r, top ? 2.5 : 3.1];
    paint.night = 0.3;
    paint.solid(plate(place, wide + 0.55, y, 0.45), WHITE);
    paint.night = 0;
    round(paint, place, wide, y + 0.2, y + high, 1.1);
    // A rail around each.
    if (!top) round(paint, place, wide + 0.5, y + 1.12, y + 1.2, 0, 'plain', STEEL);
    y += high;
    if (top) paint.solid(plate(place, wide + 0.7, y, 0.4), WHITE);
    else paint.solid(plate(place, wide + 0.1, y - 0.15, 0.3), 0x31484a);
  }
  for (const [dx, dz, h] of [[1, 0, 7], [-1.6, 1.4, 4.5], [2.4, -2, 3.6]] as const) paint.solid(bar([x + dx, y, z + dz], [x + dx, y + h, z + dz], 0.09, 3), GREY);
  // Blue light below its lowest floor.
  for (let k = 0; k < FACES; k++) {
    const a = ((k + 0.5) / FACES) * Math.PI * 2;
    lamps.solid(box(0.5, 0.07, 0.5, x + (r - 0.3) * Math.cos(a), foot - 0.27, z + (r - 0.3) * Math.sin(a)), BLUE_LIGHT, 0.9);
  }
}

/** The bridge: a white banner on either side, hung on ropes from a mast on the pit wall. */
function bridge(paint: Paint): void {
  const [x0, x1] = [OUT + 0.4, STAND.front - 1];
  const [y0, y1] = [5.7, 7.7];
  for (const s of [1, -1] as const) {
    const at = BRIDGE + s * 1.2;
    const [l, r] = s > 0 ? [x1, x0] : [x0, x1];
    paint.sign('banner2', [[l, y0, at], [r, y0, at], [r, y1, at], [l, y1, at]], 1.05);
  }
  paint.solid(box(x0 - x1, 0.1, 2.4, (x0 + x1) / 2, y0, BRIDGE), GREY, 0.08);
  paint.solid(box(x0 - x1, 0.1, 2.5, (x0 + x1) / 2, y1, BRIDGE), WHITE);
  const mast = -14.5;
  paint.solid(bar([mast, 0, BRIDGE], [mast, 13.5, BRIDGE], 0.22, 6), 0x5b7f9e);
  for (const dx of [-13, -8, -3.5, 3.5, 8, 14]) paint.solid(bar([mast, 13.2, BRIDGE], [mast + dx, y1, BRIDGE], 0.035, 3), STEEL);
  paint.solid(box(0.6, y0, 1.6, x1 + 0.3, y0 / 2, BRIDGE), GREY);
}

/** Pumps between the doors, a few boxes away: each with a hose that hangs from a hook over it. */
function pumps(paint: Paint, lamps: Paint): void {
  for (const z of [-19.6, 35.4, 39.4, 50.6]) {
    const x = 4.05;
    const near = z < 45 && z > 0;
    paint.solid(box(0.44, 1.8, 0.8, x, 0.95, z), WHITE);
    paint.sign('pump', towardsLane(z - 0.4, z + 0.4, [x - 0.23, 0.05], [x - 0.23, 1.85]), 0.55);
    paint.spots.push([x, z, 0.5, 0.65]);
    for (const s of [-1, 1]) {
      paint.solid(bar([x, 1.8, z + 0.25 * s], [x - 0.1, 2.35, z + 0.25 * s], 0.03, 4), STEEL);
      paint.solid(hose([[x - 0.1, 2.35, z + 0.25 * s], [x - 0.36, 2.3, z + 0.3 * s], [x - 0.42, 1.3, z + 0.34 * s], [x - 0.3, 0.55, z + 0.3 * s], [x - 0.26, 0.95, z + 0.2 * s]], 0.028, near ? 12 : 7, near ? 5 : 3), 0x17191b);
    }
    lamps.solid(box(0.1, 0.06, 0.6, x - 0.2, 1.92, z), 0x5affb4, 0.9);
  }
}

export function buildBuilding(paint: Paint, lamps: Paint): void {
  for (let z = GARAGES_FROM, k = 0; z < GARAGES_TO - 1; z += BAY, k++) {
    garage(paint, lamps, z);
    upperFloor(paint, lamps, z, k);
  }
  for (let z = GARAGES_FROM; z <= GARAGES_TO; z += BAY) lamp(paint, lamps, z);
  for (let z = BOARD_ARM.z - 2 * PLACE; z < 90; z += PLACE) arm(paint, z);
  // Its ends.
  for (const [z, s] of [[GARAGES_FROM, -1], [GARAGES_TO, 1]] as const) paint.solid(box(8.6, ROOF, 0.3, 8.9, ROOF / 2, z + 0.15 * s), WHITE);
  tower(paint, lamps, TOWERS.south, 5.4, 7);
  tower(paint, lamps, TOWERS.north, 3.8, 4);
  bridge(paint);
  pumps(paint, lamps);
}
