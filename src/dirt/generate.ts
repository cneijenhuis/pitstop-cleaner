import type { SightZone } from './sight-zone.ts';
import { driverZone } from './sight-zone.ts';
import { CELL_COUNT, CELL_MM, DirtGrid, GLASS_CELLS, GLASS_MASK, GRID_H, GRID_W } from './grid.ts';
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

/** Draws cells in proportion to `density`, from those `use` accepts. */
function sampler(use: (cell: number) => boolean): { mass: number; draw: (r: Rand) => number } {
  const cells = Array.from(GLASS_CELLS).filter(use);
  const sums: number[] = [];
  let mass = 0;
  for (const c of cells) sums.push((mass += bugDensity(c)));
  return {
    mass,
    draw: (r) => {
      const want = r() * mass;
      let lo = 0;
      let hi = sums.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sums[mid]! > want) hi = mid;
        else lo = mid + 1;
      }
      return cells[lo]!;
    },
  };
}

/** Raises the cells in a box to the average of `value` over a few samples per cell. */
function paint(
  out: Float32Array,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  value: (x: number, y: number) => number,
): void {
  const i0 = Math.max(0, Math.floor(x0 / CELL_MM.u));
  const i1 = Math.min(GRID_W - 1, Math.floor(x1 / CELL_MM.u));
  const j0 = Math.max(0, Math.floor(y0 / CELL_MM.v));
  const j1 = Math.min(GRID_H - 1, Math.floor(y1 / CELL_MM.v));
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
}

/** One squashed bug: an irregular core, short spurts, a few droplets and a tail towards the roof. */
export function paintSplat(out: Float32Array, splat: Splat): void {
  const { x, y, size, seed } = splat;
  const r = mulberry32(seed);
  const radius = size / 2;

  // The tail: the air pushes what is left of the bug up the glass.
  const lean = between(r, -0.14, 0.14);
  const length = Math.max(28, size * between(r, 2, 4));
  const half = Math.max(4.5, radius * between(r, 0.55, 0.8));
  paint(out, x - half - Math.abs(lean) * length, x + half + Math.abs(lean) * length, y, y + length, (px, py) => {
    const t = (py - y) / length;
    if (t < 0 || t > 1) return 0;
    const wave = (noise(seed + 1, t * 5, 0) - 0.5) * half;
    const w = half * (1 - 0.7 * t) * (0.65 + 0.8 * noise(seed + 2, px / 7, py / 18));
    const off = Math.abs(px - x - lean * (py - y) - wave);
    if (off > w) return 0;
    return (1 - 0.55 * t) * (noise(seed + 3, px / 5, py / 22) > 0.22 * t + 0.12 ? 1 : 0.3);
  });

  // The core: a disc pushed out of shape by noise, a little taller than wide.
  const wobble = Math.max(4, size * 0.3);
  const reach = radius * 1.8;
  paint(out, x - reach, x + reach, y - reach, y + reach * 1.2, (px, py) => {
    const dx = px - x;
    const dy = (py - y) * (py > y ? 0.75 : 1.15);
    const d = Math.sqrt(dx * dx + dy * dy);
    const bumps = 0.3 + 1.4 * noise(seed + 4, px / wobble, py / wobble) + 0.5 * (noise(seed + 5, px / 4, py / 4) - 0.5);
    return d < radius * bumps ? 1.15 : 0;
  });

  // Spurts and droplets thrown out mostly upwards.
  const fling = (spread: number): [number, number] => {
    const fx = between(r, -1, 1) * spread;
    const fy = between(r, -0.2, 1);
    const l = Math.sqrt(fx * fx + fy * fy) || 1;
    return [fx / l, fy / l];
  };
  const spurts = 2 + Math.floor(r() * 4);
  for (let k = 0; k < spurts; k++) {
    const [ux, uy] = fling(1);
    const far = radius * between(r, 1.3, 2.2);
    const thick = Math.max(1.8, radius * 0.22);
    const x1 = x + ux * far;
    const y1 = y + uy * far;
    paint(out, Math.min(x, x1) - thick, Math.max(x, x1) + thick, Math.min(y, y1) - thick, Math.max(y, y1) + thick, (px, py) => {
      const t = clamp01(((px - x) * ux + (py - y) * uy) / far);
      const ex = px - x - ux * far * t;
      const ey = py - y - uy * far * t;
      return Math.sqrt(ex * ex + ey * ey) < thick * (1 - 0.6 * t) ? 0.9 : 0;
    });
  }
  const drops = 3 + Math.floor(r() * 5);
  for (let k = 0; k < drops; k++) {
    const [ux, uy] = fling(0.9);
    const far = radius * between(r, 1.6, 3.2) + 3;
    const cx = x + ux * far;
    const cy = y + uy * far;
    const dot = between(r, 2, 2 + size * 0.09);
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
    const x = ((c % GRID_W) + 0.5) * CELL_MM.u;
    const y = (Math.floor(c / GRID_W) + 0.5) * CELL_MM.v;
    const patches = noise(seed, x / 170, y / 130) - 0.5;
    const clouds = noise(seed + 1, x / 55, y / 70) - 0.5;
    const grain = noise(seed + 2, x / 11, y / 11) - 0.5;
    const speck = hash(seed + 3, c, 0) > 0.985 ? 0.6 : 0;
    const near = 1 - Math.min(1, (EDGE_DISTANCE[c]! * CELL_MM.u) / 90);
    out[c] = Math.max(0.15, 1 + 0.8 * patches + 0.55 * clouds + 0.45 * grain + speck) * (1 + 0.85 * near * near);
  }
  return out;
}

