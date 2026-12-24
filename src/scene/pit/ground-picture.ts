import { RepeatWrapping } from 'three';
import type { CanvasTexture } from 'three';
import { mulberry32 } from '../../dirt/random.ts';
import { GARAGE } from '../../sides.ts';
import { canvas, finish } from '../textures.ts';
import { EDGE, PLACE } from './layout.ts';

/*
 * Tools to draw the ground of a lane: one picture of 15 m along it, which is one team's place, and from the pit wall to
 * the garages. It repeats itself.
 */

/** How far fine stones differ from each other, either way. */
const FINE = 0.11;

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
      const v = 128 * (1 + 2 * FINE * noise[y * N + x]! - 0.13 * dark + 0.1 * stone + 0.14 * soft(x, y, 64));
      const at = (y * N + x) * 4;
      image.data[at] = image.data[at + 1] = image.data[at + 2] = v;
      image.data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return c;
}

/** An empty picture of one place, `z` from 0 to 15 downwards, and what draws into it. */
export function groundPicture() {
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

  return {
    ctx,
    rnd,
    kx,
    kz,
    X,
    rect,
    wear,
    grain,
    size: S,
    finish(): CanvasTexture {
      const t = finish(c, 16);
      t.wrapT = RepeatWrapping;
      return t;
    },
  };
}
