import { Float32BufferAttribute, NoColorSpace } from 'three';
import type { BufferGeometry, CanvasTexture } from 'three';
import type { Field } from '../cut.ts';
import type { P2 } from '../loft.ts';
import { LIVERY, canvas, finish } from '../textures.ts';

/*
 * The livery of the Hypercar: the team's teal and yellow. One atlas, painted in plan and in side view: a face is
 * painted by the view that it lies flatter to.
 */

const SIZE = 2048;
/** Pixels per metre. */
const SCALE = 384;
const Z0 = -2.58;
/** Half the width of the view from above, and the height of a view from the side. */
const HALF = 1.02;
const HIGH = 1.19;
const TOP_Y = 0;
const SIDE_Y = { [1]: 2 * HALF * SCALE + 4, [-1]: (2 * HALF + HIGH) * SCALE + 8 };
/** The band over the glass is read from close by: a place of its own, larger. */
const BAND_BOX = { x0: -0.36, x1: 0.36, z0: -0.91, z1: -0.67, y: 1704, scale: 1400 };
const SWATCH = { x: 1040, y: 1720, size: 40 };
/** Bare carbon and the matt black of the cowl: bluish, as the lamps and the sun give it a warm sheen. */
export const CARBON_HEX = 0x111a21;
const CARBON = '#111a21';
/** The mesh of the vents before the glass is seen from close by, too. */
const MESH_BOX = { x0: 0.04, z0: -1.45, y: 1770, x: 1040, wide: 0.24, high: 0.17, scale: 1500 };
export const meshUv = (x: number, z: number) => uvOf(MESH_BOX.x + (x - MESH_BOX.x0) * MESH_BOX.scale, MESH_BOX.y + (z - MESH_BOX.z0) * MESH_BOX.scale);

/** Where the canopy carries the team's name, in front of this line; positive inside. */
const bandEnd = (x: number) => -0.722 + 0.16 * x * x;
export const BAND: Field = (x, y, z) => Math.min(bandEnd(x) - z, 0.35 - Math.abs(x), y - 0.86);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const uvOf = (x: number, y: number): [number, number] => [clamp01(x / SIZE), 1 - clamp01(y / SIZE)];
const topUv = (x: number, z: number) => uvOf((z - Z0) * SCALE, TOP_Y + (HALF - x) * SCALE);
export const sideUv = (side: 1 | -1, z: number, y: number) => uvOf((z - Z0) * SCALE, SIDE_Y[side] + (HIGH - y) * SCALE);
const bandUv = (x: number, z: number) => uvOf((x - BAND_BOX.x0) * BAND_BOX.scale, BAND_BOX.y + (z - BAND_BOX.z0) * BAND_BOX.scale);
/** Bare carbon. */
export const carbonUv = (): [number, number] => uvOf(SWATCH.x + SWATCH.size / 2, SWATCH.y + SWATCH.size / 2);

/** Gives every triangle its place in the atlas. */
export function project(g: BufferGeometry, view?: 'band'): BufferGeometry {
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const [ax, ay, az] = [p.getX(i), p.getY(i), p.getZ(i)];
    const [ux, uy, uz] = [p.getX(i + 1) - ax, p.getY(i + 1) - ay, p.getZ(i + 1) - az];
    const [vx, vy, vz] = [p.getX(i + 2) - ax, p.getY(i + 2) - ay, p.getZ(i + 2) - az];
    // The inner slopes of the arches, and their shoulders beside the cabin, belong to the view from above.
    const nx = uy * vz - uz * vy;
    const flank = nx * ax > 0 && !(Math.abs(ax) > 0.6 && ay > 0.56 && az < -0.8) && Math.abs(nx) > Math.abs(uz * vx - ux * vz) * 1.15;
    for (let k = i; k < i + 3; k++) {
      const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)];
      uv.set(view === 'band' ? bandUv(x, z) : flank ? sideUv(x > 0 ? 1 : -1, z, y) : topUv(x, z), k * 2);
    }
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