function bugLayer(r: Rand, dirtiness: number, zone: SightZone, target: number): Float32Array {
  const count = Math.round(8 + 37 * dirtiness);
  // In and out of the sight zone in proportion, so that no seed gets all its bugs in front of the driver.
  const front = sampler((c) => zone.inside[c] === 1);
  const rest = sampler((c) => zone.inside[c] !== 1);
  const share = front.mass / (front.mass + rest.mass);
  const offset = r();

  const splats: { x: number; y: number; base: number; seed: number }[] = [];
  for (let n = 0; n < count; n++) {
    const from = (offset + n * 0.6180339887498949) % 1 < share ? front : rest;
    let x = 0;
    let y = 0;
    // Keep apart where there is room, so that the splats stay separate.
    for (let tries = 0; tries < 12; tries++) {
      const c = from.draw(r);
      x = ((c % GRID_W) + r()) * CELL_MM.u;
      y = (Math.floor(c / GRID_W) + r()) * CELL_MM.v;
      if (splats.every((s) => (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) > 45 * 45)) break;
    }
    const q = r();
    splats.push({ x, y, base: 9 + 30 * q * q * q, seed: (r() * 4294967296) >>> 0 });
  }

  const render = (grow: number) => {
    const raw = new Float32Array(CELL_COUNT);
    for (const s of splats) {
      paintSplat(raw, { x: s.x, y: s.y, seed: s.seed, size: Math.min(40, Math.max(8, s.base * grow)) });
    }
    return raw;
  };
  // Sizes first, within 8 to 40 mm, so that the final scaling hardly has to change the amounts.
  let grow = 1;
  let raw = render(grow);
  for (let n = 0; n < 2; n++) {
    let sum = 0;
    for (const c of GLASS_CELLS) sum += zone.weight[c]! * Math.min(1, raw[c]!);
    grow = Math.min(2.5, Math.max(0.3, grow * Math.sqrt(target / sum)));
    raw = render(grow);
  }
  return scaleTo(raw, zone.weight, target);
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
    const half = between(r, 6, 20);
    // The air spreads outwards as it climbs.
    const lean = (x0 / span - 0.5) * 0.35 + between(r, -0.1, 0.1);
    const strength = between(r, 0.4, 1);
    const seed = (r() * 4294967296) >>> 0;
    const sway = Math.abs(lean) * length + half * 2 + 30;
    paint(out, x0 - sway, x0 + sway, y0 - 20, y0 + length, (px, py) => {
      const t = (py - y0) / length;
      if (t < 0 || t > 1) return 0;
      const wander = (noise(seed, py / 110, 0) - 0.5) * 40 + (noise(seed + 4, py / 30, 0) - 0.5) * 9;
      const centre = x0 + lean * (py - y0) + wander;
      const width = half * (1 - 0.4 * t) * (0.4 + 1.2 * noise(seed + 1, py / 40, 1));
      const off = Math.abs(px - centre) / width;
      if (off >= 1) return 0;
      // Fine filaments along the flow, and gaps where the streak breaks up.
      const thread = clamp01((noise(seed + 2, (px - centre) / 6 + 50, py / 80) - 0.2) * 1.8);
      const gap = clamp01((noise(seed + 3, px / 22, py / 45) - 0.2 - 0.15 * t) * 3);
      const fade = Math.min(1, (1 - t) * 2.5, y0 > base ? t * 6 : 1);
      return strength * (1 - off * off) * (0.2 + 0.8 * thread) * gap * fade;
    });
  }
  return out;
}

/** Weighted mean amount of each type on the glass at a dirtiness. */
const MEAN = {
  dust: (d: number) => d * (0.52 - 0.14 * d),
  bugs: (d: number) => 0.085 * d,
  rubber: (d: number) => d * (0.14 - 0.03 * d),
};

/** A dirty windscreen: the same seed and dirtiness (0 to 1) always give the same grid. */
export function generate(seed: number, dirtiness: number, zone: SightZone = driverZone()): DirtGrid {
  const grid = new DirtGrid(zone.weight);
  const d = clamp01(dirtiness);
  if (d > 0) {
    let total = 0;
    for (const c of GLASS_CELLS) total += zone.weight[c]!;
    const r = mulberry32(seed);
    // Separate streams, so that one type does not shift when another draws more numbers.
    const [dustSeed, bugSeed, rubberSeed] = [r, r, r].map((f) => (f() * 4294967296) >>> 0) as [number, number, number];
    const layers = {
      dust: scaleTo(dustLayer(dustSeed), zone.weight, MEAN.dust(d) * total),
      bugs: bugLayer(mulberry32(bugSeed), d, zone, MEAN.bugs(d) * total),
      rubber: scaleTo(rubberLayer(mulberry32(rubberSeed), d), zone.weight, MEAN.rubber(d) * total),
    };
    for (const field of ['dust', 'bugs', 'rubber'] as const) {
      // Steps of 1/255, the precision of the texture: tiny differences cannot matter.
      for (const c of GLASS_CELLS) grid.set(field, c, Math.round(layers[field][c]! * 255) / 255);
    }
  }
  markStart(grid);
  return grid;
}
