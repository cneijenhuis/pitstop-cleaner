import { BufferGeometry, Float32BufferAttribute } from 'three';
import { FIRST_TURN, LAST_TURN } from '../../../track/nightona.ts';
import { box, prism } from '../../geo.ts';
import { EDGE } from '../../pit/layout.ts';
import { bar } from '../../pit/paint.ts';
import type { Paint, V3 } from '../../pit/paint.ts';
import { strip } from '../../pit/strips.ts';
import type { Sign } from '../../pit/signs.ts';
import { lampBank } from './lights.ts';
import { APART, bankOf, ENTRY_TO, EXIT_TO, highEdge, innerEdge, LANE_FROM, LANE_TO, lowEdge, NAMES, STAND, topOf, WALL, WIDE } from './layout.ts';

/*
 * Across the lane: bright mown grass that runs out to a point at both ends, the banked track with its wall and fence, and
 * behind that all along it the great stand. In the turns the track is a steep wall of asphalt.
 */

const ASPHALT = 0x77746d;
const LINE = 0xf1eee4;
const YELLOW = 0xe6b21e;
const GREENS = [0x4d7a28, 0x5f9133] as const;
const GRASS = 0x587f30;
const CONCRETE = 0xc9c6bd;
const STEEL = 0x858d92;

/** A place across the lane: metres to the side, and height. */
type Across = (z: number) => readonly [x: number, y: number];

/** Lays what `draw` adds around the turns, once towards the south and once towards the north. */
function along(paint: Paint, from: number, to: number, draw: (from: number, to: number) => void): void {
  for (const [bend, a, b] of [[FIRST_TURN, from, Math.min(to, 0)], [LAST_TURN, Math.max(from, 0), to]] as const) {
    if (b - a < 0.01) continue;
    paint.bend = bend;
    draw(a, b);
  }
  paint.bend = null;
}