const COWL_BLACK = '#0a1720';
/** The dark panel in front of the glass, half its width by z. */
const COWL: P2[] = [[0.24, -1.735], [0.28, -1.7], [0.318, -1.42], [0.348, -1.3], [0.38, -1.16], [0.385, -0.8], [0.25, -0.8], [0.25, -0.9], [0, -0.9], [0, -1.735]];
/** The dark glasshouse on the flank of the cabin (z, y), and the window in its door. */
const HOUSE: P2[] = [
  [-1.35, 0.6], [-0.95, 0.605], [-0.5, 0.612], [-0.12, 0.632], [0.02, 0.665], [0.17, 0.735], [0.2, 0.775], [0.14, 0.82], [0.05, 0.885], [-0.02, 0.905], [-0.5, 0.905],
  [-0.7, 0.9], [-0.84, 0.98], [-1.35, 0.98],
];
const WINDOW: P2[] = [[-0.5, 0.665], [-0.53, 0.7], [-0.5, 0.79], [-0.44, 0.87], [-0.4, 0.882], [-0.04, 0.882], [-0.015, 0.865], [-0.015, 0.76], [-0.05, 0.72], [-0.14, 0.672], [-0.18, 0.665]];

/**
 * The flash: one straight slant from the roof down over the flank to the sill, by its front edge at a height, and the
 * same edge in the view from above on the deck and on the roof. Both views meet on it, so that it has no step.
 */
const slant = (y: number) => 0.06 + 0.75 * (0.8 - y);
// The heights are those of the deck (`rearSkin`) with the hollow fold at the cabin, at its front edge and further back.
const onDeck = (heights: P2[]) => heights.map(([x, y]): P2 => [x, slant(y)]);
const DECK = onDeck([[0.36, 0.58], [0.41, 0.544], [0.42, 0.524], [0.43, 0.511], [0.445, 0.499], [0.47, 0.489], [0.6, 0.488], [0.8, 0.5], [0.88, 0.495], [0.92, 0.474], [1.02, 0.4]]);
const DECK_BACK = onDeck([[0.36, 0.58], [0.4, 0.516], [0.42, 0.498], [0.44, 0.489], [0.47, 0.486], [0.55, 0.494], [0.7, 0.515], [0.8, 0.522], [0.88, 0.513], [0.92, 0.492], [0.95, 0.46], [1.02, 0.44]]);
const ROOF: P2[] = [[0, -0.24], [0.16, -0.21], [0.26, -0.11], [0.32, slant(0.88)], [0.4, slant(0.78)]];
/** The band and the stripe behind it. */
const FLASH = [[0, 0.28], [0.315, 0.35]] as const;

type Paint = CanvasRenderingContext2D;

function fill(ctx: Paint, colour: string, pts: P2[]): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** A closed line through points, rounded at every one. */
function round(ctx: Paint, colour: string | CanvasGradient, pts: P2[], r: number): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts.at(-1) as P2, pts[0] as P2);
  ctx.moveTo(...start);
  pts.forEach((p, i) => ctx.arcTo(...p, ...mid(p, pts[(i + 1) % pts.length] as P2), r));
  ctx.closePath();
  ctx.fill();
}

const FONT = 'system-ui, sans-serif';

