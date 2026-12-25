import type { CanvasTexture } from 'three';
import { groundPicture } from '../../pit/ground-picture.ts';
import type { Piece } from '../../pit/ground.ts';
import { EDGE, PLACE } from '../../pit/layout.ts';
import { ENTRY_TO, LANE_FROM, LANE_TO, WALL_END } from './layout.ts';

/*
 * The ground of Spank-Old-Champs: grey asphalt from the garages to the wall, and along it, all the way, a wide red stripe
 * between two white ones.
 */

const WHITE = '#e4e2da';
const YELLOW = '#d9b22a';
const RED = '#a3161a';

/** The picture of one place, `z` from 0 to 15 downwards. */
export function createLaneTexture(): CanvasTexture {
  const { ctx, rnd, X, kx, kz, rect, wear, grain, size, finish } = groundPicture();

  // The lane, and rubber in the tracks of the wheels.
  rect('#5b5853', EDGE.wall, EDGE.bandOut, 0, PLACE);
  wear(46, EDGE.wall, EDGE.bandOut, 7, ['92,88,82', '40,39,38', '110,104,94']);
  for (const side of [-0.8, 0.8]) {
    for (let k = 0; k < 6; k++) {
      const at = -5.6 + side + (rnd() - 0.5) * 0.4;
      rect(`rgba(26,25,25,${0.07 + 0.08 * rnd()})`, at - 0.15, at + 0.15, 0, PLACE);
    }
  }
  // Seams, filled with tar, and patches.
  rect('rgba(24,23,23,0.8)', -7.9, -7.86, 0, PLACE);
  rect('#4c4a47', -11.2, -9.1, 3.1, 6.4);
  grain(EDGE.wall, EDGE.bandOut, 0.85);

  // Before the garages the asphalt is older and paler, mended in long strips.
  rect('#868079', EDGE.bandIn, EDGE.garage, 0, PLACE);
  rect('#7a756e', -0.3, 1.1, 0, PLACE);
  rect('#918b82', 3.1, EDGE.garage, 0, PLACE);
  for (const [x0, x1, z0, z1] of [[-1.6, 0.2, 4.4, 6.1], [1.4, 3, 8.2, 9.6], [2.3, 4.2, 0.6, 1.9]] as const) rect('#6e6a65', x0, x1, z0, z1);
  wear(200, EDGE.bandIn, EDGE.garage, 2.4, ['72,68,62', '176,168,154', '96,90,82', '50,47,44'], 0.24);
  wear(80, EDGE.bandIn, EDGE.garage, 0.6, ['40,38,36', '58,54,50'], 0.28);
  for (let i = 0; i < 360; i++) {
    const v = 36 + Math.floor(34 * rnd());
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},${0.12 + 0.3 * rnd()})`;
    ctx.beginPath();
    ctx.ellipse(X(EDGE.bandIn + 0.1 + (EDGE.garage - EDGE.bandIn - 0.2) * rnd()), rnd() * size, 1.5 + 5 * rnd() ** 3, 1.5 + 7 * rnd() ** 3, 0, 0, 7);
    ctx.fill();
  }
  // Cracks that were closed with tar run across.
  ctx.strokeStyle = 'rgba(30,28,27,0.75)';
  ctx.lineWidth = 5;
  for (const z of [3.7, 11.2]) {
    ctx.beginPath();
    for (let k = 0; k <= 12; k++) ctx.lineTo(X(EDGE.bandIn + ((EDGE.garage - EDGE.bandIn) * k) / 12), (z + 0.5 * (rnd() - 0.5)) * kz);
    ctx.stroke();
  }
  // Rubber where the cars stop and pull away.
  for (const side of [-0.78, 0.78]) {
    for (let k = 0; k < 7; k++) {
      const x = side + (rnd() - 0.5) * 0.24;
      const from = 2 + rnd() * 3;
      const to = from + 9 + rnd() * 3;
      const fade = ctx.createLinearGradient(0, from * kz, 0, to * kz);
      const dark = 0.12 + 0.12 * rnd();
      for (const [at, part] of [[0, 0], [0.25, 1], [0.75, 1], [1, 0]] as const) fade.addColorStop(at, `rgba(24,23,22,${dark * part})`);
      ctx.fillStyle = fade;
      ctx.fillRect(Math.min(X(x - 0.12), X(x + 0.12)), from * kz, 0.24 * kx, (to - from) * kz);
    }
  }
  grain(EDGE.bandIn, EDGE.garage, 1);

  // The stripe.
  const [outer, inner] = [EDGE.bandOut, EDGE.bandIn];
  rect(WHITE, outer, inner, 0, PLACE);
  rect(RED, outer + 0.28, inner - 0.28, 0, PLACE);
  wear(60, outer, inner, 4, ['60,50,46', '40,34,34', '180,150,140'], 0.2);
  grain(outer, inner, 0.7);

  // A white line along the wall, one before the garages, and the box: white, with a yellow line for the nose.
  rect(WHITE, EDGE.edgeLine - 0.075, EDGE.edgeLine + 0.075, 0, PLACE);
  rect('rgba(228,226,218,0.85)', 3.02, 3.14, 0, PLACE);
  const nose = PLACE - 2.72;
  rect(YELLOW, -1.55, 1.55, nose, nose + 0.14);
  for (const x of [-1.55, 1.43]) for (const [from, to] of [[-3, -0.3], [0, 1.8], [3.4, 5.3]] as const) rect(WHITE, x, x + 0.12, nose + from, nose + to);
  rect(WHITE, -0.07, 0.07, nose - 0.75, nose - 0.12);
  rect(WHITE, -1.55, 1.55, nose + 5.2, nose + 5.3);
  grain(-1.7, 1.7, 0.4, nose - 0.2, PLACE);

  return finish();
}

/** Stretches of the picture without any marks: plain asphalt of the lane, and the line along the wall. */
const PLAIN = [-11, -8.6] as const;
const LINE = [-11.65, -11.15] as const;

export function layGround(piece: Piece): void {
  // In short pieces, as it slopes and turns; the shorter ones where one sees that.
  for (let z = -75; z < ENTRY_TO - 0.01; ) {
    const end = z + (Math.abs(z) < 60 ? 3.75 : 7.5);
    if (end > WALL_END) {
      piece(EDGE.wall, EDGE.bandOut, z, end);
      piece(EDGE.bandOut, EDGE.bandIn, z, end);
    } else {
      // Beyond the wall's end nothing divides lane and track.
      piece(EDGE.wall, EDGE.bandIn, z, end, undefined, PLAIN);
    }
    if (z >= LANE_FROM && end <= LANE_TO) piece(EDGE.bandIn, EDGE.garage, z, end);
    else {
      piece(EDGE.bandIn, 1.9, z, end, undefined, PLAIN);
      piece(1.9, 2.4, z, end, undefined, LINE);
    }
    z = end;
  }
}