/** A sheet between two lines along the lane, the first of which is the lower or the nearer one, seen from the lane. */
function sheet(low: Across, high: Across, from: number, to: number, step: number): BufferGeometry {
  const n = Math.max(1, Math.round((to - from) / step));
  const position: number[] = [];
  const index: number[] = [];
  for (let k = 0; k <= n; k++) {
    const z = from + ((to - from) * k) / n;
    const [[a, ya], [b, yb]] = [low(z), high(z)];
    position.push(a, ya, z, b, yb, z);
    if (k) index.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k, 2 * k - 1, 2 * k + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** So far up the banked track, 0 to 1, and so far above it. */
const onTrack = (share: number, above = 0): Across => (z) => [lowEdge(z) - WIDE * share, WIDE * share * bankOf(z) + above];

/** Pictures along the lane between two lines, each `step` long. */
function pictures(paint: Paint, signs: (k: number, z: number) => Sign, low: Across, high: Across, from: number, to: number, step: number, glow: number | readonly [number, number] | undefined, k0 = 0): void {
  const n = Math.max(1, Math.round((to - from) / step));
  for (let k = 0; k < n; k++) {
    const [a, b] = [from + ((to - from) * k) / n, from + ((to - from) * (k + 1)) / n];
    const p = (f: Across, z: number): V3 => [f(z)[0], f(z)[1], z];
    paint.sign(signs(k + k0, a), [p(low, b), p(low, a), p(high, a), p(high, b)], glow);
  }
}

function grass(paint: Paint): void {
  const N = 8;
  const edge = (k: number) => (z: number) => EDGE.wall + ((lowEdge(z) + 1.3 - EDGE.wall) * k) / N;
  along(paint, APART.north, APART.south, (from, to) => {
    for (let k = 0; k < N; k++) paint.solid(strip(edge(k + 1), edge(k), 0.01, from, to, 12), GREENS[k % 2]!);
  });
  // Painted on it, to be read from the lane.
  const y = 0.05;
  const [x, wide, a0, b0] = [-14.5, 8, -49, -19];
  paint.sign('grassWord', [[x, y, b0], [x, y, a0], [x - wide, y, a0], [x - wide, y, b0]]);
  paint.sign('grassWord', [[x, y, 43], [x, y, 11], [x - 9, y, 11], [x - 9, y, 43]]);
  // Inside of the lane, where it runs into the track.
  for (const [a, b] of [[-EXIT_TO, WALL.from], [WALL.to, ENTRY_TO]] as const) {
    along(paint, a, b, (from, to) => paint.solid(strip(innerEdge, (z) => innerEdge(z) + 30, 0.07, from, to, 9), GRASS));
    along(paint, a, b, (from, to) => paint.solid(strip((z) => innerEdge(z) - 0.3, (z) => innerEdge(z) - 0.08, 0.075, Math.max(from, LANE_FROM), Math.min(to, LANE_TO), 9), LINE));
  }
}

/** The name in tall letters on a board on two feet, both ways along the lane: on the grass it is too flat to be read. */
function names(paint: Paint): void {
  for (const { x, z, wide } of NAMES) {
    // Turned to our box.
    const a = Math.atan2(x, z);
    const [ux, uz] = [Math.cos(a), -Math.sin(a)];
    const half = wide / 2;
    const high = wide / 5;
    const quad = (s: number, off: number): [V3, V3, V3, V3] => {
      const at = (e: number, y: number): V3 => [x + e * half * ux + Math.sin(a) * off, y, z + e * half * uz + Math.cos(a) * off];
      return [at(-s, 0.6), at(s, 0.6), at(s, 0.6 + high), at(-s, 0.6 + high)];
    };
    paint.sign('nameBoard', quad(-1, -0.12), 0.6);
    paint.sign('plain', quad(1, 0.12), undefined, 0x14488a);
    for (const e of [-0.7, 0.7]) paint.solid(bar([x + e * half * ux, 0, z + e * half * uz], [x + e * half * ux, 0.6 + high, z + e * half * uz], 0.1, 4), STEEL);
  }
}

function track(paint: Paint): void {
  along(paint, -EXIT_TO, ENTRY_TO, (from, to) => {
    // The flat apron, and the track, darker where the cars run; all in the same steps, so that the lines lie on it.
    paint.solid(sheet((z) => [lowEdge(z) + 1.4, 0.02], onTrack(0), from, to, 7), 0x8a867d);
    const across = [0, 0.2, 0.44, 0.6, 0.72, 1];
    for (let k = 1; k < across.length; k++) paint.solid(sheet(onTrack(across[k - 1]!), onTrack(across[k]!), from, to, 7), [ASPHALT, 0x65625c, ASPHALT, 0x6b6861, ASPHALT][k - 1]!);
    for (const share of [0.005, 0.035]) paint.solid(sheet(onTrack(share, 0.08), onTrack(share + 0.018, 0.08), from, to, 7), YELLOW);
    paint.solid(sheet(onTrack(0.955, 0.08), onTrack(0.97, 0.08), from, to, 7), LINE);
  });
  // The line in chequers.
  for (let k = 0; k < 14; k++) for (const s of [0, 1]) if ((k + s) % 2) paint.solid(sheet(onTrack(k / 14, 0.09), onTrack((k + 1) / 14, 0.09), 20 + s, 21 + s, 1), LINE);
  // Its wall, white and blue, with a fence that leans over the track.
  const wallTop = 1.25;
  along(paint, -EXIT_TO, ENTRY_TO, (from, to) => {
    pictures(paint, (k, z) => (z > APART.north && z < APART.south && k % 3 ? 'plain' : 'blueWall'), onTrack(1), onTrack(1, wallTop), from, to, 12, undefined);
    paint.solid(sheet(onTrack(1, wallTop), (z) => [highEdge(z) - 0.5, topOf(z) + wallTop], from, to, 12), CONCRETE);
    paint.solid(sheet(onTrack(1.002, wallTop - 0.2), onTrack(1.002, wallTop), from, to, 12), 0x1f74bc);
    const n = Math.round((to - from) / 8);
    for (let k = 0; k <= n; k++) {
      const z = from + ((to - from) * k) / n;
      const [x, y] = [highEdge(z) - 0.25, topOf(z) + wallTop];
      paint.solid(bar([x, y, z], [x, y + 3.4, z], 0.07, 3), STEEL);
      paint.solid(bar([x, y + 3.4, z], [x + 1.3, y + 4.5, z], 0.06, 3), STEEL);
    }
    for (const [out, up, r] of [[-0.25, 1.4, 0.03], [-0.25, 2.8, 0.03], [1.05, 4.5, 0.045]] as const) {
      const m = Math.round((to - from) / 14);
      for (let k = 0; k < m; k++) {
        const [a, b] = [from + ((to - from) * k) / m, from + ((to - from) * (k + 1)) / m];
        paint.solid(bar([highEdge(a) + out, topOf(a) + wallTop + up, a], [highEdge(b) + out, topOf(b) + wallTop + up, b], r, 3), STEEL);
      }
    }
  });
}

/** A line of the stand: metres behind the track's wall, and above its foot. */
const behind = ([out, up]: readonly [number, number]): Across => (z) => [highEdge(z) - out, topOf(z) + up];

function stand(paint: Paint, lamps: Paint): void {
  const { from, to, low, deck, high, top } = STAND;
  along(paint, from, to, (a, b) => {
    const k0 = a < 0 ? 0 : 8;
    pictures(paint, () => 'plain', behind([low[0], -3]), behind(low), a, b, 20, undefined);
    pictures(paint, () => 'seatsBright', behind(low), behind(deck), a, b, 20, undefined);
    pictures(paint, () => 'suites', behind(deck), behind([deck[0] + 0.5, high[1]]), a, b, 20, [0.22, 0.3]);
    paint.solid(sheet(behind([deck[0] + 0.5, high[1]]), behind(high), a, b, 20), 0xe9e6dc);
    pictures(paint, (k) => (k % 2 ? 'seatsFlag1' : 'seatsFlag0'), behind(high), behind(top), a, b, 20, undefined, k0);
    // The house on top, as long as the middle of the stand; elsewhere a rail.
    const [pa, pb] = [Math.max(a, -60), Math.min(b, 120)];
    if (pb > pa) {
      pictures(paint, () => 'press', behind([top[0], top[1]]), behind([top[0], top[1] + 4.6]), pa, pb, 40, 0.12);
      paint.solid(sheet(behind([top[0] - 1.4, top[1] + 4.7]), behind([top[0] + 7, top[1] + 5.2]), pa, pb, 30), 0xf1eee6);
    }
    pictures(paint, () => 'plain', behind([top[0], top[1] - 0.2]), behind([top[0], top[1] + 1]), a, b, 20, undefined);
    // Its back.
    paint.solid(sheet(behind([top[0] + 7, top[1] + 4.6]), behind([top[0] + 7, -14]), a, b, 40), 0xb8bcbc);
  });
  // Between the parts white towers with moving stairs behind glass, and the lamps along the top.
  along(paint, from, to, (a, b) => {
    for (const z of [-98, -40, 24, 88, 152]) {
      if (z < a || z >= b) continue;
      const [x, y] = [highEdge(z), topOf(z)];
      const outline: [number, number][] = [[x - deck[0] + 1, y], [x - deck[0] + 1, y + high[1] + 1.4], [x - top[0], y + top[1] + 8], [x - top[0] - 6, y + top[1] + 8], [x - top[0] - 6, y]];
      paint.solid(prism(outline, 'z', z - 3.4, z + 3.4), 0xeae7de);
      const [front, up] = [x - deck[0] + 1.05, y + deck[1]];
      paint.sign('plain', [[front, y + 1, z + 2.6], [front, y + 1, z - 2.6], [front, up + 5.4, z - 2.6], [front, up + 5.4, z + 2.6]], 0.16, 0x3f6f88);
      paint.sign('plain', [[front + 0.03, up + 2, z + 3.4], [front + 0.03, up + 2, z - 3.4], [front + 0.03, up + 3.6, z - 3.4], [front + 0.03, up + 3.6, z + 3.4]], 0.16, 0xe8a21c);
    }
  });
  along(paint, from + 8, to, (a, b) => {
    lamps.bend = paint.bend;
    for (let z = Math.ceil(a / 26) * 26; z < b; z += 26) {
      const [x, y] = [highEdge(z) - top[0] - 1, topOf(z) + top[1]];
      for (const s of [-2.4, 2.4]) paint.solid(bar([x, y - 1, z + s], [x, y + 13, z + s], 0.22, 4), 0xdfe2e0);
      lampBank(paint, lamps, [[x + 0.4, y + 9.2, z + 4.6], [x + 0.4, y + 9.2, z - 4.6], [x + 0.9, y + 13.8, z - 4.6], [x + 0.9, y + 13.8, z + 4.6]]);
    }
  });
  lamps.bend = null;
  // Both ends.
  for (const [z, bend] of [[from, FIRST_TURN], [to, LAST_TURN]] as const) {
    paint.bend = bend;
    const [x, y] = [highEdge(z), topOf(z)];
    paint.solid(prism([[x - low[0], y - 4], [x - low[0], y + low[1]], [x - deck[0], y + deck[1]], [x - deck[0], y + high[1]], [x - top[0], y + top[1]], [x - top[0] - 7, y + top[1]], [x - top[0] - 7, y - 12]], 'z', z - 0.3, z + 0.3), 0xc4c6c2);
  }
  paint.bend = null;
}

/** Masts with lamps on the inside of the turns, and bright boards above their walls. */
function turns(paint: Paint, lamps: Paint): void {
  for (const [bend, places] of [[FIRST_TURN, [-116, -146, -178, -212, -244]], [LAST_TURN, [172, 204, 238, 274, 308]]] as const) {
    paint.bend = lamps.bend = bend;
    for (const z of places) {
      const x = innerEdge(z) + 7;
      paint.solid(bar([x, 0, z], [x, 21, z], 0.2, 4), 0xdfe2e0);
      // Towards our box.
      const [l, r] = z > 0 ? [x + 2.6, x - 2.6] : [x - 2.6, x + 2.6];
      const at = z - Math.sign(z) * 0.5;
      lampBank(paint, lamps, [[l, 19.2, at], [r, 19.2, at], [r, 22.2, at], [l, 22.2, at]]);
      paint.solid(box(5.4, 2.8, 0.4, x, 20.7, z), STEEL);
    }
  }
  paint.bend = lamps.bend = null;
}

export function buildTrackSide(paint: Paint, lamps: Paint): void {
  paint.lamps = false;
  // Masts all around light it at night as if it were day.
  paint.night = 0.85;
  grass(paint);
  names(paint);
  track(paint);
  paint.night = 0.8;
  stand(paint, lamps);
  turns(paint, lamps);
  paint.night = 0;
  paint.lamps = true;
}