function words(ctx: Paint, text: string, x: number, y: number, tall: number, colour: string, turn = 0, stretch = 1, style = '800'): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(stretch, 1);
  ctx.font = `${style} ${tall / 0.72}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour;
  ctx.fillText(text, 0, tall / 2);
  ctx.restore();
}

/** The race number on an oval plate; `a` and `b` are its half axes along and across the text. */
function plateNumber(ctx: Paint, x: number, y: number, a: number, b: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  for (const [k, colour] of [[1, LIVERY.yellow], [0.92, LIVERY.grey], [0.88, LIVERY.white]] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(0, 0, a * k, b - a * (1 - k), 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  words(ctx, LIVERY.number, 0, 0, b * 0.86, LIVERY.tealDark, 0, 1.25, '900');
  ctx.restore();
}

export function createHyperLivery(): CanvasTexture {
  const [c, ctx] = canvas(SIZE, SIZE);
  ctx.fillStyle = LIVERY.teal;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const m = SCALE;
  const Z = (z: number) => (z - Z0) * m;

  // From above: the nose at the left, the garages' side (+x) at the top.
  const X = (x: number) => TOP_Y + (HALF - x) * m;
  const at = (pts: P2[], s = 1): P2[] => pts.map(([x, z]) => [Z(z), X(s * x)]);
  for (const s of [-1, 1]) {
    // Two stripes over hood, roof and engine cover, as on the team's other car.
    fill(ctx, LIVERY.yellow, at([[0.045, Z0], [0.085, Z0], [0.085, 2.6], [0.045, 2.6]], s));
    // A line along the crest of the front arch, fading out over the lamps.
    fill(ctx, LIVERY.yellow, at([[0.888, -2.16], [0.9, -1.9], [0.902, -1.55], [0.898, -1.35], [0.888, -1.19], [0.886, -1.35], [0.888, -1.55], [0.884, -1.9]], s));
    // The flash from the flank runs over the deck to the cabin.
    for (const [a, b] of FLASH) fill(ctx, LIVERY.yellow, at([...(a ? DECK_BACK : DECK).map(([x, z]): P2 => [x, z + a]), ...[...DECK_BACK].reverse().map(([x, z]): P2 => [x, z + b])], s));
    // A dark panel along the light bar.
    fill(ctx, LIVERY.tealDark, at([[0.43, -2.41], [0.55, -2.375], [0.7, -2.305], [0.82, -2.235], [0.9, -2.175], [0.9, -2.03], [0.82, -2.09], [0.7, -2.16], [0.55, -2.235], [0.46, -2.275]], s));
    round(ctx, COWL_BLACK, at(COWL, s), 0.04 * m);
    fill(ctx, LIVERY.grey, at([[0, 2.515], [1, 2.515], [1, 2.6], [0, 2.6]], s));
    // And on over the roof, up to the intake.
    for (const [a, b] of FLASH) fill(ctx, LIVERY.yellow, at([...ROOF.map(([x, z]): P2 => [x, z + a]), ...[...ROOF].reverse().map(([x, z]): P2 => [x, z + b])], s));
    // Panel gaps: hood to arch, and across the deck.
    ctx.strokeStyle = LIVERY.tealDark;
    ctx.lineWidth = 0.006 * m;
    for (const line of [[[0.49, -1.3], [0.49, -1.95], [0.4, -2.2], [0.4, -2.45]], [[0.4, 0.62], [0.96, 0.62]], [[0.44, -0.62], [0.94, -0.62]], [[0.47, -1.02], [0.6, -1.0], [0.66, -0.93], [0.68, -0.62]]] as P2[][]) {
      ctx.beginPath();
      at(line, s).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.stroke();
    }
    words(ctx, 'TIDEWAY', Z(-2.222), X(s * 0.675), 0.05 * m, LIVERY.white, Math.PI / 2 + s * 0.44, 1.15);
  }
  // Upright for someone in front of the car.
  plateNumber(ctx, Z(-2.145), X(0), 0.3 * m, 0.262 * m, Math.PI / 2);
  // The line of the fin down the middle of the hood.
  fill(ctx, CARBON, at([[-0.005, -2.44], [0.005, -2.44], [0.005, -1.73], [-0.005, -1.73]]));

  // From the side.
  for (const s of [1, -1] as const) {
    const Y = (y: number) => SIDE_Y[s] + (HIGH - y) * m;
    const on = (pts: P2[]): P2[] => pts.map(([z, y]) => [Z(z), Y(y)]);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, SIDE_Y[s], SIZE, HIGH * m);
    ctx.clip();
    // The flash: from the cabin's edge down over the shoulder, and back along the sill.
    for (const [a, b] of FLASH) fill(ctx, LIVERY.yellow, on([[slant(1.05) + a, 1.05], [slant(0.1) + a, 0.1], [slant(0.1) + b, 0.1], [slant(1.05) + b, 1.05]]));
    round(ctx, CARBON, on(HOUSE), 0.03 * m);
    round(ctx, LIVERY.grey, on(WINDOW.map(([z, y]): P2 => [z + (z + 0.26) * 0.05, y + (y - 0.77) * 0.1])), 0.04 * m);
    const pane = ctx.createLinearGradient(Z(-0.5), Y(0.66), Z(-0.3), Y(0.9));
    pane.addColorStop(0, '#131d22');
    pane.addColorStop(1, '#34474f');
    round(ctx, pane, on(WINDOW), 0.035 * m);
    // Seam of the door and the engine cover.
    ctx.strokeStyle = LIVERY.tealDark;
    ctx.lineWidth = 0.006 * m;
    for (const line of [[[0.28, 1.1], [0.28, 0.5]], [[-0.62, 0.5], [-0.62, 0.2]], [[0.62, 0.5], [0.62, 0.15]]] as P2[][]) {
      ctx.beginPath();
      on(line).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.stroke();
    }
    // Seen from the garages' side the nose points right, so there the text is turned over: painted from behind.
    const way = s > 0 ? -1 : 1;
    const write = (text: string, z: number, y: number, tall: number, colour: string, stretch = 1) => words(ctx, text, Z(z), Y(y), tall * m, colour, 0, way * stretch);
    ctx.save();
    ctx.translate(Z(-0.44), Y(0.315));
    ctx.scale(way, 1);
    plateNumber(ctx, 0, 0, 0.165 * m, 0.118 * m, 0);
    ctx.restore();
    write('TIDEWAY', 0.95, 0.4, 0.054, LIVERY.white, 1.1);
    // End plate of the wing: carbon with a yellow band.
    fill(ctx, CARBON, on([[1.35, 1.2], [2.6, 1.2], [2.6, 0.79], [1.35, 0.79]]));
    fill(ctx, LIVERY.yellow, on([[1.62, 0.92], [1.74, 1.0], [2.6, 1.0], [2.6, 0.92]]));
    fill(ctx, LIVERY.yellow, on([[1.755, 1.012], [1.77, 1.024], [2.6, 1.024], [2.6, 1.012]]));
    write('TIDEWAY', 2.22, 1.09, 0.056, LIVERY.white, 1.1);
    ctx.restore();
  }

  // The band over the glass: dark, with the name for someone on the hood.
  const { x0, x1, z0, z1, y, scale } = BAND_BOX;
  const w = (x1 - x0) * scale;
  ctx.fillStyle = CARBON;
  ctx.fillRect(0, y, w + 4, (z1 - z0) * scale);
  words(ctx, 'TIDEWAY', w / 2, y + (-0.785 - z0) * scale, 0.052 * scale, LIVERY.yellow, Math.PI, 1.15, '900');

  // The mesh: wires crossing on black, a little deeper towards the glass. Any lighter and it is a pale sheet from afar.
  const { x: mx, y: my, wide, high, scale: ms } = MESH_BOX;
  const [mw, mh] = [wide * ms, high * ms];
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, mw, mh);
  ctx.clip();
  ctx.fillStyle = '#010203';
  ctx.fillRect(mx, my, mw, mh);
  const wire = ctx.createLinearGradient(0, my, 0, my + mh);
  wire.addColorStop(0.1, '#2b373e');
  wire.addColorStop(0.75, '#10171b');
  ctx.strokeStyle = wire;
  ctx.lineWidth = 0.0012 * ms;
  const step = 0.0066 * ms;
  ctx.beginPath();
  for (let d = -mh; d < mw; d += step) {
    ctx.moveTo(mx + d, my);
    ctx.lineTo(mx + d + mh, my + mh);
    ctx.moveTo(mx + d + mh, my);
    ctx.lineTo(mx + d, my + mh);
  }
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = CARBON;
  ctx.fillRect(SWATCH.x, SWATCH.y, SWATCH.size, SWATCH.size);
  return finish(c, 8);
}

/** Roughness over the atlas: gloss paint, a satin nose (it faces the lamps) and matt carbon. */
export function createHyperRoughness(): CanvasTexture {
  const size = 512;
  const k = (SCALE * size) / SIZE;
  const [c, ctx] = canvas(size, size);
  const grey = (roughness: number) => `rgb(${Array(3).fill(Math.round(roughness * 255)).join()})`;
  ctx.fillStyle = grey(0.3);
  ctx.fillRect(0, 0, size, size);
  const Z = (z: number) => (z - Z0) * k;
  const satin = ctx.createLinearGradient(Z(-2.1), 0, Z(-1.3), 0);
  satin.addColorStop(0, grey(0.55));
  satin.addColorStop(1, grey(0.34));
  ctx.fillStyle = satin;
  ctx.fillRect(0, 0, Z(-1.2), 2 * HALF * k);
  const X = (x: number) => (HALF - x) * k;
  for (const s of [-1, 1]) {
    fill(ctx, grey(0.62), COWL.map(([x, z]) => [Z(z), X(s * x)]));
  }
  ctx.fillStyle = grey(0.6);
  for (const s of [1, -1] as const) ctx.fillRect(Z(1.35), (SIDE_Y[s] * size) / SIZE, size, 0.34 * k);
  ctx.fillRect(0, (BAND_BOX.y * size) / SIZE, size, size);
  // The mesh has no sheen of its own.
  ctx.fillStyle = grey(1);
  ctx.fillRect((MESH_BOX.x * size) / SIZE, (MESH_BOX.y * size) / SIZE, (MESH_BOX.wide * MESH_BOX.scale * size) / SIZE, (MESH_BOX.high * MESH_BOX.scale * size) / SIZE);
  const t = finish(c, 1);
  t.colorSpace = NoColorSpace;
  return t;
}
