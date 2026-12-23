import { add, clamp01, gridMesh, mul, num, rgb, smoothNormals, step, toSegment } from './hand-mesh.ts';
import { CLOTH_CORNER, CLOTH_LENGTH, CLOTH_WIDTH } from '../tools/values.ts';
import type { RawMesh, V3 } from './hand-mesh.ts';
import type { Capsule } from './hand-skeleton.ts';
import { openness } from './hand-glove.ts';

/**
 * Folded microfibre cloth under the wiping hand (mm, left-hand coordinates: mirror it with the hand).
 * One continuous sheet, folded twice like a letter: the free edge peeks out under the front fold, the
 * sides show three layers. The hand presses it flat; around the fingers it swells up again.
 */
export const CLOTH = {
  x0: -74,
  x1: 94,
  y0: 28,
  y1: 228,
  /** Thickness of one layer. */
  ply: 3.4,
  /** Height of the loose stack and the least it is pressed to. */
  loose: 15,
  pressed: 6,
  /** Height of the glass at the wrist and its slope towards the fingertips. */
  glass: -31,
  slope: -0.059,
};

/** The glass under the cloth: a gentle plane in hand coordinates with a droop to the sides. */
export function glassHeight(x: number, y: number): number {
  const dx = (x - 2) / 100;
  const dy = (y - 110) / 120;
  return CLOTH.glass + CLOTH.slope * y - 4.5 * dx * dx - 3 * dy * dy;
}

/** Lowest point of the hand above (x, y), or null beside it; and the distance to the hand in plan. */
export function handAbove(x: number, y: number, hand: readonly Capsule[]): { low: number | null; beside: number } {
  let low: number | null = null;
  let beside = Infinity;
  for (const c of hand) {
    const a: V3 = [c.a[0], c.a[1], 0];
    const b: V3 = [c.b[0], c.b[1], 0];
    const s = toSegment([x, y, 0], a, b);
    const r = num(c.ra, c.rb, s.t);
    beside = Math.min(beside, s.d - r);
    if (s.d < r) {
      const z = num(c.a[2], c.b[2], s.t) - Math.sqrt(r * r - s.d * s.d);
      if (low === null || z < low) low = z;
    }
  }
  return { low, beside };
}

/** Folds that run out from the pressing hand: start, direction, height and half width; one flank is steeper. */
const FOLDS: [x: number, y: number, angle: number, height: number, width: number][] = [
  [34, 166, 0.62, 18, 9],
  [6, 192, 0.05, 15, 8],
  [-26, 180, -0.55, 17, 9],
  [-42, 142, -1.15, 15, 9],
  [-50, 96, -1.75, 8, 8],
  [50, 122, 1.2, 15, 9],
  [58, 84, 1.75, 8, 8],
];

/** Height of the folds alone, 0 under the hand. */
function foldHeight(x: number, y: number, beside: number): number {
  let h = 0;
  for (const [cx, cy, a, k, w0] of FOLDS) {
    const ux = Math.sin(a);
    const uy = Math.cos(a);
    const along = (x - cx) * ux + (y - cy) * uy;
    // The crest wanders a little, so the folds do not look like rays.
    const across = (x - cx) * uy - (y - cy) * ux + 3.5 * Math.sin(along * 0.07 + cx);
    const w = (w0 + Math.max(0, along) * 0.06) * (across > 0 ? 1.0 : 1.35);
    h = Math.max(h, k * Math.exp(-((across / w) ** 2)) * step(-2, 22, along));
  }
  return h * step(0, 14, beside);
}

function stackHeight(x: number, y: number, hand: readonly Capsule[], calm = 1): { height: number; relief: number } {
  const { low, beside } = handAbove(x, y, hand);
  const folds = foldHeight(x, y, beside) * (0.3 + 0.7 * calm);
  let h = num(CLOTH.pressed + 1.5, CLOTH.loose, step(-4, 24, beside));
  h += folds;
  // The cloth bunches up a little ahead of the pushing fingertips.
  h += 4 * Math.exp(-(((beside - 13) / 6) ** 2)) * step(120, 185, y);
  h += 2 * Math.sin(x * 0.085 + y * 0.045) * step(6, 30, beside);
  if (low !== null) h = Math.max(CLOTH.pressed, Math.min(h, low - glassHeight(x, y)));
  return { height: h, relief: folds };
}

