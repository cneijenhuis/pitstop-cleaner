import { add, gridMesh, num, rgb, smoothNormals, step, toSegment } from './hand-mesh.ts';
import type { RawMesh, V3 } from './hand-mesh.ts';
import type { Capsule } from './hand-skeleton.ts';
import { openness } from './hand-glove.ts';

/**
 * Folded microfibre cloth under the wiping hand (mm, left-hand coordinates: mirror it with the hand).
 * One continuous sheet, folded twice like a letter: the free edge peeks out under the front fold, the
 * sides show three layers. The hand presses it flat; around the fingers it swells up again.
 */
export const CLOTH = {
  x0: -76,
  x1: 98,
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

/** Soft creases that run out from the pressing fingertips. */
const CREASES: [x: number, y: number, angle: number, height: number][] = [
  [30, 180, 0.5, 9],
  [0, 198, -0.16, 7],
  [-36, 158, -0.8, 9],
  [48, 128, 1.1, 8],
  [-46, 112, -1.45, 6],
];

function stackHeight(x: number, y: number, hand: readonly Capsule[]): number {
  const { low, beside } = handAbove(x, y, hand);
  let h = num(CLOTH.pressed + 1.5, CLOTH.loose, step(-4, 24, beside));
  for (const [cx, cy, a, k] of CREASES) {
    const ux = Math.sin(a);
    const uy = Math.cos(a);
    const along = (x - cx) * ux + (y - cy) * uy;
    const across = (x - cx) * uy - (y - cy) * ux;
    const w = 6.5 + Math.max(0, along) * 0.1;
    h += k * Math.exp(-((across / w) ** 2)) * step(-4, 18, along) * step(5, 20, beside + 8);
  }
  // The cloth bunches up a little ahead of the pushing fingertips.
  h += 6 * Math.exp(-(((beside - 15) / 7) ** 2)) * step(120, 185, y);
  h += 2.4 * Math.sin(x * 0.085 + y * 0.045) * step(6, 30, beside);
  if (low !== null) h = Math.max(CLOTH.pressed, Math.min(h, low - glassHeight(x, y)));
  return h;
}

/** How far a point belongs to the loose corner that has flipped up ahead of the little finger (0..1). */
const flap = (x: number, y: number): number => step(0, 62, -x - 34 + (y - 182) * 0.9);

/** Lift of the loose corners: the one ahead of the little finger, and one trailing by the heel. */
function cornerLift(x: number, y: number): number {
  const a = step(18, 62, -x - 14 + (90 - y) * 0.35);
  return flap(x, y) ** 1.5 * 28 + a * a * 18;
}

/** The free rim hangs down where no corner lifts it. */
function droop(x: number, y: number): number {
  const front = step(196, 232, y) * (1 - flap(x, y));
  const side = step(66, 100, x);
  return 9 * front * (0.6 + 0.4 * Math.sin(x * 0.07 + 1)) + 8 * side * (0.6 + 0.4 * Math.sin(y * 0.06));
}

/** Position on the folded sheet: `u` across (0..1), layer 0 (bottom) to 2 (top), `t` along the hand, side of the ply. */
function sheetPoint(u: number, layer: number, t: number, up: number, hand: readonly Capsule[], pinch: number): V3 {
  const skew = [3, -2.5, 0][Math.round(layer)] ?? 0;
  const front = CLOTH.y1 - 7 * Math.abs(u * 2 - 1) ** 5 + 3.2 * Math.sin(u * 7.1 + 0.6);
  const back = CLOTH.y0 + 6 * Math.abs(u * 2 - 1) ** 5 + 3 * Math.sin(u * 5.3 + 2);
  const y = num(back, front, t);
  const tt = Math.min(1, Math.max(0, t));
  const wave0 = 3 * Math.sin(tt * 6.4 + layer * 0.7) + skew;
  const wave1 = 2.8 * Math.sin(tt * 5.2 + 1.9 + layer * 0.9) - skew * 0.8;
  const roundEnds = 5 * Math.abs(tt * 2 - 1) ** 6;
  const x = num(CLOTH.x0 + wave0 + roundEnds, CLOTH.x1 + wave1 - roundEnds, u);
  const T = stackHeight(x, y, hand);
  // Plies fan open a little at the free sides.
  const open = 1 + 0.35 * step(0.82, 1, Math.abs(u * 2 - 1));
  const w = (layer + 0.5) / 3;
  const half = (Math.min(CLOTH.ply, (T / 3) * 0.94) / 2) * (1 - pinch * 0.94);
  // Faces between the plies stay clear of the outer ones; only their rims are ever seen.
  const inner = (layer > 1.5 && up < 0) || (layer > 0.5 && layer < 1.5) || (layer < 0.5 && up > 0);
  const tuck = inner ? step(0.04, 0.16, Math.min(u, 1 - u)) * step(0.0, 0.12, t) * step(0, 0.12, 0.97 - t) : 0;
  const lift = cornerLift(x, y);
  // The two upper plies turn over together; the lowest one stays behind.
  const curl = flap(x, y) ** 2 * (layer < 0.5 ? 0.4 : 1);
  const stack = T * w * open + up * half;
  const z = glassHeight(x, y) - droop(x, y) + lift * (layer < 0.5 ? 0.5 : 1) + num(stack, T * 0.3, tuck);
  return [x + 13 * curl, y - 13 * curl, z];
}

/** Outline of the folded sheet as (layer, t, side) from the top hem, over the fold, to the bottom hem and back. */
function outline(): [layer: number, t: number, up: number, colour: number][] {
  const out: [number, number, number, number][] = [];
  const top = [0, 0.1, 0.2, 0.3, 0.4, 0.48, 0.55, 0.62, 0.68, 0.74, 0.79, 0.835, 0.88, 0.92, 0.965];
  out.push([2, -0.015, 0, 0.8]);
  for (const t of top) out.push([2, t, 1, t < 0.05 ? 0.86 : 1]);
  // Front fold: a half circle round the edges of layers 2 and 1.
  out.push([1.9, 0.99, 1, 1], [1.5, 1.004, 0, 1], [1.1, 0.99, -1, 0.92], [1, 0.95, -1, 0.7]);
  // Under the middle layer, back fold round the bottom layer.
  out.push([1, 0.85, -1, 0.5], [1, 0.7, -1, 0.5], [1, 0.55, -1, 0.5], [1, 0.35, -1, 0.5], [1, 0.1, -1, 0.5],
    [0, 0.1, 1, 0.5], [0, 0.35, 1, 0.5], [0, 0.55, 1, 0.5], [0, 0.7, 1, 0.5], [0, 0.85, 1, 0.5]);
  // The free edge of the bottom layer looks out under the fold.
  out.push([0, 0.96, 1, 0.75], [0, 1.02, 1, 0.95], [0, 1.037, 0, 0.85], [0, 1.02, -1, 0.7]);
  out.push([0, 0.6, -1, 0.5], [0, 0.03, -1, 0.6], [0.1, 0.0, -1, 0.7], [0.5, -0.02, 0, 0.8], [0.9, 0.0, 1, 0.8]);
  // Between the middle and the top layer, back to the hem.
  out.push([1, 0.1, 1, 0.5], [1, 0.35, 1, 0.5], [1, 0.55, 1, 0.5], [1, 0.7, 1, 0.5], [1, 0.85, 1, 0.5],
    [2, 0.85, -1, 0.5], [2, 0.7, -1, 0.5], [2, 0.55, -1, 0.5], [2, 0.35, -1, 0.5], [2, 0.08, -1, 0.55], [2, 0, -1, 0.7], [2, -0.015, 0, 0.8]);
  return out;
}

const COLOR = 0xf6c62f;

export function clothMesh(hand: readonly Capsule[]): RawMesh & { nor: Float32Array } {
  const line = outline();
  const us = [0, 0.012, 0.045, 0.09, 0.14, 0.19, 0.24, 0.29, 0.345, 0.4, 0.455, 0.51, 0.565, 0.62, 0.675, 0.73, 0.785, 0.84, 0.895, 0.95, 0.988, 1];
  const base = rgb(COLOR);
  const rows = us.map((u) => {
    const edge = Math.min(u, 1 - u);
    const pinch = edge <= 0 ? 1 : edge < 0.02 ? 0.3 : 0;
    return line.map(([layer, t, up]) => sheetPoint(u, layer, t, up, hand, pinch));
  });
  const m = gridMesh(
    rows,
    (r, k) => [((rows[r] as V3[])[k] as V3)[0] / 64, ((rows[r] as V3[])[k] as V3)[1] / 64],
    (_, k) => {
      const c = (line[k] as [number, number, number, number])[3];
      return [base[0] * c, base[1] * c, base[2] * c];
    },
  );
  // The faces deep between the plies can never be seen: keep them only along the open sides.
  const w = line.length;
  const deep = (k: number) => {
    const [a, b] = [line[k], line[k + 1]] as [number, number, number, number][];
    const inner = (l: number, up: number) => (l === 2 && up < 0) || l === 1 || (l === 0 && up > 0);
    return a !== undefined && b !== undefined && a[0] === b[0] && inner(a[0], a[2]) && inner(b[0], b[2]) && Math.min(a[1], b[1]) >= 0.08 && Math.max(a[1], b[1]) <= 0.85;
  };
  const hidden = line.map((_, k) => deep(k));
  const kept: number[] = [];
  for (let t = 0; t < m.idx.length; t += 6) {
    const row = Math.floor(t / 6 / (w - 1));
    const k = (t / 6) % (w - 1);
    if (hidden[k] && row > 3 && row < rows.length - 5) continue;
    kept.push(...m.idx.slice(t, t + 6));
  }
  m.idx = kept;
  const nor = smoothNormals(m.pos, m.idx);
  for (let i = 0; i < m.pos.length; i += 3) {
    const p: V3 = [m.pos[i] as number, m.pos[i + 1] as number, m.pos[i + 2] as number];
    const n: V3 = [nor[i] as number, nor[i + 1] as number, nor[i + 2] as number];
    const o = openness(add(p, n), n, hand);
    for (let c = 0; c < 3; c++) m.col[i + c] = (m.col[i + c] as number) * num(0.25, 1, o);
  }
  return { ...m, nor };
}
