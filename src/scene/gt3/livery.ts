import { NoColorSpace } from 'three';
import type { CanvasTexture } from 'three';
import { fill, plateNumber, round, words } from '../brush.ts';
import type { P2 } from '../loft.ts';
import { LIVERY, canvas, finish } from '../textures.ts';

/*
 * The livery of the GT3: the team's teal and yellow, as on the prototypes. One atlas, painted in plan and in side
 * view: a face is painted by the view that it lies flatter to; one that looks ahead or back carries on what is above.
 */

const SIZE = 2048;
/** Pixels per metre. */
const SCALE = 440;
const Z0 = -2.31;
/** Half the width of the view from above, and the heights that a view from the side covers. */
const HALF = 1.03;
const HIGH = 1.26;
const LOW = 0.11;
const SIDE_Y = { [1]: 2 * HALF * SCALE + 4, [-1]: (2 * HALF + HIGH - LOW) * SCALE + 8 };
/** The dark glass of the other windows, lighter towards the roof. */
const PANE = { x: 8, y: 1934, w: 400, h: 104, y0: 0.82, y1: 1.2 };
/** The black border of the windscreen. */
const BLACK = { x: 440, y: 1934, w: 100, h: 104 };

const uvOf = (x: number, y: number): [number, number] => [Math.min(1, Math.max(0, x / SIZE)), 1 - Math.min(1, Math.max(0, y / SIZE))];
const topUv = (x: number, z: number) => uvOf((z - Z0) * SCALE, (HALF - x) * SCALE);
const sideUv = (side: 1 | -1, z: number, y: number) => uvOf((z - Z0) * SCALE, SIDE_Y[side] + (HIGH - Math.max(LOW, y)) * SCALE);
export const paneUv = (y: number) => uvOf(PANE.x + PANE.w / 2, PANE.y + 6 + (PANE.h - 12) * Math.min(1, Math.max(0, (PANE.y1 - y) / (PANE.y1 - PANE.y0))));
export const blackUv = () => uvOf(BLACK.x + BLACK.w / 2, BLACK.y + BLACK.h / 2);

/** Which view paints a face with the normal `n`: 0 from above, or the side it is on. */
export const viewOf = (x: number, [nx, ny, nz]: readonly [number, number, number]): 0 | 1 | -1 =>
  nx * x > 0 && Math.abs(nx) > 1.1 * Math.abs(ny) && Math.abs(nx) > Math.abs(nz) ? (x > 0 ? 1 : -1) : 0;

export const bodyUv = (view: 0 | 1 | -1, x: number, y: number, z: number) => (view ? sideUv(view, z, y) : topUv(x, z));

/** The flash: one slant down over the flank between the door and the rear wheel, by its front edge at a height. */
const slant = (y: number) => 0.24 + 0.62 * (0.8 - y);
/** The band and the stripe behind it. */
const FLASH = [[0, 0.24], [0.275, 0.31]] as const;

const ROUND = LIVERY.tealDark;

