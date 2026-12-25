import type { CanvasTexture } from 'three';
import { GARAGE } from '../../../sides.ts';
import { groundPicture } from '../../pit/ground-picture.ts';
import type { Piece } from '../../pit/ground.ts';
import { EDGE, PLACE } from '../../pit/layout.ts';
import { write } from '../../pit/signs.ts';
import { LANE_FROM, LANE_TO, WALL_FROM, WALL_TO } from './layout.ts';

/*
 * The ground of the Neubürgerring: pale slabs with a drain before the garages, a broad blue band between white edges with
 * the name of the track along it, and a dark lane with a white line.
 */

const WHITE = '#eceeee';
const BLUE = '#127ac6';
const YELLOW = '#e2b41c';

/** The picture of one place, `z` from 0 to 15 downwards. */
export function createLaneTexture(): CanvasTexture {
  const { ctx, rnd, X, kx, kz, rect, wear, grain, size, finish } = groundPicture();

  // The lane: young, dark asphalt.
  rect('#3a3c40', EDGE.wall, EDGE.bandOut, 0, PLACE);
  wear(40, EDGE.wall, EDGE.bandOut, 7, ['66,68,72', '24,25,28', '78,80,82']);
  for (const side of [-0.8, 0.8]) {
    for (let k = 0; k < 6; k++) {
      const at = -5.5 + side + (rnd() - 0.5) * 0.4;
      rect(`rgba(16,17,19,${0.08 + 0.1 * rnd()})`, at - 0.15, at + 0.15, 0, PLACE);
    }
  }
  grain(EDGE.wall, EDGE.bandOut, 0.75);

  // Slabs of pale concrete, narrow ones along the lane.
  rect('#a5a7a6', EDGE.bandIn, EDGE.garage, 0, PLACE);
  const joints = [EDGE.bandIn + 0.3, 0.1, 2.35, EDGE.garage];
  for (let k = 0; k < 6; k++) {
    for (let i = 1; i < joints.length; i++) rect(`rgba(${rnd() < 0.5 ? '70,74,78' : '214,216,214'},${0.05 + 0.15 * rnd()})`, joints[i - 1]!, joints[i]!, 2.5 * k, 2.5 * k + 2.5);
  }
  wear(210, EDGE.bandIn, EDGE.garage, 2.2, ['84,88,92', '206,208,206', '112,114,116', '56,58,62'], 0.24);
  wear(80, EDGE.bandIn, EDGE.garage, 0.6, ['44,46,50', '66,68,70'], 0.28);
  for (let i = 0; i < 380; i++) {
    const v = 40 + Math.floor(36 * rnd());
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 4},${0.12 + 0.3 * rnd()})`;
    ctx.beginPath();
    ctx.ellipse(X(EDGE.bandIn + 0.4 + (EDGE.garage - EDGE.bandIn - 0.5) * rnd()), rnd() * size, 1.5 + 5 * rnd() ** 3, 1.5 + 7 * rnd() ** 3, 0, 0, 7);
    ctx.fill();
  }
  grain(EDGE.bandIn, EDGE.garage, 0.9);
  for (let z = 0; z < PLACE; z += 2.5) {
    rect('rgba(62,66,70,0.3)', EDGE.bandIn, EDGE.garage, z - 0.05, z + 0.08);
    rect('rgba(38,40,44,0.85)', EDGE.bandIn, EDGE.garage, z, z + 0.022);
  }
  for (const x of [0.1, 2.35]) rect('rgba(38,40,44,0.8)', x, x + 0.022, 0, PLACE);
  // Rubber where the cars stop and pull away.
  for (const side of [-0.78, 0.78]) {
    for (let k = 0; k < 7; k++) {
      const x = side + (rnd() - 0.5) * 0.24;
      const from = 2 + rnd() * 3;
      const to = from + 9 + rnd() * 3;
      const fade = ctx.createLinearGradient(0, from * kz, 0, to * kz);
      const dark = 0.1 + 0.1 * rnd();
      for (const [at, part] of [[0, 0], [0.25, 1], [0.75, 1], [1, 0]] as const) fade.addColorStop(at, `rgba(24,25,28,${dark * part})`);
      ctx.fillStyle = fade;
      ctx.fillRect(Math.min(X(x - 0.12), X(x + 0.12)), from * kz, 0.24 * kx, (to - from) * kz);
    }
  }

  // The band, its lettering, and the grating of the drain along it.
  const [outer, inner] = [EDGE.bandOut, EDGE.bandIn];
  rect(WHITE, outer, inner, 0, PLACE);
  rect(BLUE, outer + 0.17, inner - 0.12, 0, PLACE);
  const middle = (outer + inner) / 2 + 0.02;
  for (const turn of [-1, 0, 1]) {
    ctx.save();
    ctx.translate(X(middle), (6 + turn * PLACE) * kz);
    // To be read from the garages, where the player stands.
    ctx.rotate((-GARAGE * Math.PI) / 2);
    ctx.scale(kz / 100, kx / 100);
    write(ctx, 'NEUBÜRGERRING', 0, 0, 68, 980, WHITE, '800');
    // Behind the name a ring, cut open.
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(GARAGE * 680, 0, 40, 0.6, 5.7);
    ctx.stroke();
    ctx.restore();
  }
  wear(50, outer, inner, 3, ['60,64,72', '30,32,40', '170,176,184'], 0.16);
  grain(outer, inner, 0.6);
  rect('#26282b', inner + 0.03, inner + 0.3, 0, PLACE);
  for (let z = 0.03; z < PLACE; z += 0.125) rect('#7c8084', inner + 0.06, inner + 0.27, z, z + 0.045);

  // Lines: one in the lane, one along the wall; and the box, in yellow corners.
  for (const x of [-7.6, EDGE.edgeLine]) rect(WHITE, x - 0.075, x + 0.075, 0, PLACE);
  const nose = PLACE - 2.72;
  rect(YELLOW, -1.55, 1.55, nose, nose + 0.12);
  for (const x of [-1.55, 1.43]) for (const [from, to] of [[-0.9, 1.1], [4.2, 5.3]] as const) rect(YELLOW, x, x + 0.12, nose + from, nose + to);
  rect(WHITE, -0.07, 0.07, nose - 0.75, nose - 0.12);
  for (const x of [-1.55, 0.85]) rect(YELLOW, x, x + 0.7, nose + 5.2, nose + 5.3);
  grain(-1.7, 1.7, 0.35, nose - 0.2, PLACE);
  return finish();
}

/** Stretches of the picture without any marks: plain asphalt of the lane, and the line along the wall. */
const PLAIN = [-10.9, -8] as const;
const LINE = [-11.65, -11.15] as const;

export function layGround(piece: Piece): void {
  piece(EDGE.bandIn, EDGE.garage, LANE_FROM, LANE_TO);
  piece(EDGE.wall, EDGE.bandOut, WALL_FROM, WALL_TO);
  piece(EDGE.bandOut, EDGE.bandIn, WALL_FROM, WALL_TO);
  // Where there are no garages, the lane ends at a white line.
  for (const [from, to] of [[WALL_FROM - 8, LANE_FROM], [LANE_TO, WALL_TO + 8]] as const) {
    for (let z = from; z < to - 0.01; z += 6) {
      const end = Math.min(to, z + 6);
      piece(EDGE.bandIn, 1.9, z, end, undefined, PLAIN);
      piece(1.9, 2.4, z, end, undefined, LINE);
      if (z < WALL_FROM - 0.01 || z > WALL_TO - 0.01) piece(EDGE.wall, EDGE.bandIn, z, end, undefined, PLAIN);
    }
  }
}