/** How far a point belongs to the loose corner that has flipped up ahead of the little finger (0..1). */
const flap = (x: number, y: number): number => step(0, 62, -x - 34 + (y - 182) * 0.9);

/** Lift of the loose corners: the one ahead of the little finger, and one trailing by the heel. */
function cornerLift(x: number, y: number): number {
  const a = step(18, 62, -x - 14 + (90 - y) * 0.35);
  return flap(x, y) ** 1.5 * 20 + a * a * 18;
}

/** The free rim hangs down where no corner lifts it. */
function droop(x: number, y: number): number {
  const front = step(196, 232, y) * (1 - flap(x, y));
  const side = step(66, 100, x);
  return 9 * front * (0.6 + 0.4 * Math.sin(x * 0.07 + 1)) + 8 * side * (0.6 + 0.4 * Math.sin(y * 0.06));
}

/** Uneven front edge (the fold) and back edge of the sheet. */
const frontEdge = (u: number) =>
  CLOTH.y1 - 6 + 9 * (u - 0.5) - 8 * Math.abs(u * 2 - 1) ** 5 + 3 * Math.sin(u * 5.2 + 0.4);
const backEdge = (u: number) => CLOTH.y0 - 7 * (u - 0.5) + 6 * Math.abs(u * 2 - 1) ** 5 + 4 * Math.sin(u * 5.3 + 2);

interface SheetPoint {
  p: V3;
  /** 0 in the valleys, 1 on the crest of a fold. */
  relief: number;
}

/** Position on the folded sheet: `u` across (0..1), layer 0 (bottom) to 2 (top), `t` along the hand, side of the ply. */
function sheetPoint(u: number, layer: number, t: number, up: number, hand: readonly Capsule[], pinch: number): SheetPoint {
  const skew = [4, -3, 0][Math.round(layer)] ?? 0;
  const y = num(backEdge(u), frontEdge(u), t);
  const tt = Math.min(1, Math.max(0, t));
  // The sides are not parallel and every ply ends a little differently.
  const left = 3 * Math.sin(tt * 4.4 + layer * 0.5) + skew - 5 * tt;
  const right = 3 * Math.sin(tt * 4.2 + 1.9 + layer * 0.5) - skew * 0.8 - 5 * (1 - tt);
  const roundEnds = 6 * Math.abs(tt * 2 - 1) ** 6;
  const x = num(CLOTH.x0 + left + roundEnds, CLOTH.x1 + right - roundEnds, u);
  const { height: T, relief } = stackHeight(x, y, hand, step(0, 0.14, Math.min(u, 1 - u)));
  // Plies fan open a little at the free sides.
  const open = 1 + 0.3 * step(0.82, 1, Math.abs(u * 2 - 1));
  const w = (layer + 0.5) / 3;
  const half = (Math.min(CLOTH.ply, (T / 3) * 0.9) / 2) * (1 - pinch * 0.94);
  const turned = flap(x, y) ** 2;
  const z = glassHeight(x, y) - droop(x, y) + cornerLift(x, y) + T * w * open + up * half;
  return { p: [x + 13 * turned, y - 13 * turned, z], relief: relief / 12 };
}

/** Rows of the top ply along the hand. */
const TOP = [0, 0.09, 0.18, 0.27, 0.35, 0.42, 0.485, 0.55, 0.61, 0.665, 0.715, 0.76, 0.805, 0.85, 0.89, 0.93, 0.965];
/** Rows of the faces between the plies: the same as the top ply, so that they follow it. */
const INNER = TOP.filter((t, i) => i > 0 && t < 0.92);

type Line = [layer: number, t: number, up: number, shade: number];

