import type { SightZone } from './sight-zone.ts';
import { driverZone } from './sight-zone.ts';
import { CELL_COUNT, CELL_MM, DirtGrid, GLASS_CELLS, GLASS_MASK, GRID_H, GRID_W, cellAt, cellCentre } from './grid.ts';
import { markStart } from './measure.ts';
import { hash, mulberry32, noise } from './random.ts';

/*
 * All shapes are worked out in millimetres on the unrolled glass (x = u, y = v towards the roof), so that
 * splats are round. Only integer arithmetic, sqrt and basic operations decide a cell.
 */

type Rand = () => number;

const between = (r: Rand, lo: number, hi: number) => lo + (hi - lo) * r();
const clamp01 = (v: number) => (v > 0 ? Math.min(v, 1) : 0);

/** Lowest and highest glass row of every column (-1 where there is none). */
const BOTTOM = new Int16Array(GRID_W).fill(-1);
const TOP = new Int16Array(GRID_W).fill(-1);
for (const c of GLASS_CELLS) {
  const i = c % GRID_W;
  const j = Math.floor(c / GRID_W);
  if (BOTTOM[i] === -1) BOTTOM[i] = j;
  TOP[i] = j;
}

/** Distance of every glass cell from the edge of the glass, in cells (chamfer distance). */
const EDGE_DISTANCE = (() => {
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
})();

/** Where bugs hit: the lower middle of the glass, by the position across and the height within the column. */
function bugDensity(cell: number): number {
  const i = cell % GRID_W;
  const across = (2 * (i + 0.5)) / GRID_W - 1;
  const t = (Math.floor(cell / GRID_W) - BOTTOM[i]!) / (TOP[i]! - BOTTOM[i]! + 1);
  // Few right at the edges, where the frame shields the glass.
  const edge = Math.min(1, (EDGE_DISTANCE[cell]! - 0.5) / 6);
  return (1 - 0.8 * across * across) * (0.1 + 0.9 * (1 - t) * (1 - t)) * edge;
}

/**
 * Draws glass cells in proportion to where bugs hit. It knows nothing of the sight zone: a zone with more
 * or fewer bugs than its surroundings would give it away.
 */
const drawBugCell = (() => {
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
})();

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

export interface Splat {
  x: number;
  y: number;
  /** Diameter of the core in millimetres, before the irregularity. */
  size: number;
  seed: number;
  /** Sideways millimetres of the tail per millimetre up the glass. */
  lean: number;
  /** Length of the tail in core diameters; 0 for none, below 2 it is a short smear. */
  tail: number;
}

/** A random direction, by rejection so that no trigonometry is needed. */
function direction(r: Rand): [number, number] {
  for (;;) {
    const x = between(r, -1, 1);
    const y = between(r, -1, 1);
    const l = x * x + y * y;
    if (l <= 1 && l > 0.01) return [x / Math.sqrt(l), y / Math.sqrt(l)];
  }
}

