import { onShape } from '../cars/current.ts';
import type { SightZone } from './sight-zone.ts';
import { driverZone } from './sight-zone.ts';
import { MAX_W, CELL_COUNT, CELL_MM, DirtGrid, GLASS_CELLS, GLASS_MASK, GRID_H, GRID_W, cellAt, cellCentre } from './grid.ts';
import { markStart } from './measure.ts';
import { mulberry32, noise } from './random.ts';

/*
 * All shapes are worked out in millimetres on the unrolled glass (x = u, y = v towards the roof), so that
 * marks are round. Only integer arithmetic, sqrt and basic operations decide a cell.
 */

type Rand = () => number;

const between = (r: Rand, lo: number, hi: number) => lo + (hi - lo) * r();
const clamp01 = (v: number) => (v > 0 ? Math.min(v, 1) : 0);

/** Lowest and highest glass row of every column (-1 where there is none). */
const BOTTOM = new Int16Array(MAX_W).fill(-1);
const TOP = new Int16Array(MAX_W).fill(-1);
/** Distance of every glass cell from the edge of the glass, in cells (chamfer distance). */
function edgeDistance(): Float32Array {
  const d = new Float32Array(CELL_COUNT);
  for (const c of GLASS_CELLS) d[c] = 1000;
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= GRID_W || j >= GRID_H ? 0 : d[j * GRID_W + i]!);
  for (const step of [1, -1]) {
    for (let n = 0; n < CELL_COUNT; n++) {
      const c = step === 1 ? n : CELL_COUNT - 1 - n;
      if (!GLASS_MASK[c]) continue;
      const i = c % GRID_W;
      const j = Math.floor(c / GRID_W);
      d[c] = Math.min(
        d[c]!,
        at(i - step, j) + 1,
        at(i, j - step) + 1,
        at(i - step, j - step) + 1.4,
        at(i + step, j - step) + 1.4,
      );
    }
  }
  return d;
}
let EDGE_DISTANCE: Float32Array;

/** Where bugs hit: the lower middle of the glass, by the position across and the height within the column. */
function bugDensity(cell: number): number {
  const i = cell % GRID_W;
  const across = (2 * (i + 0.5)) / GRID_W - 1;
  const t = (Math.floor(cell / GRID_W) - BOTTOM[i]!) / (TOP[i]! - BOTTOM[i]! + 1);
  // Few right at the edges, where the frame shields the glass.
  const edge = Math.min(1, (EDGE_DISTANCE[cell]! - 0.5) / 6);
  return (1 - 0.8 * across * across) * (0.06 + 0.94 * (1 - t) * (1 - t)) * edge;
}

/**
 * Draws glass cells in proportion to where bugs hit. It knows nothing of the sight zone: a zone with more
 * or fewer bugs than its surroundings would give it away.
 */
let drawBugCell: (r: Rand) => number;
function bugCells(): (r: Rand) => number {
  const sums: number[] = [];
  let mass = 0;
  for (const c of GLASS_CELLS) sums.push((mass += bugDensity(c)));
  return (r: Rand): number => {
    const want = r() * mass;
    let lo = 0;
    let hi = sums.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sums[mid]! > want) hi = mid;
      else lo = mid + 1;
    }
    return GLASS_CELLS[lo]!;
  };
}
onShape(() => {
  BOTTOM.fill(-1);
  TOP.fill(-1);
  for (const c of GLASS_CELLS) {
    const i = c % GRID_W;
    const j = Math.floor(c / GRID_W);
    if (BOTTOM[i] === -1) BOTTOM[i] = j;
    TOP[i] = j;
  }
  EDGE_DISTANCE = edgeDistance();
  drawBugCell = bugCells();
});

/** Raises the cells in a box to the average of `value` over a few samples per cell. */
function paint(
  out: Float32Array,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  value: (x: number, y: number) => number,
): void {
  // The box, kept inside the UV square.
  const first = cellAt(Math.max(0, x0), Math.max(0, y0));
  const last = cellAt(Math.min((GRID_W - 0.5) * CELL_MM.u, x1), Math.min((GRID_H - 0.5) * CELL_MM.v, y1));
  if (first < 0 || last < 0) return;
  const [i0, j0] = [first % GRID_W, Math.floor(first / GRID_W)];
  const [i1, j1] = [last % GRID_W, Math.floor(last / GRID_W)];
  const n = 3;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const c = j * GRID_W + i;
      if (!GLASS_MASK[c]) continue;
      let sum = 0;
      for (let b = 0; b < n; b++) {
        for (let a = 0; a < n; a++) sum += value((i + (a + 0.5) / n) * CELL_MM.u, (j + (b + 0.5) / n) * CELL_MM.v);
      }
      out[c] = Math.max(out[c]!, sum / (n * n));
    }
  }
}

/** Largest width of a bug mark without its trace, and largest length of a rubber smudge, millimetres. */
export const MARK_MAX = 20;
export const SMUDGE_MAX = 40;