/** Outline of the folded sheet from the top hem, over the front fold, to the bottom hem and back. */
function outline(): Line[] {
  const inner = (layer: number, up: number, back: boolean): Line[] =>
    (back ? [...INNER].reverse() : INNER).map((t) => [layer, t, up, 0.65]);
  return [
    [2, -0.015, 0, 0.8],
    ...TOP.map((t): Line => [2, t, 1, t < 0.05 ? 0.86 : 1]),
    // Front fold: a half circle round the edges of layers 2 and 1.
    [1.9, 0.99, 1, 1], [1.5, 1.004, 0, 1], [1.1, 0.99, -1, 0.95], [1, 0.95, -1, 0.9],
    ...inner(1, -1, true),
    ...inner(0, 1, false),
    // The free edge of the bottom layer looks out under the fold.
    [0, 0.96, 1, 0.7], [0, 1.025, 1, 0.95], [0, 1.045, 0, 0.85], [0, 1.025, -1, 0.7],
    [0, 0.6, -1, 0.5], [0, 0.03, -1, 0.6],
    // Back fold between the bottom and the middle layer.
    [0.1, 0, -1, 0.7], [0.5, -0.02, 0, 0.8], [0.9, 0, 1, 0.8],
    ...inner(1, 1, false),
    [1, 0.93, 1, 0.9], [2, 0.93, -1, 0.9],
    ...inner(2, -1, true),
    [2, 0, -1, 0.7], [2, -0.015, 0, 0.8],
  ];
}

const COLOR = 0xffd052;
/** Columns across the sheet; the first and last two steps are the rounded rims. */
const COLUMNS = [0, 0.012, 0.045, ...Array.from({ length: 18 }, (_, i) => 0.0875 + (i / 17) * 0.825), 0.955, 0.988, 1];
/** Between the plies only the outer 8 mm can be seen; the rest is left out. */
const RIM = 2;

export interface ClothMesh extends RawMesh {
  nor: Float32Array;
  /** Triangles of the first `topTriangles` entries belong to the visible top ply. */
  topTriangles: number;
  /**
   * The same vertices spread flat for wiping: across and along the cloth from its middle, and height above
   * the glass (mm), with the outline that `src/tools/wipe.ts` cleans.
   */
  flat: number[];
  /** Vertex colours without the shade of the hand. */
  plain: number[];
}

/** Half the width of the flat cloth, `along` mm from its middle: the rounded rectangle of the wipe. */
export function flatHalf(along: number): number {
  const corner = Math.abs(along) - (CLOTH_WIDTH / 2 - CLOTH_CORNER);
  const half = CLOTH_LENGTH / 2;
  return corner <= 0 ? half : half - CLOTH_CORNER + Math.sqrt(Math.max(0, CLOTH_CORNER ** 2 - corner ** 2));
}

/** Thickness of one ply of the pressed cloth (mm). */
const PRESSED_PLY = 1.6;

/** A vertex of the flat cloth. Soft waves that look the same half a turn on, as the cloth itself does. */
function flatPoint(u: number, layer: number, t: number, up: number, pinch: number): V3 {
  const along = (clamp01(t) - 0.5) * CLOTH_WIDTH;
  const across = (u * 2 - 1) * flatHalf(along);
  const rim = Math.min(1, (100 - Math.abs(along)) / 12, (flatHalf(along) - Math.abs(across)) / 12);
  const waves = Math.cos(along * 0.075 + across * 0.05) * Math.cos(across * 0.09 - along * 0.02);
  const top = layer > 1.5 && up > 0 ? 1.3 * (1 + waves) * Math.max(0, rim) : 0;
  return [across, along, (layer + 0.5 + (up / 2) * (1 - pinch)) * PRESSED_PLY + top];
}

