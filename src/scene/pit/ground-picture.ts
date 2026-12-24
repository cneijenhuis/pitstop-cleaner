import { RepeatWrapping } from 'three';
import type { CanvasTexture } from 'three';
import { mulberry32 } from '../../dirt/random.ts';
import { GARAGE } from '../../sides.ts';
import { canvas, finish } from '../textures.ts';
import { BLUE, EDGE, PLACE } from './layout.ts';
import { write } from './signs.ts';

const ORANGE = '#e59a1c';
const WHITE = '#dcdbd4';

/** How far fine stones differ from each other, either way. */
const FINE = 0.08;

/** Light and dark stones around a middle grey, to be laid over a colour: one tile of about 4 m, which repeats. */
function createStones(): HTMLCanvasElement {
  const N = 512;
  const [c, ctx] = canvas(N, N);
  const rnd = mulberry32(5);
  const noise = Float32Array.from({ length: N * N }, () => rnd() - 0.5);
  /** Soft noise of `cells` by `cells` on the tile, going on over its edges. */
  const soft = (x: number, y: number, cells: number) => {
    const [px, py] = [(x * cells) / N, (y * cells) / N];
    const [i, k] = [Math.floor(px), Math.floor(py)];
    const [fx, fy] = [px - i, py - k];
    const [r0, r1] = [k * N, ((k + 1) % cells) * N];
    const i1 = (i + 1) % cells;
    return (noise[r0 + i]! * (1 - fx) + noise[r0 + i1]! * fx) * (1 - fy) + (noise[r1 + i]! * (1 - fx) + noise[r1 + i1]! * fx) * fy;
  };
  const image = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const stone = soft(x + 0.5, y + 0.5, 256);
      // Some stones are dark.
      const dark = Math.min(1, Math.max(0, (-0.2 - stone) * 9));
      const v = 128 * (1 + 2 * FINE * noise[y * N + x]! - 0.24 * dark + 0.14 * stone + 0.14 * soft(x, y, 64));
      const at = (y * N + x) * 4;
      image.data[at] = image.data[at + 1] = image.data[at + 2] = v;
      image.data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return c;
}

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
  const stones = ctx.createPattern(createStones(), 'repeat')!;
  /** Stones in what lies there already, in full strength or weaker. */
  const grain = (x0: number, x1: number, strength: number, z0 = 0, z1 = PLACE) => {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = strength;
    ctx.fillStyle = stones;
    ctx.fillRect(Math.min(X(x0), X(x1)), z0 * kz, (x1 - x0) * kx, (z1 - z0) * kz);
    ctx.restore();
  };

  // Asphalt of the driving lane.
  rect('#34322e', EDGE.wall, EDGE.bandOut, 0, PLACE);
  wear(40, EDGE.wall, EDGE.bandOut, 7, ['60,58,55', '12,12,12']);
  // Rubber in the tracks of the wheels, a seam, and a place that was mended.
  for (const x of [-5.3, -9.7]) {
    for (const side of [-0.8, 0.8]) {
      for (let k = 0; k < 6; k++) {
        const at = x + side + (rnd() - 0.5) * 0.3;
        rect(`rgba(14,13,13,${0.12 + 0.1 * rnd()})`, at - 0.13, at + 0.13, 0, PLACE);
      }
    }
  }
  rect('rgba(10,10,10,0.8)', -7.65, -7.62, 0, PLACE);
  rect('#24221f', -6.6, -4.4, 6.2, 8.9);
  grain(EDGE.wall, EDGE.bandOut, 0.75);
  // Worn concrete, in slabs.
  rect('#a39a84', EDGE.bandIn, EDGE.garage, 0, PLACE);
  for (let k = 0; k < 3; k++) {
    for (const [from, to] of [[EDGE.bandIn, -0.35], [-0.35, 3.1], [3.1, EDGE.garage]] as const) {
      rect(`rgba(${rnd() < 0.5 ? '60,54,46' : '214,206,184'},${0.05 + 0.14 * rnd()})`, from, to, 2.6 + 5 * k, 7.6 + 5 * k);
    }
  }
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
  grain(EDGE.bandIn, EDGE.garage, 1);
  // Joints between the slabs, dirty along their edges.
  for (const z of [2.6, 7.6, 12.6]) {
    rect('rgba(70,62,52,0.35)', EDGE.bandIn, EDGE.garage, z - 0.07, z + 0.1);
    rect('rgba(40,36,32,0.9)', EDGE.bandIn, EDGE.garage, z, z + 0.03);
  }
  for (const x of [-0.35, 3.1]) {
    rect('rgba(70,62,52,0.3)', x - 0.07, x + 0.1, 0, PLACE);
    rect('rgba(40,36,32,0.9)', x, x + 0.03, 0, PLACE);
  }
  // Rubber where the cars stop and pull away: the box begins at z = 12.3 of the picture (-2.7 of the car).
  for (const side of [-0.78, 0.78]) {
    for (let k = 0; k < 7; k++) {
      const x = side + (rnd() - 0.5) * 0.24;
      const from = 5 + rnd() * 3;
      const to = from + 5 + rnd() * 5;
      // It begins and ends softly.
      const fade = ctx.createLinearGradient(0, from * kz, 0, to * kz);
      const dark = 0.18 + 0.14 * rnd();
      for (const [at, part] of [[0, 0], [0.25, 1], [0.75, 1], [1, 0]] as const) fade.addColorStop(at, `rgba(26,24,23,${dark * part})`);
      ctx.fillStyle = fade;
      ctx.fillRect(Math.min(X(x - 0.12), X(x + 0.12)), from * kz, 0.24 * kx, (to - from) * kz);
    }
  }

  // The band: a yellow and a blue stretch, with the name of a tyre maker.
  const inner = EDGE.bandIn;
  const outer = EDGE.bandOut;
  const middle = (inner + outer) / 2;
  const blue = BLUE.from;
  rect('#e8b70a', outer, inner, 0, PLACE);
  for (const x of [outer + 0.1, inner - 0.22]) rect('#1f4f9e', x, x + 0.12, 0, PLACE);
  rect('#1d4f9f', outer, inner, blue, BLUE.to);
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
  grain(outer, inner, 0.55);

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
  // The paint is worn as well.
  grain(-1.7, 1.5, 0.3, nose - 0.2, PLACE);

  const t = finish(c, 16);
  t.wrapT = RepeatWrapping;
  return t;
}
