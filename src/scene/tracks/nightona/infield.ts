import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { mulberry32 } from '../../../dirt/random.ts';
import { box, prism } from '../../geo.ts';
import { Grove, land } from '../../pit/country.ts';
import { bar } from '../../pit/paint.ts';
import type { Paint, V3 } from '../../pit/paint.ts';
import { fence, ringOf, tent } from '../../pit/strips.ts';
import type { Sign } from '../../pit/signs.ts';
import { around } from '../../../round/bends.ts';
import { FIRST_TURN, LAST_TURN } from '../../../track/nightona.ts';
import { lampBank } from './lights.ts';
import { ENTRY_TO, EXIT_TO, highEdge, HOUSE, lowEdge, PYLON, WALL, WHEEL } from './layout.ts';

/*
 * Behind the canopies, inside the oval: palms, the tall board with the order of the race, a house of dark glass, rows of
 * low garages, lorries and tents, a big wheel; and the flat land around it all under a wide sky.
 */

const COUNTRY = 288;
const COLOURS = [new Color(0x66803c), new Color(0xa39a72), new Color(0x4d6b34)] as const;
const WHITE = 0xefece4;
const STEEL = 0x9ba1a4;

/** Tall masts in the infield, with their lamps: middle of each. */
export const LIGHTS: readonly V3[] = [[15.5, 23, 34], [15.5, 23, 100], [17, 23, -34]];

/** Leaves of palms, which become one piece. */
class Palms {
  private readonly position: number[] = [];
  private readonly colour: number[] = [];
  constructor(private readonly paint: Paint, private readonly random: () => number) {}

  plant(x: number, z: number, high: number): void {
    const { random, position } = this;
    const [tx, tz] = [x + (random() - 0.5) * 0.9, z + (random() - 0.5) * 0.9];
    const near = Math.hypot(x, z) < 90;
    this.paint.solid(bar([x, -0.2, z], [tx, high, tz], 0.17, near ? 5 : 3), 0x8d7f68);
    const n = near ? 14 : 9;
    const c = new Color();
    const turn = random() * 6;
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * Math.PI * 2;
      const long = (2.9 + 0.8 * random()) * (high / 9) ** 0.5;
      const up = [1.05, 0.3, 0.7][k % 3]!;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const at = (out: number, y: number, side: number) => [tx + dx * out * long - dz * side, high + y * long * 0.5, tz + dz * out * long + dx * side] as const;
      const w = near ? 0.27 : 0.36;
      const [root, l, r, tip] = [at(0, 0, 0), at(0.55, up, w), at(0.55, up, -w), at(1, up - 1.25, 0)];
      c.setHex([0x436b2a, 0x52792f, 0x385b26][k % 3]!);
      // Seen from above and from below: only one of them is kept for the player.
      for (const [p, q, s] of [[root, l, r], [l, tip, r], [root, r, l], [l, r, tip]] as const) {
        position.push(...p, ...q, ...s);
        for (let i = 0; i < 3; i++) this.colour.push(c.r, c.g, c.b);
      }
    }
  }

  done(): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    g.computeVertexNormals();
    // Leaves let light through: they are lit from above on both sides.
    const normal = g.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) normal.setY(i, Math.abs(normal.getY(i)) + 0.25);
    this.paint.solid(g, 0xffffff);
    g.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
  }
}

/** The four sides of an upright block, `front` on the two that are seen from the lane. */
function block(paint: Paint, sign: Sign, [x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], [y0, y1]: readonly [number, number], glow?: number): void {
  paint.sign(sign, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], glow);
  paint.sign(sign, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], glow);
  paint.sign(sign, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], glow);
  paint.sign(sign, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], glow);
}

function pylon(paint: Paint): void {
  const { x, z, high } = PYLON;
  const [half, foot] = [3, 9.5];
  for (const a of [-1, 1]) for (const b of [-1, 1]) paint.solid(bar([x + a * 2.6, 0, z + b * 2.6], [x + a * 2.6, foot, z + b * 2.6], 0.32, 4), WHITE);
  block(paint, 'pylon', [x - half, x + half], [z - half, z + half], [foot, high], 0.85);
  for (const y of [foot - 0.3, high + 0.4]) paint.solid(box(6.6, 0.8, 6.6, x, y, z), WHITE);
  block(paint, 'bigScreen', [x - 3.2, x + 3.2], [z - 3.2, z + 3.2], [high + 0.8, high + 4.4], 0.7);
}