export interface Mark {
  x: number;
  y: number;
  /** Width of the spray in millimetres; nothing but the trace lies outside it. */
  size: number;
  seed: number;
  /** Sideways millimetres of the trace per millimetre up the glass. */
  lean: number;
  /** Length of the thin trace above the mark in millimetres, 0 for none. */
  trace: number;
}

/**
 * One small bug: densest at the point of impact, thinning out in a fan towards the roof, sometimes with a
 * faint trace. The fine specks and lines in it are drawn by the shader.
 */
export function paintMark(out: Float32Array, { x, y, size, seed, lean, trace }: Mark): void {
  const radius = size / 2;
  // The impact sits below the middle, the air spreads the rest upwards.
  const low = y - radius * 0.35;
  paint(out, x - radius, x + radius, y - radius, y + radius, (px, py) => {
    const [dx, dy] = [px - x, py - y];
    const out = Math.sqrt(dx * dx + dy * dy) / radius;
    if (out >= 1) return 0;
    const ex = px - x;
    const ey = (py - low) * (py > low ? 0.55 : 1.5);
    const from = Math.sqrt(ex * ex + ey * ey) / radius;
    const ragged = 0.75 + 0.5 * noise(seed, px / 4, py / 7);
    return Math.min(1, 3 * (1 - out)) * Math.max(0, 1.5 - 1.35 * from) * ragged;
  });
  if (trace === 0) return;
  const side = Math.abs(lean) * trace + 3;
  paint(out, x - side, x + side, y, y + trace, (px, py) => {
    const t = (py - y) / trace;
    if (t < 0 || t > 1) return 0;
    return Math.abs(px - x - lean * (py - y)) < 2.2 ? 0.55 * (1 - 0.7 * t) : 0;
  });
}

/** Scales `raw` so that its weighted sum becomes `target`, without any cell passing 1. */
function scaleTo(raw: Float32Array, weight: Float32Array, target: number): Float32Array {
  const sum = (k: number) => {
    let s = 0;
    for (const c of GLASS_CELLS) s += weight[c]! * Math.min(1, k * raw[c]!);
    return s;
  };
  let lo = 0;
  let hi = 1;
  while (sum(hi) < target && hi < 64) hi *= 2;
  for (let n = 0; n < 30; n++) {
    const mid = (lo + hi) / 2;
    if (sum(mid) < target) lo = mid;
    else hi = mid;
  }
  const out = new Float32Array(CELL_COUNT);
  for (const c of GLASS_CELLS) out[c] = Math.min(1, hi * raw[c]!);
  return out;
}

function dustLayer(seed: number): Float32Array {
  const out = new Float32Array(CELL_COUNT);
  for (const c of GLASS_CELLS) {
    const [x, y] = cellCentre(c);
    const patches = noise(seed, x / 170, y / 130) - 0.5;
    const clouds = noise(seed + 1, x / 55, y / 70) - 0.5;
    const grain = noise(seed + 2, x / 11, y / 11) - 0.5;
    const near = 1 - Math.min(1, (EDGE_DISTANCE[c]! * CELL_MM.u) / 90);
    out[c] = Math.max(0.15, 1 + 0.8 * patches + 0.55 * clouds + 0.15 * grain) * (1 + 0.85 * near * near);
  }
  return out;
}

/** Whether `b` keeps clear of `a` and of the trace above it. */
function apart(a: Mark, b: Mark): boolean {
  const up = Math.max(0, Math.min(a.trace, b.y - a.y));
  const dx = b.x - a.x - a.lean * up;
  const dy = b.y - a.y - up;
  const gap = (a.size + b.size) / 2 + 12;
  return dx * dx + dy * dy > gap * gap;
}

function bugMarks(r: Rand, dirtiness: number, times: number): Mark[] {
  const count = Math.round((20 + 120 * dirtiness) * times);
  const span = GRID_W * CELL_MM.u;
  const marks: Mark[] = [];
  for (let n = 0; n < count; n++) {
    // Many tiny ones, few that come near the largest.
    const q = r();
    // Up to 18 mm, so that whole cells still stay within the limit.
    const size = 4 + (MARK_MAX - 6) * q * q * q * q;
    // Along the airflow: up, a little outwards towards the sides, within about 15 degrees.
    const drift = between(r, -0.12, 0.12);
    const trace = r() < 0.4 ? Math.min(36, size * between(r, 1.2, 2.5) + 8) : 0;
    const seed = (r() * 4294967296) >>> 0;
    // Two empty cells between marks, so that they never grow together into a big one.
    for (let tries = 0; tries < 30; tries++) {
      const [cx, cy] = cellCentre(drawBugCell(r));
      const x = cx + (r() - 0.5) * CELL_MM.u;
      const y = cy + (r() - 0.5) * CELL_MM.v;
      const lean = Math.max(-0.27, Math.min(0.27, ((2 * x) / span - 1) * 0.17 + drift));
      const mark = { x, y, size, lean, trace, seed };
      if (!marks.every((m) => apart(m, mark) && apart(mark, m))) continue;
      marks.push(mark);
      break;
    }
  }
  return marks;
}

