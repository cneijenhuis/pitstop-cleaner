import type { CanvasTexture } from 'three';
import { GARAGE } from '../../../sides.ts';
import { groundPicture } from '../../pit/ground-picture.ts';
import type { Piece } from '../../pit/ground.ts';
import { EDGE, PLACE } from '../../pit/layout.ts';
import { write } from '../../pit/signs.ts';
import { BLUE, ENTRY_TO, EXIT_TO, LANE_FROM, LANE_TO } from './layout.ts';

/*
 * The ground of Me Lons: concrete with the marks of the boxes, a painted band in yellow and blue, and the dark lane, which
 * goes on alone beyond the garages.
 */

const ORANGE = '#e59a1c';
const WHITE = '#dcdbd4';

/** The picture of one place, `z` from 0 to 15 downwards. */
export function createLaneTexture(mirrored = false): CanvasTexture {
  const { ctx, rnd, kx, kz, X, rect, wear, grain, size: S, finish } = groundPicture();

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
      const from = 2 + rnd() * 3;
      const to = from + 9 + rnd() * 3;
      // It begins and ends softly.
      const fade = ctx.createLinearGradient(0, from * kz, 0, to * kz);
      const dark = 0.1 + 0.1 * rnd();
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
      ctx.scale((mirrored ? -kz : kz) / 100, kx / 100);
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
  rect('#1a4a9c', 0.62, 0.72, nose - 3.1, nose - 0.9);
  rect(ORANGE, 0.6, 1.3, nose + 5.2, nose + 5.3);
  // The paint is worn as well.
  grain(-1.7, 1.5, 0.3, nose - 0.2, PLACE);

  return finish();
}

/** From here on the band has no lettering; a place begins there. */
const BAND_FAR = 60;
/** The edge of the lane on the garages' side where there are none, and stretches of the picture that have no marks: plain asphalt, and a white line. */
const VERGE = { north: 2.5, south: 1.1 } as const;
const PLAIN = [-11, -8.6] as const;
const LINE = [-11.65, -11.15] as const;

export function layGround(piece: Piece): void {
  piece(EDGE.bandIn, EDGE.garage, LANE_FROM, LANE_TO);
  piece(EDGE.wall, EDGE.bandOut, LANE_FROM, LANE_TO);
  piece(EDGE.bandOut, EDGE.bandIn, LANE_FROM, BAND_FAR);
  // Beyond the garages the lane goes on alone, with asphalt instead of the boxes, in short pieces around the turns.
  for (const [from, to, step, verge] of [[LANE_TO, ENTRY_TO, 5, VERGE.south], [-EXIT_TO, LANE_FROM, 10, VERGE.north]] as const) {
    for (let z = from; z < to - 0.01; z += step) {
      const end = Math.min(to, z + step);
      piece(EDGE.wall, EDGE.bandOut, z, end);
      piece(EDGE.bandOut, EDGE.bandOut + 0.5, z, end, undefined, LINE);
      piece(EDGE.bandOut + 0.5, verge, z, end, undefined, PLAIN);
    }
  }
  // From afar the lettering on the band would only flicker: there it is plain yellow and blue.
  for (let z = BAND_FAR; z < LANE_TO; z += PLACE) {
    piece(EDGE.bandOut, EDGE.bandIn, z, z + BLUE.from, BLUE.from - 0.5);
    piece(EDGE.bandOut, EDGE.bandIn, z + BLUE.from, z + BLUE.to, BLUE.from + 0.4);
    piece(EDGE.bandOut, EDGE.bandIn, z + BLUE.to, z + PLACE, BLUE.from - 0.5);
  }
}