/** A screen on a scaffold, seen from one side. */
function screen(paint: Paint, x: number, z: number, wide: number, face: 1 | -1): void {
  const [y0, y1] = [5.2, 5.2 + wide * 0.56];
  const [l, r] = face > 0 ? [x - wide / 2, x + wide / 2] : [x + wide / 2, x - wide / 2];
  const at = z + 0.31 * face;
  paint.sign('bigScreen', [[l, y0, at], [r, y0, at], [r, y1, at], [l, y1, at]], 0.85);
  paint.solid(box(wide + 0.4, y1 - y0 + 0.4, 0.6, x, (y0 + y1) / 2, z), 0x23272b);
  for (const s of [-1, 0, 1]) paint.solid(bar([x + (s * wide) / 2.2, 0, z], [x + (s * wide) / 2.2, y0, z], 0.12, 4), STEEL);
  for (const s of [-1, 1]) paint.solid(bar([x + (s * wide) / 2.2, 0, z], [x, y0, z], 0.07, 3), STEEL);
}

function houses(paint: Paint, lamps: Paint): void {
  const { x, from, to, high } = HOUSE;
  block(paint, 'darkHouse', [x, x + 20], [from, to], [0, high], 0.24);
  paint.solid(box(21.4, 0.6, to - from + 1.4, x + 10, high + 0.3, (from + to) / 2), WHITE);
  // Its roof is a terrace with a white sail.
  paint.solid(prism([[x + 1, high + 3.2], [x + 1, high + 3.5], [x + 14, high + 5], [x + 14, high + 4.7]], 'z', from + 6, to - 8), 0xf4f1e8);
  for (const z of [from + 7, (from + to) / 2, to - 9]) paint.solid(bar([x + 1.4, high, z], [x + 1.4, high + 3.4, z], 0.12, 4), WHITE);
  lamps.solid(box(0.2, 0.25, to - from + 1.4, x - 0.75, high - 0.1, (from + to) / 2), 0x4aa0ff, 0.9);
  // Garages in long rows.
  for (const [a, z0, z1, h] of [[21, -62, 26, 4.8], [40, -76, 20, 5.4], [30, -150, -92, 5]] as const) {
    for (let z = z0; z < z1 - 1; z += (z1 - z0) / 2) block(paint, 'sheds', [a, a + 11], [z, z + (z1 - z0) / 2], [0, h], 0.1);
    paint.solid(prism([[a - 0.8, h], [a + 11.8, h], [a + 5.5, h + 1.7]], 'z', z0 - 0.8, z1 + 0.8), 0xd8d5cb);
  }
  for (const [k, [px, pz]] of ([[15, 8], [15.4, -9], [15, -24], [15.6, -46], [16, -84], [20, -108], [15.4, 58], [16, 82], [20, 128], [28, 140]] as const).entries()) {
    const [w, l] = [2.7, 13];
    const u = (k % 4) / 4;
    const quad: [V3, V3, V3, V3] = [[px - w / 2, 0.9, pz - l / 2], [px - w / 2, 0.9, pz + l / 2], [px - w / 2, 4, pz + l / 2], [px - w / 2, 4, pz - l / 2]];
    paint.solid(box(w - 0.04, 3.1, l, px, 2.45, pz), [0x1f5f9f, WHITE, 0x2c3238, 0xe0a030][k % 4]!);
    paint.sign('lorry', quad, undefined, 0xffffff, [u, u + 0.25, 0, 1]);
    paint.solid(box(w - 0.3, 0.8, l - 1, px, 0.5, pz), 0x22262a);
  }
  for (const [px, pz] of [[13.8, -74], [24, -84], [21, 30], [13.8, 118], [30, 112], [46, 100], [22, 152]] as const) tent(paint, px, pz, 5, 9, 2.7);
}

/** Is there track, or a stand, or something so near that a tree would reach over it? */
function onTrack(): (x: number, z: number) => boolean {
  const places: (readonly [number, number])[] = [];
  for (const [bend, from, to] of [[FIRST_TURN, -EXIT_TO, 0], [LAST_TURN, 0, ENTRY_TO]] as const) {
    for (let z = from; z <= to; z += 8) for (const x of [lowEdge(z) + 8, (lowEdge(z) + highEdge(z)) / 2, highEdge(z)]) places.push(around(bend, x, z));
  }
  return (x, z) => places.some(([px, pz]) => Math.hypot(x - px, z - pz) < 13);
}