export interface Smudge {
  x: number;
  y: number;
  length: number;
  width: number;
  /** Sideways millimetres per millimetre up the glass. */
  lean: number;
  strength: number;
  seed: number;
}

/** Crumbs of tyre rubber all over the glass: most are specks, some were dragged into a short smudge. */
function rubberSmudges(r: Rand, dirtiness: number): Smudge[] {
  const count = Math.round(40 + 260 * dirtiness);
  return Array.from({ length: count }, () => {
    const [x, y] = cellCentre(GLASS_CELLS[Math.floor(r() * GLASS_CELLS.length)]!);
    const smudge = r() < 0.1;
    const q = r();
    const width = smudge ? between(r, 3, 5) : 2.5 + 5 * q * q;
    return {
      x: x + (r() - 0.5) * CELL_MM.u,
      y: y + (r() - 0.5) * CELL_MM.v,
      width,
      length: smudge ? between(r, 10, 20) : width * between(r, 1, 1.4),
      lean: between(r, -0.6, 0.6),
      strength: smudge ? between(r, 0.3, 0.75) : between(r, 0.6, 1),
      seed: (r() * 4294967296) >>> 0,
    };
  });
}

/** One speck or smudge of rubber. */
export function paintSmudge(out: Float32Array, { x, y, length, width, lean, strength, seed }: Smudge): void {
  // Unit vector along the smudge.
  const l = Math.sqrt(1 + lean * lean);
  const [ux, uy] = [lean / l, 1 / l];
  const reach = length / 2;
  paint(out, x - reach, x + reach, y - reach, y + reach, (px, py) => {
    const along = Math.abs((px - x) * ux + (py - y) * uy) / reach;
    const across = Math.abs((px - x) * uy - (py - y) * ux) / (width / 2);
    if (along * along + across * across >= 1) return 0;
    return length > 2 * width ? strength * (0.5 + noise(seed, px / 5, py / 6)) : strength;
  });
}

/** Weighted mean amount of each type on the glass at a dirtiness. */
const MEAN = {
  dust: (d: number) => d * (0.46 + 0.2 * d),
  bugs: (d: number) => 0.036 * d,
  rubber: (d: number) => 0.026 * d,
};

/** A separate random seed per type, so that one does not shift another. */
function seeds(seed: number) {
  const r = mulberry32(seed);
  const [dust, bugs, rubber] = [r, r, r].map((f) => (f() * 4294967296) >>> 0) as [number, number, number];
  return { dust, bugs, rubber };
}

/** The bug marks and rubber specks of a windscreen, as `generate` paints them. They do not depend on the sight zone. */
export function placeDirt(seed: number, dirtiness: number, bugTimes = 1): { marks: Mark[]; smudges: Smudge[] } {
  const d = clamp01(dirtiness);
  if (d === 0) return { marks: [], smudges: [] };
  const { bugs, rubber } = seeds(seed);
  return { marks: bugMarks(mulberry32(bugs), d, bugTimes), smudges: rubberSmudges(mulberry32(rubber), d) };
}

/** A dirty windscreen: the same seed and dirtiness (0 to 1) always give the same grid. */
export function generate(seed: number, dirtiness: number, zone: Pick<SightZone, 'weight'> = driverZone(), bugTimes = 1): DirtGrid {
  const grid = new DirtGrid(zone.weight);
  soil(grid, seed, dirtiness, bugTimes);
  return grid;
}

/** Gives `grid` the dirty windscreen of `generate`, whatever was on it before. `bugTimes`: that many times the bugs. */
export function soil(grid: DirtGrid, seed: number, dirtiness: number, bugTimes = 1): void {
  grid.clear();
  const zone = { weight: grid.weight };
  const d = clamp01(dirtiness);
  if (d > 0) {
    let total = 0;
    for (const c of GLASS_CELLS) total += zone.weight[c]!;
    const { marks, smudges } = placeDirt(seed, d, bugTimes);
    const [bugs, rubber] = [new Float32Array(CELL_COUNT), new Float32Array(CELL_COUNT)];
    for (const m of marks) paintMark(bugs, m);
    for (const m of smudges) paintSmudge(rubber, m);
    const layers = {
      dust: scaleTo(dustLayer(seeds(seed).dust), zone.weight, MEAN.dust(d) * total),
      bugs: scaleTo(bugs, zone.weight, MEAN.bugs(d) * bugTimes * total),
      rubber: scaleTo(rubber, zone.weight, MEAN.rubber(d) * total),
    };
    for (const field of ['dust', 'bugs', 'rubber'] as const) {
      // Steps of 1/255, the precision of the texture: tiny differences cannot matter.
      for (const c of GLASS_CELLS) grid.set(field, c, Math.round(layers[field][c]! * 255) / 255);
    }
  }
  markStart(grid);
}