export function clothMesh(hand: readonly Capsule[]): ClothMesh {
  const line = outline();
  const base = rgb(COLOR);
  const points = COLUMNS.map((u, r) => {
    const rim = Math.min(r, COLUMNS.length - 1 - r);
    const pinch = rim === 0 ? 1 : rim === 1 ? 0.3 : 0;
    return line.map(([layer, t, up]) => sheetPoint(u, layer, t, up, hand, pinch));
  });
  const flat = COLUMNS.flatMap((u, r) => {
    const rim = Math.min(r, COLUMNS.length - 1 - r);
    return line.flatMap(([layer, t, up]) => flatPoint(u, layer, t, up, rim === 0 ? 1 : 0));
  });
  const m = gridMesh(
    points.map((row) => row.map((q) => q.p)),
    (r, k) => [COLUMNS[r] as number, (line[k] as Line)[1]],
    (r, k) => {
      const [layer, , up, shade] = line[k] as Line;
      const relief = layer === 2 && up > 0 ? num(0.74, 1.12, clamp01(((points[r] as SheetPoint[])[k] as SheetPoint).relief)) : 1;
      return mul(base, shade * relief);
    },
  );
  const covered = ([layer, t, up]: Line) => (layer === 2 && up < 0) || layer === 1 || (layer === 0 && up > 0 && t < 0.97);
  const top: number[] = [];
  const rest: number[] = [];
  const w = line.length - 1;
  for (let q = 0; q < m.idx.length / 6; q++) {
    const row = Math.floor(q / w);
    const a = line[q % w] as Line;
    const b = line[(q % w) + 1] as Line;
    const quad = m.idx.slice(q * 6, q * 6 + 6);
    if (a[0] === 2 && b[0] === 2 && a[2] > 0 && b[2] > 0) top.push(...quad);
    // The underside lies on the glass or points away from the player.
    else if (a[0] === 0 && b[0] === 0 && a[2] < 0 && b[2] < 0) continue;
    else if (covered(a) && covered(b) && row >= RIM && row < COLUMNS.length - 1 - RIM) continue;
    else rest.push(...quad);
  }
  // The front fold is open at both sides: close it with a small cap on vertices of its own, for a crisp edge.
  const bend = line.flatMap(([layer, t], k) => (layer >= 1 && t >= 0.93 ? [k] : []));
  for (const r of [0, COLUMNS.length - 1]) {
    const first = m.pos.length / 3;
    for (const k of bend) {
      const v = (r * line.length + k) * 3;
      for (let c = 0; c < 3; c++) {
        m.pos.push(m.pos[v + c] as number);
        flat.push(flat[v + c] as number);
        m.col.push((base[c] as number) * 0.85);
      }
      m.uv.push(COLUMNS[r] as number, (line[k] as Line)[1]);
    }
    for (let i = 1; i < bend.length - 1; i++) rest.push(first, ...(r ? [first + i, first + i + 1] : [first + i + 1, first + i]));
  }
  // A coarse floor in place of the underside, so that gaps between the plies show cloth and not the scene.
  const floor = m.pos.length / 3;
  for (let i = 0; i <= 3; i++) {
    for (let j = 0; j <= 2; j++) {
      const [u, t] = [num(0.03, 0.97, i / 3), num(0.02, 0.97, j / 2)];
      m.pos.push(...sheetPoint(u, 0, t, -1, hand, 0).p);
      flat.push(...flatPoint(u, 0, t, -1, 0));
      m.col.push(...mul(base, 0.6));
      m.uv.push(u, t);
      const a = floor + i * 3 + j;
      if (i < 3 && j < 2) rest.push(a, a + 3, a + 4, a, a + 4, a + 1);
    }
  }
  m.idx = [...top, ...rest];
  const nor = smoothNormals(m.pos, m.idx);
  const plain = [...m.col];
  for (let i = 0; i < m.pos.length; i += 3) {
    const p: V3 = [m.pos[i] as number, m.pos[i + 1] as number, m.pos[i + 2] as number];
    const n: V3 = [nor[i] as number, nor[i + 1] as number, nor[i + 2] as number];
    const o = openness(add(p, n), n, hand);
    for (let c = 0; c < 3; c++) m.col[i + c] = (m.col[i + c] as number) * num(0.25, 1, o);
  }
  return { ...m, nor, topTriangles: top.length / 3, flat, plain };
}