function wheel(paint: Paint, lamps: Paint): void {
  const { x, z, r } = WHEEL;
  const y = r + 3;
  const N = 20;
  const rim = (k: number, q: number): V3 => [x + q * Math.cos((k / N) * Math.PI * 2), y + q * Math.sin((k / N) * Math.PI * 2), z];
  for (let k = 0; k < N; k++) {
    // Blue steel full of lamps: by day only the steel stands out against the sky.
    paint.solid(bar(rim(k, r + 0.35), rim(k + 1, r + 0.35), 0.6, 4), 0x2873bd);
    lamps.solid(bar(rim(k, r), rim(k + 1, r), 0.3, 3), k % 2 ? 0xd8f4ff : 0x9fdcff, 0.95);
    lamps.solid(bar(rim(k, r * 0.62), rim(k + 1, r * 0.62), 0.18, 3), 0xffe2a8, 0.95);
    if (k % 2) continue;
    lamps.solid(bar(rim(k, 0.8), rim(k, r), 0.13, 3), 0xc6ecff, 0.7);
    const [gx, gy] = rim(k, r);
    paint.solid(box(1.7, 1.5, 1.5, gx, gy - 1.3, z), [0x2873bd, 0xe8b32a, 0x2f9a6a, 0xe07a28][(k / 2) % 4]!);
  }
  for (const s of [-1, 1]) paint.solid(bar([x + 8.5 * s, 0, z + 1.5], [x, y, z + 0.8], 0.4, 4), WHITE);
}

function masts(paint: Paint, lamps: Paint): void {
  for (const [x, y, z] of LIGHTS) {
    paint.solid(bar([x, 0, z], [x, y, z], 0.22, 5), 0xdfe2e0);
    paint.solid(box(6.4, 3, 0.4, x, y, z), 0x5a6064);
    const face = z < 0 ? 1 : -1;
    const [l, r] = face > 0 ? [x - 3.1, x + 3.1] : [x + 3.1, x - 3.1];
    lampBank(paint, lamps, [[l, y - 1.4, z + 0.25 * face], [r, y - 1.4, z + 0.25 * face], [r, y + 1.4, z + 0.25 * face], [l, y + 1.4, z + 0.25 * face]]);
  }
}

export function buildInfield(paint: Paint, lamps: Paint): void {
  const random = mulberry32(29);
  paint.lamps = false;
  paint.night = 0.14;
  land(paint, COUNTRY, 32, (x, z) => ({ y: -0.12, wood: Math.hypot(x, z) > 190 ? 1 : -9 }), COLOURS);
  paint.night = 0.3;
  // Paving behind the wall.
  paint.solid(box(26, 0.05, 206, WALL.x + WALL.wide + 13, 0, 28), 0x9c968a);
  fence(paint, 10.9, 0, 2.5, WALL.from, WALL.to, 7.5);
  pylon(paint);
  screen(paint, 14.6, 72, 9.5, -1);
  screen(paint, 14.4, -72, 9.5, 1);
  houses(paint, lamps);
  wheel(paint, lamps);
  masts(paint, lamps);
  const palms = new Palms(paint, random);
  for (let z = -76; z < 150; z += 13) palms.plant(12.3 + 0.8 * random(), z + 3 * random(), 7.6 + 3.4 * random());
  for (const [x, z] of [[8, -82], [9, -93], [13, -101], [18, -96], [22, -120], [26, -134], [34, -128], [36, -160], [13, 136], [15, 144], [19, 154], [21, 146], [24, 168], [34, 160], [42, 176], [48, 150]] as const) palms.plant(x, z, 8 + 4 * random());
  palms.done();
  paint.night = 0.03;
  const grove = new Grove(random);
  const taken = onTrack();
  for (let k = 0; k < 330; k++) {
    const a = random() * Math.PI * 2;
    const r = 205 + 70 * random();
    const [x, z] = [r * Math.cos(a), r * Math.sin(a)];
    if (Math.hypot(x - WHEEL.x, z - WHEEL.z) < 40 || taken(x, z)) continue;
    // The great stand hides these.
    if (x < -40 && Math.abs(z - 20) < 190) continue;
    grove.tree(x, -0.4, z, 7 + 6 * random(), random() < 0.3);
  }
  grove.plant(paint);
  paint.night = 0;
  // What closes the view: woods, far away.
  paint.solid(ringOf(COUNTRY + 2, 0, 80, () => 12 + 3 * random(), -4), 0x47603c);
  paint.solid(ringOf(COUNTRY + 40, 0, 60, () => 21 + 1.5 * random(), -4), 0x8296a0);
  paint.lamps = true;
}