/** One squashed bug: an irregular core, a few spurts and droplets and mostly a tail towards the roof. */
export function paintSplat(out: Float32Array, splat: Splat): void {
  const { x, y, size, seed, lean, tail } = splat;
  const r = mulberry32(seed);
  const radius = size / 2;

  // The tail: the air pushes what is left of the bug up the glass.
  if (tail > 0) {
    const short = tail < 2;
    const length = Math.max(short ? 12 : 30, size * tail);
    const half = Math.max(4.5, radius * (short ? between(r, 0.7, 0.95) : between(r, 0.45, 0.75)));
    const side = Math.abs(lean) * length + half * 1.5;
    paint(out, x - side, x + side, y, y + length, (px, py) => {
      const t = (py - y) / length;
      if (t < 0 || t > 1) return 0;
      const wave = (noise(seed + 1, t * 4, 0) - 0.5) * half * 0.7;
      const w = half * (1 - 0.65 * t) * (0.65 + 0.8 * noise(seed + 2, px / 7, py / 18));
      const off = Math.abs(px - x - lean * (py - y) - wave);
      if (off > w) return 0;
      return (1 - 0.6 * t) * (noise(seed + 3, (px - lean * py) / 4, py / 22) > 0.25 * t + 0.14 ? 1 : 0.3);
    });
  }

  // The core: a disc stretched in some direction, pushed out of shape by noise, with lobes on its side.
  const wobble = Math.max(4, size * 0.3);
  const [ax, ay] = direction(r);
  const stretch = between(r, 1, 1.6);
  const lobes: [number, number, number][] = [[x, y, radius * between(r, 0.8, 1)]];
  const extra = Math.floor(r() * 4);
  for (let k = 0; k < extra; k++) {
    const [ux, down] = direction(r);
    const uy = down < -0.3 ? -down : down;
    const far = radius * between(r, 0.6, 1.2);
    lobes.push([x + ux * far, y + uy * far, radius * between(r, 0.35, 0.65)]);
  }
  const reach = radius * 2.6;
  paint(out, x - reach, x + reach, y - reach, y + reach, (px, py) => {
    const bumps = 0.35 + 1.3 * noise(seed + 4, px / wobble, py / wobble) + 0.6 * (noise(seed + 5, px / 4, py / 4) - 0.5);
    for (let k = 0; k < lobes.length; k++) {
      const [cx, cy, size] = lobes[k]!;
      const along = ((px - cx) * ax + (py - cy) * ay) / stretch;
      const across = (px - cx) * ay - (py - cy) * ax;
      const limit = size * bumps;
      if (limit > 0 && along * along + across * across < limit * limit) return 1.15;
    }
    return 0;
  });

  // Spurts and droplets thrown out, more upwards than down.
  const fling = (): [number, number] => {
    const [ux, uy] = direction(r);
    return [ux, uy < -0.35 ? -uy : uy];
  };
  const spurts = Math.floor(r() * 5);
  for (let k = 0; k < spurts; k++) {
    const [ux, uy] = fling();
    const far = radius * between(r, 1.3, 2.3);
    const thick = Math.max(1.8, radius * 0.2);
    const x1 = x + ux * far;
    const y1 = y + uy * far;
    paint(out, Math.min(x, x1) - thick, Math.max(x, x1) + thick, Math.min(y, y1) - thick, Math.max(y, y1) + thick, (px, py) => {
      const t = clamp01(((px - x) * ux + (py - y) * uy) / far);
      const ex = px - x - ux * far * t;
      const ey = py - y - uy * far * t;
      return Math.sqrt(ex * ex + ey * ey) < thick * (1 - 0.6 * t) ? 0.9 : 0;
    });
  }
  const drops = 1 + Math.floor(r() * 6);
  for (let k = 0; k < drops; k++) {
    const [ux, uy] = fling();
    const far = radius * between(r, 1.5, 3) + 3;
    const cx = x + ux * far;
    const cy = y + uy * far;
    const dot = between(r, 2, 2 + size * 0.08);
    paint(out, cx - dot, cx + dot, cy - dot, cy + dot, (px, py) =>
      (px - cx) * (px - cx) + (py - cy) * (py - cy) < dot * dot ? 0.95 : 0,
    );
  }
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
    const speck = hash(seed + 3, c, 0) > 0.985 ? 0.6 : 0;
    const near = 1 - Math.min(1, (EDGE_DISTANCE[c]! * CELL_MM.u) / 90);
    out[c] = Math.max(0.15, 1 + 0.8 * patches + 0.55 * clouds + 0.45 * grain + speck) * (1 + 0.85 * near * near);
  }
  return out;
}

function bugLayer(r: Rand, dirtiness: number, weight: Float32Array, target: number): { raw: Float32Array; splats: Splat[] } {
  const count = Math.round(8 + 37 * dirtiness);
  const span = GRID_W * CELL_MM.u;
  const planned: Splat[] = [];
  for (let n = 0; n < count; n++) {
    let x = 0;
    let y = 0;
    // Keep apart where there is room, so that the splats stay separate.
    for (let tries = 0; tries < 12; tries++) {
      const [cx, cy] = cellCentre(drawBugCell(r));
      x = cx + (r() - 0.5) * CELL_MM.u;
      y = cy + (r() - 0.5) * CELL_MM.v;
      if (planned.every((s) => (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) > 45 * 45)) break;
    }
    // Many small ones and a few big ones.
    const q = r();
    const size = 8 + 30 * q * q * q * q;
    // Along the airflow: up, a little outwards towards the sides, within about 15 degrees.
    const lean = Math.max(-0.27, Math.min(0.27, ((2 * x) / span - 1) * 0.17 + between(r, -0.12, 0.12)));
    const kind = r();
    const tail = kind < 0.15 ? 0 : kind < 0.35 ? between(r, 0.8, 1.6) : between(r, 2, 4.2);
    planned.push({ x, y, size, lean, tail, seed: (r() * 4294967296) >>> 0 });
  }

  const render = (grow: number) => {
    const splats = planned.map((s) => ({ ...s, size: Math.min(40, Math.max(8, s.size * grow)) }));
    const raw = new Float32Array(CELL_COUNT);
    for (const s of splats) paintSplat(raw, s);
    return { raw, splats };
  };
  // Sizes first, within 8 to 40 mm, so that the final scaling hardly has to change the amounts.
  let grow = 1;
  let bugs = render(grow);
  for (let n = 0; n < 2; n++) {
    let sum = 0;
    for (const c of GLASS_CELLS) sum += weight[c]! * Math.min(1, bugs.raw[c]!);
    grow = Math.min(2.5, Math.max(0.3, grow * Math.sqrt(target / sum)));
    bugs = render(grow);
  }
  return bugs;
}

