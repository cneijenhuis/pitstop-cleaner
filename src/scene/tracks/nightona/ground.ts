import type { CanvasTexture } from 'three';
import { groundPicture } from '../../pit/ground-picture.ts';
import type { Piece } from '../../pit/ground.ts';
import { EDGE, PLACE } from '../../pit/layout.ts';
import { LANE_FROM, LANE_TO, WALL } from './layout.ts';

/*
 * The pit road of Nightona: boxes of pale, warm concrete before the wall, with slanting white lines between them and
 * marks in orange, full of the rubber of cars that turned out of them; and old grey asphalt with mended cracks.
 */

const WHITE = '#f0eee6';
const ORANGE = '#ee7a22';
const TAR = '#23221f';

/** The picture of one place, `z` from 0 to 15 downwards. There is no lettering on it. */
export function createLaneTexture(): CanvasTexture {
  const { ctx, rnd, X, kx, kz, rect, wear, grain, finish } = groundPicture();
  /** A band between two places, also where it runs over the edge of the picture. */
  const band = (colour: string, wide: number, points: readonly (readonly [number, number])[]) => {
    ctx.strokeStyle = colour;
    ctx.lineJoin = 'round';
    for (const turn of [-1, 0, 1]) {
      ctx.save();
      ctx.scale(kx, kz);
      ctx.lineWidth = wide;
      ctx.beginPath();
      points.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](X(x) / kx, z + turn * PLACE));
      ctx.stroke();
      ctx.restore();
    }
  };

  // The lane.
  rect('#8d8880', EDGE.wall, EDGE.bandIn, 0, PLACE);
  wear(90, EDGE.wall, EDGE.bandIn, 7, ['150,144,134', '96,92,86', '168,160,146', '78,75,71'], 0.26);
  rect('rgba(176,158,118,0.55)', EDGE.wall, EDGE.wall + 0.55, 0, PLACE);
  for (const side of [-0.85, 0.85]) {
    for (let k = 0; k < 6; k++) {
      const at = -6.2 + side + (rnd() - 0.5) * 0.5;
      rect(`rgba(40,38,36,${0.08 + 0.08 * rnd()})`, at - 0.16, at + 0.16, 0, PLACE);
    }
  }
  grain(EDGE.wall, EDGE.bandIn, 1);
  // Cracks, mended with tar: a long one between two courses, and short ones.
  const crack = (x: number, z: number, long: number, sway: number, wide: number) => {
    const points: [number, number][] = [];
    let [px, pz] = [x, z];
    const n = Math.max(3, Math.round(long / 0.35));
    for (let k = 0; k <= n; k++) {
      points.push([px, pz]);
      px += (rnd() - 0.5) * sway;
      pz += long / n;
    }
    band(TAR, wide, points);
  };
  band(TAR, 0.09, Array.from({ length: 31 }, (_, k) => [-9.55 + 0.05 * Math.sin((k / 30) * Math.PI * 4), k / 2] as const));
  for (const [x, z, long] of [[-10.6, 2, 4.5], [-5.4, 6.4, 3.2], [-8.3, 10.6, 3.6], [-4.4, 1.2, 2]] as const) crack(x, z, long, 0.34, 0.05);

  // The boxes: slabs across, in warm pale concrete.
  rect('#c2b8a4', EDGE.bandIn, EDGE.garage, 0, PLACE);
  for (let k = 0; k < 5; k++) for (let i = 0; i < 2; i++) rect(`rgba(${rnd() < 0.5 ? '112,102,86' : '232,224,206'},${0.05 + 0.14 * rnd()})`, i ? 1.2 : EDGE.bandIn, i ? EDGE.garage : 1.2, 3 * k, 3 * k + 3);
  wear(190, EDGE.bandIn, EDGE.garage, 2.6, ['120,110,94', '222,214,196', '92,86,76', '146,134,112'], 0.24);
  wear(70, EDGE.bandIn, EDGE.garage, 0.7, ['58,54,48', '84,78,68'], 0.3);
  // Rubber: along the wall, and in bows out of the box.
  for (const side of [-0.78, 0.78]) for (let k = 0; k < 5; k++) rect(`rgba(34,32,30,${0.06 + 0.08 * rnd()})`, side + (rnd() - 0.5) * 0.3 - 0.13, side + (rnd() - 0.5) * 0.3 + 0.13, 3.4, 13.8);
  for (let k = 0; k < 9; k++) {
    const x = (k % 2 ? 0.78 : -0.78) + (rnd() - 0.5) * 0.5;
    const z = 13.4 + 1.2 * rnd();
    const out = 2.4 + 1.6 * rnd();
    band(`rgba(30,28,27,${0.13 + 0.13 * rnd()})`, 0.2 + 0.08 * rnd(), Array.from({ length: 13 }, (_, i) => [x - out * (i / 12) ** 2, z - 8.4 * (i / 12)] as const));
  }
  grain(EDGE.bandIn, EDGE.garage, 0.95);
  for (let z = 0; z < PLACE; z += 3) rect('rgba(62,56,48,0.8)', EDGE.bandIn, EDGE.garage, z, z + 0.025);
  rect('rgba(62,56,48,0.8)', 1.2, 1.225, 0, PLACE);

  // The line along the boxes, edged in black, with orange fields.
  const line = EDGE.bandIn;
  rect(TAR, line - 0.62, line, 0, PLACE);
  rect(WHITE, line - 0.24, line - 0.02, 0, PLACE);
  for (const z of [2.2, 11.4]) rect(ORANGE, line - 0.98, line - 0.68, z, z + 1);
  // Between two boxes: white in black, slanting, and a thin orange one before it.
  const [a, b] = [8.7, 6.3];
  band(TAR, 0.42, [[EDGE.garage, a], [line, b]]);
  band(WHITE, 0.17, [[EDGE.garage, a], [line, b]]);
  band(ORANGE, 0.13, [[1.2, a - 0.15], [line + 0.3, b + 1.05]]);
  // Where the nose stops.
  const nose = PLACE - 2.72;
  rect(WHITE, -1.4, 1.4, nose, nose + 0.12);
  for (const x of [-1.4, 1.28]) rect(WHITE, x, x + 0.12, nose, nose + 1);
  grain(-1.5, 1.5, 0.35, nose - 0.2, nose + 1.1);

  // The lane's marks: broad dashes, and brackets of a grid; its edge.
  rect(WHITE, -8.35, -8.13, 1.2, 5.4);
  for (const z of [3.2, 10.7]) {
    rect(WHITE, -7.1, -5.9, z, z + 0.1);
    for (const x of [-7.1, -6]) rect(WHITE, x, x + 0.1, z, z + 0.62);
  }
  rect(WHITE, EDGE.edgeLine + 0.05, EDGE.edgeLine + 0.23, 0, PLACE);
  return finish();
}

/** Plain asphalt of the picture. */
const PLAIN = [-11, -9.8] as const;

export function layGround(piece: Piece): void {
  piece(EDGE.bandIn, EDGE.garage, WALL.from, WALL.to);
  piece(EDGE.wall, EDGE.bandIn, WALL.from, WALL.to);
  for (const [from, to] of [[LANE_FROM, WALL.from], [WALL.to, LANE_TO]] as const) {
    const n = Math.ceil((to - from) / 6);
    for (let k = 0; k < n; k++) piece(EDGE.wall, EDGE.garage, from + ((to - from) * k) / n, from + ((to - from) * (k + 1)) / n, undefined, PLAIN);
  }
}
