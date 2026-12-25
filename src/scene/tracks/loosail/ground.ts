import type { CanvasTexture } from 'three';
import { GARAGE } from '../../../sides.ts';
import { groundPicture } from '../../pit/ground-picture.ts';
import type { Piece } from '../../pit/ground.ts';
import { EDGE, PLACE } from '../../pit/layout.ts';
import { write } from '../../pit/signs.ts';
import { LANE_FROM, LANE_TO, WALL_FROM, WALL_TO } from './layout.ts';

/*
 * The ground of Loosail: broad concrete as pale as the sand that blows over it, a dark strip between two white lines
 * with the name of the place, and a narrow dark lane.
 */

const WHITE = '#f0eee6';
const YELLOW = '#e2b41c';
const GREEN = '#1c8a62';

/** The picture of one place, `z` from 0 to 15 downwards. */
export function createLaneTexture(): CanvasTexture {
  const { ctx, rnd, X, kx, kz, rect, wear, grain, size, finish } = groundPicture();

  // The lane: dark asphalt, with a trace of sand along the wall.
  rect('#393b3f', EDGE.wall, EDGE.bandIn, 0, PLACE);
  wear(40, EDGE.wall, EDGE.bandIn, 7, ['64,66,70', '24,25,28', '78,78,78']);
  for (const side of [-0.8, 0.8]) {
    for (let k = 0; k < 6; k++) {
      const at = -5.5 + side + (rnd() - 0.5) * 0.4;
      rect(`rgba(16,17,19,${0.08 + 0.1 * rnd()})`, at - 0.15, at + 0.15, 0, PLACE);
    }
  }
  wear(26, EDGE.wall, EDGE.wall + 0.6, 6, ['196,176,138'], 0.3);
  grain(EDGE.wall, EDGE.bandIn, 0.75);

  // The concrete, in large fields, stained and dusted.
  rect('#b4ac9c', EDGE.bandIn, EDGE.garage, 0, PLACE);
  for (let k = 0; k < 3; k++) for (const [a, b] of [[EDGE.bandIn, 1.2], [1.2, EDGE.garage]] as const) rect(`rgba(${rnd() < 0.5 ? '92,86,76' : '226,218,200'},${0.05 + 0.13 * rnd()})`, a, b, 5 * k, 5 * k + 5);
  wear(170, EDGE.bandIn, EDGE.garage, 1.6, ['112,104,92', '222,212,190', '138,128,112', '84,80,74'], 0.26);
  wear(90, EDGE.bandIn, EDGE.garage, 0.7, ['70,66,62', '232,222,200'], 0.22);
  for (let i = 0; i < 260; i++) {
    const v = 56 + Math.floor(40 * rnd());
    ctx.fillStyle = `rgba(${v},${v - 3},${v - 8},${0.1 + 0.26 * rnd()})`;
    ctx.beginPath();
    ctx.ellipse(X(EDGE.bandIn + 0.4 + (EDGE.garage - EDGE.bandIn - 0.5) * rnd()), rnd() * size, 1.5 + 5 * rnd() ** 3, 1.5 + 7 * rnd() ** 3, 0, 0, 7);
    ctx.fill();
  }
  grain(EDGE.bandIn, EDGE.garage, 0.9);
  for (let z = 0; z < PLACE; z += 5) rect('rgba(70,64,56,0.8)', EDGE.bandIn, EDGE.garage, z, z + 0.025);
  rect('rgba(70,64,56,0.75)', 1.2, 1.225, 0, PLACE);
  // Rubber where the cars stop and pull away.
  for (const side of [-0.78, 0.78]) {
    for (let k = 0; k < 7; k++) {
      const x = side + (rnd() - 0.5) * 0.24;
      const from = 2 + rnd() * 3;
      const to = from + 9 + rnd() * 3;
      const fade = ctx.createLinearGradient(0, from * kz, 0, to * kz);
      const dark = 0.12 + 0.11 * rnd();
      for (const [at, part] of [[0, 0], [0.25, 1], [0.75, 1], [1, 0]] as const) fade.addColorStop(at, `rgba(34,32,32,${dark * part})`);
      ctx.fillStyle = fade;
      ctx.fillRect(Math.min(X(x - 0.12), X(x + 0.12)), from * kz, 0.24 * kx, (to - from) * kz);
    }
  }

  // The strip between its lines, with a green field and the name.
  const [outer, inner] = [EDGE.bandOut, EDGE.bandIn];
  rect(GREEN, outer, inner, 11.4, 14.4);
  rect(WHITE, outer, inner, 11.3, 11.4);
  rect(WHITE, outer, inner, 14.4, 14.5);
  rect(WHITE, outer - 0.07, outer + 0.09, 0, PLACE);
  rect(WHITE, inner - 0.09, inner + 0.07, 0, PLACE);
  const middle = (outer + inner) / 2;
  const word = (text: string, z: number, wide: number, high: number) => {
    for (const turn of [-1, 0, 1]) {
      ctx.save();
      ctx.translate(X(middle), (z + turn * PLACE) * kz);
      // To be read from the garages, where the player stands.
      ctx.rotate((-GARAGE * Math.PI) / 2);
      ctx.scale(kz / 100, kx / 100);
      write(ctx, text, 0, 0, high, wide, WHITE, '900');
      ctx.restore();
    }
  };
  word('LOOSAIL', 5.6, 800, 82);
  word('GO', 12.9, 150, 72);
  wear(40, outer, inner, 3, ['60,64,66', '30,32,36', '190,176,150'], 0.16);
  grain(outer, inner, 0.6);

  // The line along the wall; and the box, in yellow corners.
  rect(WHITE, EDGE.edgeLine - 0.08, EDGE.edgeLine + 0.08, 0, PLACE);
  const nose = PLACE - 2.72;
  rect(YELLOW, -1.55, 1.55, nose, nose + 0.12);
  for (const x of [-1.55, 1.43]) for (const [from, to] of [[-0.9, 1.1], [4.2, 5.3]] as const) rect(YELLOW, x, x + 0.12, nose + from, nose + to);
  for (const x of [-1.55, 0.85]) rect(YELLOW, x, x + 0.7, nose + 5.2, nose + 5.3);
  grain(-1.7, 1.7, 0.35, nose - 0.2, PLACE);
  return finish();
}

/** Stretches of the picture without any marks: plain asphalt of the lane, and the line along the wall. */
const PLAIN = [-10.6, -8] as const;
const LINE = [-11.65, -11.15] as const;

export function layGround(piece: Piece): void {
  piece(EDGE.bandIn, EDGE.garage, LANE_FROM, LANE_TO);
  piece(EDGE.wall, EDGE.bandIn, WALL_FROM, WALL_TO);
  // Where there are no garages, the lane ends at a white line.
  for (const [from, to] of [[WALL_FROM - 8, LANE_FROM], [LANE_TO, WALL_TO + 8]] as const) {
    for (let z = from; z < to - 0.01; z += 6) {
      const end = Math.min(to, z + 6);
      piece(EDGE.bandIn, 3.6, z, end, undefined, PLAIN);
      piece(3.6, 4.1, z, end, undefined, LINE);
      if (z < WALL_FROM - 0.01 || z > WALL_TO - 0.01) piece(EDGE.wall, EDGE.bandIn, z, end, undefined, PLAIN);
    }
  }
}
