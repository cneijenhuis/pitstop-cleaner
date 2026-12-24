import { RepeatWrapping } from 'three';
import type { CanvasTexture } from 'three';
import { mulberry32 } from '../../dirt/random.ts';
import { GARAGE } from '../../sides.ts';
import { canvas, finish } from '../textures.ts';
import { EDGE, PLACE } from './layout.ts';
import { write } from './signs.ts';

const ORANGE = '#e59a1c';
const WHITE = '#dcdbd4';

/** The picture of one place, `z` from 0 to 15 downwards. */
export function createLaneTexture(): CanvasTexture {
  const S = 2048;
  const [c, ctx] = canvas(S, S);
  const rnd = mulberry32(7);
  const width = EDGE.garage - EDGE.wall;
  const kx = S / width;
  const kz = S / PLACE;
  const X = (x: number) => (GARAGE > 0 ? (x - EDGE.wall) * kx : S - (x - EDGE.wall) * kx);
  /** A rectangle from (x0, z0) to (x1, z1), also where it runs over the edge of the picture. */
  const rect = (colour: string, x0: number, x1: number, z0: number, z1: number) => {
    ctx.fillStyle = colour;
    for (const turn of [-1, 0, 1]) ctx.fillRect(Math.min(X(x0), X(x1)), (z0 + turn * PLACE) * kz, (x1 - x0) * kx, (z1 - z0) * kz);
  };
  /** Soft spots and streaks, `count` of them between two edges. */
  const wear = (count: number, x0: number, x1: number, long: number, colours: string[], strength = 0.17) => {
    for (let i = 0; i < count; i++) {
      const x = x0 + (x1 - x0) * rnd();
      const z = rnd() * PLACE;
      const r = 0.1 + rnd() * 0.5;
      for (const turn of [-1, 0, 1]) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.min(X(x0), X(x1)), 0, (x1 - x0) * kx, S);
        ctx.clip();
        ctx.translate(X(x), (z + turn * PLACE) * kz);
        ctx.scale(kx * r, kz * r * long);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        const colour = colours[i % colours.length]!;
        g.addColorStop(0, `rgba(${colour},${strength * (0.6 + 0.12 * ((i * 7) % 5))})`);
        g.addColorStop(1, `rgba(${colour},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
    }
  };
  const grain = (count: number, x0: number, x1: number, dark: number, light: number, alpha: number) => {
    for (let i = 0; i < count; i++) {
      const v = Math.floor(dark + (light - dark) * rnd());
      ctx.fillStyle = `rgba(${v},${v - 2},${v - 8},${alpha * rnd()})`;
      ctx.fillRect(X(x0 + (x1 - x0) * rnd()), rnd() * S, 1 + rnd(), 1 + rnd() * 1.5);
    }
  };

  // Asphalt of the driving lane.
  rect('#34322e', EDGE.wall, EDGE.bandOut, 0, PLACE);
  grain(26000, EDGE.wall, EDGE.bandOut, 16, 66, 0.55);
  wear(40, EDGE.wall, EDGE.bandOut, 7, ['60,58,55', '12,12,12']);
  // Worn concrete, in slabs.
  rect('#a8a28d', EDGE.bandIn, EDGE.garage, 0, PLACE);
  wear(230, EDGE.bandIn, EDGE.garage, 2.2, ['84,78,66', '204,197,174', '112,104,88', '58,54,48'], 0.26);
  wear(90, EDGE.bandIn, EDGE.garage, 0.6, ['44,40,36', '66,60,50'], 0.3);
  // Oil and rubber in small spots, and the arcs of wheels that were turned on the spot.
  for (let i = 0; i < 420; i++) {
    const v = 40 + Math.floor(40 * rnd());
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 10},${0.12 + 0.3 * rnd()})`;
    ctx.beginPath();
    ctx.ellipse(X(EDGE.bandIn + 0.1 + (EDGE.garage - EDGE.bandIn - 0.2) * rnd()), rnd() * S, 1.5 + 5 * rnd() ** 3, 1.5 + 7 * rnd() ** 3, 0, 0, 7);
    ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const from = rnd() * 6;
    ctx.strokeStyle = `rgba(48,44,40,${0.1 + 0.16 * rnd()})`;
    ctx.lineWidth = 8 + 16 * rnd();
    ctx.beginPath();
    ctx.ellipse(X(1.2 + 2.6 * rnd()), (2 + 11 * rnd()) * kz, (0.3 + 0.9 * rnd()) * kx, (0.4 + 1.1 * rnd()) * kz, 0, from, from + 0.8 + rnd());
    ctx.stroke();
  }
  grain(110000, EDGE.bandIn, EDGE.garage, 60, 226, 0.42);
  for (const z of [2.6, 7.6, 12.6]) rect('rgba(58,54,48,0.7)', EDGE.bandIn, EDGE.garage, z, z + 0.025);
  for (const x of [-0.35, 3.1]) rect('rgba(70,64,56,0.55)', x, x + 0.02, 0, PLACE);
  // Rubber where the cars stop and pull away: the box begins at z = 12.3 of the picture (-2.7 of the car).
  for (const side of [-0.78, 0.78]) {
    for (let k = 0; k < 7; k++) {
      const x = side + (rnd() - 0.5) * 0.24;
      const from = 5 + rnd() * 3;
      rect(`rgba(34,32,30,${0.09 + 0.1 * rnd()})`, x - 0.12, x + 0.12, from, from + 5 + rnd() * 5);
    }
  }

  // The band: a yellow and a blue stretch, with the name of a tyre maker.
  const inner = EDGE.bandIn;
  const outer = EDGE.bandOut;
  const middle = (inner + outer) / 2;
  const blue = 1.4;
  rect('#e8b70a', outer, inner, 0, PLACE);
  for (const x of [outer + 0.1, inner - 0.22]) rect('#1f4f9e', x, x + 0.12, 0, PLACE);
  rect('#1d4f9f', outer, inner, blue, blue + 7);
  const lettering = (text: string, z: number, length: number, colour: string) => {
    for (const turn of [-1, 0, 1]) {
      ctx.save();
      ctx.translate(X(middle), (z + turn * PLACE) * kz);
      // Read along the lane, with its feet towards the lane.
      ctx.rotate((GARAGE * Math.PI) / 2);
      ctx.scale(kz / 100, kx / 100);
      write(ctx, text, 0, 0, 78, length * 100, colour, '900');
      ctx.restore();
    }
  };
  lettering('ADERVA', blue + 3.5, 5.4, '#eceae0');
  lettering('ADERVA', blue + 11, 5.8, '#1d4a94');
  wear(70, outer, inner, 3, ['60,54,44', '30,30,32', '170,160,140']);
  grain(9000, outer, inner, 30, 150, 0.3);

  // Lines: along the concrete, two broken ones in the lane, and one along the wall.
  rect('rgba(226,224,216,0.92)', EDGE.whiteLine - 0.075, EDGE.whiteLine + 0.075, 0, PLACE);
  for (const x of EDGE.dashes) for (let k = 0; k < 4; k++) rect(WHITE, x - 0.075, x + 0.075, k * 3.75 + 0.4, k * 3.75 + 3.2);
  rect(WHITE, EDGE.edgeLine - 0.075, EDGE.edgeLine + 0.075, 0, PLACE);
  // The box: where the nose stops, its sides, ticks for the wheels, and a stripe to aim at.
  const nose = PLACE - 2.72;
  rect(ORANGE, -1.55, 1.3, nose, nose + 0.12);
  rect(ORANGE, 1.18, 1.3, nose - 3.2, nose - 0.35);
  for (let k = 0; k < 5; k++) rect('#a9a497', 1.17, 1.31, nose - 3 + k * 0.55, nose - 2.95 + k * 0.55);
  rect(ORANGE, 1.18, 1.3, nose, nose + 2.1);
  rect(ORANGE, 1.18, 1.3, nose + 3.2, nose + 5.3);
  rect(ORANGE, -1.55, -1.43, nose - 1.6, nose + 5.3);
  rect(WHITE, -0.07, 0.07, nose - 0.75, nose - 0.12);
  rect('#26356e', 0.62, 0.72, nose - 3.1, nose - 0.9);
  rect(ORANGE, 0.6, 1.3, nose + 5.2, nose + 5.3);
  grain(6000, -1.7, 1.5, 100, 190, 0.35);

  const t = finish(c, 16);
  t.wrapT = RepeatWrapping;
  return t;
}