export function createGt3Livery(): CanvasTexture {
  const [c, ctx] = canvas(SIZE, SIZE);
  ctx.fillStyle = LIVERY.teal;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const m = SCALE;
  const Z = (z: number) => (z - Z0) * m;

  // From above: the nose at the left, the garages' side (+x) at the top.
  const X = (x: number) => (HALF - x) * m;
  const at = (pts: P2[], s = 1): P2[] => pts.map(([x, z]) => [Z(z), X(s * x)]);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, SIZE, 2 * HALF * m);
  ctx.clip();
  for (const s of [-1, 1]) {
    // Two stripes over hood, roof and tail, as on the team's other cars.
    fill(ctx, LIVERY.yellow, at([[0.05, Z0], [0.1, Z0], [0.1, 2.4], [0.05, 2.4]], s));
    // The crests of the front arches, from the lamp to the door.
    fill(ctx, LIVERY.yellow, at([[0.8, -1.7], [0.812, -1.5], [0.818, -1.2], [0.812, -0.9], [0.8, -0.72], [0.792, -0.9], [0.79, -1.2], [0.79, -1.5]], s));
    // The flash from the flank ends on the shoulder below the window.
    for (const [a, b] of FLASH) fill(ctx, LIVERY.yellow, at([[0.7, slant(0.86) + a], [1.03, slant(0.77) + a], [1.03, slant(0.77) + b], [0.7, slant(0.86) + b]], s));
  }
  // The name over the glass stands clear of the stripes.
  ctx.fillStyle = LIVERY.teal;
  ctx.fillRect(Z(-0.34), X(0.12), 0.21 * m, 0.24 * m);
  // Upright for someone in front of the car, between the duct and the glass.
  plateNumber(ctx, Z(-1.36), X(0), 0.215 * m, 0.185 * m, Math.PI / 2);
  words(ctx, 'TIDEWAY', Z(-0.215), X(0), 0.062 * m, LIVERY.white, Math.PI / 2, 1.15, '900');
  ctx.restore();

  // From the side.
  for (const s of [1, -1] as const) {
    const Y = (y: number) => SIDE_Y[s] + (HIGH - y) * m;
    const on = (pts: P2[]): P2[] => pts.map(([z, y]) => [Z(z), Y(y)]);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, SIDE_Y[s], SIZE, (HIGH - LOW) * m);
    ctx.clip();
    for (const [a, b] of FLASH) fill(ctx, LIVERY.yellow, on([[slant(0.95) + a, 0.95], [slant(0.1) + a, 0.1], [slant(0.1) + b, 0.1], [slant(0.95) + b, 0.95]]));
    // Dark along the sill.
    fill(ctx, ROUND, on([[-0.95, 0.1], [-0.95, 0.27], [1.0, 0.27], [1.0, 0.1]]));
    // Seen from the garages' side the nose points right, so there the text is turned over: painted from behind.
    const way = s > 0 ? -1 : 1;
    ctx.save();
    ctx.translate(Z(-0.3), Y(0.56));
    ctx.scale(way, 1);
    plateNumber(ctx, 0, 0, 0.235 * m, 0.195 * m, 0);
    ctx.restore();
    words(ctx, 'TIDEWAY', Z(1.82), Y(0.585), 0.042 * m, LIVERY.white, 0, way * 1.1);
    ctx.restore();
  }

  const pane = ctx.createLinearGradient(0, PANE.y, 0, PANE.y + PANE.h);
  pane.addColorStop(0, '#26363e');
  pane.addColorStop(1, '#0c1418');
  round(ctx, pane, [[0, PANE.y - 6], [PANE.x + PANE.w + 8, PANE.y - 6], [PANE.x + PANE.w + 8, SIZE], [0, SIZE]], 1);
  ctx.fillStyle = '#04070a';
  ctx.fillRect(BLACK.x - 10, BLACK.y - 6, BLACK.w + 20, SIZE);
  return finish(c, 8);
}

/** Roughness over the atlas: gloss paint, a satin hood (it faces the lamps) and glass. */
export function createGt3Roughness(): CanvasTexture {
  const size = 512;
  const k = (SCALE * size) / SIZE;
  const [c, ctx] = canvas(size, size);
  const grey = (roughness: number) => `rgb(${Array(3).fill(Math.round(roughness * 255)).join()})`;
  ctx.fillStyle = grey(0.3);
  ctx.fillRect(0, 0, size, size);
  const satin = ctx.createLinearGradient(0, 0, 1.6 * k, 0);
  satin.addColorStop(0.5, grey(0.45));
  satin.addColorStop(1, grey(0.34));
  ctx.fillStyle = satin;
  ctx.fillRect(0, 0, 1.6 * k, 2 * HALF * k);
  ctx.fillStyle = grey(0.12);
  ctx.fillRect(0, ((PANE.y - 6) * size) / SIZE, size, size);
  const t = finish(c, 1);
  t.colorSpace = NoColorSpace;
  return t;
}