/** Dark streaks of tyre rubber thrown up by the cars ahead, running from the base towards the roof. */
function rubberLayer(r: Rand, dirtiness: number): Float32Array {
  const out = new Float32Array(CELL_COUNT);
  const count = Math.round(3 + 11 * dirtiness);
  const span = GRID_W * CELL_MM.u;
  for (let n = 0; n < count; n++) {
    // One per slot across the glass, so that they cannot all pile up.
    const x0 = span * (0.07 + (0.86 * (n + r())) / count);
    const column = Math.min(GRID_W - 1, Math.floor(x0 / CELL_MM.u));
    const base = BOTTOM[column]! * CELL_MM.v;
    const height = (TOP[column]! + 1) * CELL_MM.v - base;
    // Most start below the base, so that the edge of the glass cuts them off.
    const y0 = base + (r() < 0.7 ? -60 : height * between(r, 0.1, 0.35));
    const length = Math.max(100, (base + height - y0) * between(r, 0.4, 1));
    // Half widths of 6 to 16 mm, so that with the unevenness a streak stays 1 to 4 cm wide.
    const half = between(r, 6, 16);
    // The air spreads outwards as it climbs.
    const lean = (x0 / span - 0.5) * 0.3 + between(r, -0.04, 0.04);
    const strength = between(r, 0.35, 0.75);
    const seed = (r() * 4294967296) >>> 0;
    const sway = Math.abs(lean) * length + half * 2 + 20;
    paint(out, x0 - sway, x0 + sway, y0 - 20, y0 + length, (px, py) => {
      const t = (py - y0) / length;
      if (t < 0 || t > 1) return 0;
      const centre = x0 + lean * (py - y0) + (noise(seed, py / 140, 0) - 0.5) * 14;
      const width = half * (1 - 0.2 * t) * (0.8 + 0.45 * noise(seed + 1, py / 40, 1));
      const off = (px - centre) / width;
      if (off <= -1 || off >= 1) return 0;
      // Fine filaments along the flow, and places where the streak thins out or breaks.
      const thread = clamp01((noise(seed + 2, (px - centre) / 4.5 + 50, py / 220) - 0.3) * 2.4);
      const gap = clamp01((noise(seed + 3, px / 30, py / 45) - 0.18 - 0.15 * t) * 2.5);
      const fade = Math.min(1, (1 - t) * 2.5, y0 > base ? t * 6 : 1);
      return strength * (1 - off * off * off * off) * (0.15 + 0.85 * thread) * (0.15 + 0.85 * gap) * fade;
    });
  }
  return out;
}

/** Weighted mean amount of each type on the glass at a dirtiness. */
const MEAN = {
  dust: (d: number) => d * (0.52 - 0.14 * d),
  bugs: (d: number) => 0.085 * d,
  rubber: (d: number) => d * (0.085 - 0.02 * d),
};

/** The weight of the whole glass and a separate random seed per type, so that one does not shift another. */
function setup(seed: number, weight: Float32Array) {
  let total = 0;
  for (const c of GLASS_CELLS) total += weight[c]!;
  const r = mulberry32(seed);
  const [dust, bugs, rubber] = [r, r, r].map((f) => (f() * 4294967296) >>> 0) as [number, number, number];
  return { total, dust, bugs, rubber };
}

/** The bug splats of a windscreen with their final sizes, as `generate` paints them. */
export function bugSplats(seed: number, dirtiness: number, zone: Pick<SightZone, 'weight'> = driverZone()): Splat[] {
  const d = clamp01(dirtiness);
  if (d === 0) return [];
  const { total, bugs } = setup(seed, zone.weight);
  return bugLayer(mulberry32(bugs), d, zone.weight, MEAN.bugs(d) * total).splats;
}

/** A dirty windscreen: the same seed and dirtiness (0 to 1) always give the same grid. */
export function generate(seed: number, dirtiness: number, zone: Pick<SightZone, 'weight'> = driverZone()): DirtGrid {
  const grid = new DirtGrid(zone.weight);
  const d = clamp01(dirtiness);
  if (d > 0) {
    const { total, dust, bugs, rubber } = setup(seed, zone.weight);
    const layers = {
      dust: scaleTo(dustLayer(dust), zone.weight, MEAN.dust(d) * total),
      bugs: scaleTo(bugLayer(mulberry32(bugs), d, zone.weight, MEAN.bugs(d) * total).raw, zone.weight, MEAN.bugs(d) * total),
      rubber: scaleTo(rubberLayer(mulberry32(rubber), d), zone.weight, MEAN.rubber(d) * total),
    };
    for (const field of ['dust', 'bugs', 'rubber'] as const) {
      // Steps of 1/255, the precision of the texture: tiny differences cannot matter.
      for (const c of GLASS_CELLS) grid.set(field, c, Math.round(layers[field][c]! * 255) / 255);
    }
  }
  markStart(grid);
  return grid;
}
