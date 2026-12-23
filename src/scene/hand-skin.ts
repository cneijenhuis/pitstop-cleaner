import { RAD, add, at, clamp01, flexed, mix, moved, mul, num, step } from './hand-mesh.ts';
import type { Frame, V3 } from './hand-mesh.ts';
import { FINGERS, THUMB, cupped } from './hand-skeleton.ts';
import type { Chain, FingerSpec, HandPose, Skeleton } from './hand-skeleton.ts';
import type { Cage } from './hand-subdivide.ts';

/**
 * The glove as one closed control cage of quads: a palm tube of 20 columns whose front opens into four
 * finger tubes that share their web points, and a hole on the thumb side that grows the thumb. The cage
 * is placed ring by ring on the posed skeleton (rings at a joint stand on the bisector), so joints bend
 * with a visible angle and without pinching; one subdivision step makes the skin.
 */

/** Texture regions in uv: x0, y0, x1, y1 (v upwards). */
export const REGION = {
  finger: [0.004, 0.004, 0.246, 0.996],
  thumb: [0.254, 0.004, 0.496, 0.996],
  palm: [0.504, 0.304, 0.996, 0.996],
  cloth: [0.504, 0.004, 0.996, 0.296],
} as const;

type Region = readonly [number, number, number, number];
const inRegion = (r: Region, u: number, v: number): [number, number] => [num(r[0], r[2], u), num(r[1], r[3], v)];

const PALM_ROWS = 7;
const RING = 20;
/** Rows between which the thumb leaves the palm. */
const HOLE = 2;
const DIGIT = 8;
const DIGIT_ROWS = 9;

const palmId = (row: number, col: number) => row * RING + ((col + RING) % RING);
const WEB_ROW = PALM_ROWS;
/** Middle point of the web between finger f and f + 1. */
const webId = (f: number) => (PALM_ROWS + 1) * RING + f;
const DIGIT_BASE = (PALM_ROWS + 1) * RING + 3;
const digitId = (d: number, row: number, k: number) => DIGIT_BASE + d * (DIGIT_ROWS * DIGIT + 1) + row * DIGIT + ((k + DIGIT) % DIGIT);
const capId = (d: number) => DIGIT_BASE + d * (DIGIT_ROWS * DIGIT + 1) + DIGIT_ROWS * DIGIT;
export const CAGE_POINTS = DIGIT_BASE + 5 * (DIGIT_ROWS * DIGIT + 1);

/** Ring of finger f where it meets the web: 0 thumb side, 2 back, 4 little side, 6 pad. */
function webRing(f: number): number[] {
  const p = (c: number) => palmId(WEB_ROW, c);
  return [
    f === 0 ? p(0) : webId(f - 1),
    p(1 + 2 * f),
    p(2 + 2 * f),
    p(3 + 2 * f),
    f === 3 ? p(10) : webId(f),
    p(17 - 2 * f),
    p(18 - 2 * f),
    p(19 - 2 * f),
  ];
}

/** Palm points round the thumb hole, in the order of the thumb's own ring (0 side, 2 nail, 4 web, 6 pad). */
function thumbHole(): number[] {
  const a = HOLE;
  const h = [palmId(a, 0), palmId(a, 1), palmId(a + 1, 1), palmId(a + 2, 1), palmId(a + 2, 0), palmId(a + 2, 19), palmId(a + 1, 19), palmId(a, 19)];
  return h.map((_, k) => h[(k + 7) % 8] as number);
}

/** Distance of each digit row along the digit, 0 at the web (or hole), 1 at the tip; also the texture v. */
const ROW_V = [0.16, 0.29, 0.39, 0.48, 0.61, 0.69, 0.77, 0.89, 0.975];
/** The web covers the start of the fingers, most of all the little one: move the flex pad out from under it. */
const PAD_V: Partial<Record<number, readonly number[]>> = { 0: [0.14, 0.275], 1: [0.14, 0.275], 2: [0.14, 0.275], 3: [0.12, 0.215] };
const rowV = (digit: number, row: number): number => PAD_V[digit]?.[row] ?? (ROW_V[row] as number);
/** Texture v of the palm rows, wrist to web. */
const PALM_V = [0, 0.1, 0.22, 0.4, 0.6, 0.76, 0.9, 1];

export const PALM_U = (col: number): number => col / RING;

let cached: Cage | null = null;

export function gloveCage(): Cage {
  if (cached) return cached;
  const quads: Cage['quads'] = [];
  const uvs: Cage['uvs'] = [];
  const quad = (ids: number[], st: [number, number][]) => {
    quads.push(ids as [number, number, number, number]);
    uvs.push(st);
  };
  // Palm. Columns run thumb side -> back -> little side -> palm; u starts at the thumb side.
  for (let r = 0; r < PALM_ROWS; r++) {
    for (let c = 0; c < RING; c++) {
      if ((r === HOLE || r === HOLE + 1) && (c === 0 || c === RING - 1)) continue;
      const uv = (row: number, col: number) => inRegion(REGION.palm, PALM_U(col), PALM_V[row] as number);
      quad([palmId(r, c), palmId(r + 1, c), palmId(r + 1, c + 1), palmId(r, c + 1)], [uv(r, c), uv(r + 1, c), uv(r + 1, c + 1), uv(r, c + 1)]);
    }
  }
  for (let d = 0; d < 5; d++) {
    const region = d === 4 ? REGION.thumb : REGION.finger;
    const uv = (v: number, k: number) => inRegion(region, k / DIGIT, v);
    const rings = [d === 4 ? thumbHole() : webRing(d)];
    for (let r = 0; r < DIGIT_ROWS; r++) rings.push(Array.from({ length: DIGIT }, (_, k) => digitId(d, r, k)));
    for (let r = 0; r < DIGIT_ROWS; r++) {
      const lo = rings[r] as number[];
      const hi = rings[r + 1] as number[];
      const v0 = r === 0 ? 0 : rowV(d, r - 1);
      const v1 = rowV(d, r);
      for (let k = 0; k < DIGIT; k++) {
        const n = (k + 1) % DIGIT;
        quad([lo[k] as number, hi[k] as number, hi[n] as number, lo[n] as number], [uv(v0, k), uv(v1, k), uv(v1, k + 1), uv(v0, k + 1)]);
      }
    }
    const top = rings[DIGIT_ROWS] as number[];
    const vt = ROW_V[DIGIT_ROWS - 1] as number;
    for (let k = 0; k < DIGIT; k += 2) {
      quad([top[k] as number, capId(d), top[(k + 2) % DIGIT] as number, top[k + 1] as number], [uv(vt, k), uv(1, k + 1), uv(vt, k + 2), uv(vt, k + 1)]);
    }
  }
  cached = { count: CAGE_POINTS, quads, uvs };
  return cached;
}

/** The subdivision step pulls a ring inwards; the cage is drawn this much larger to compensate. */
const SWELL = 1.08;

interface RingShape {
  /** Half width, height above the bone on the back, depth below it on the pad side. */
  w: number;
  back: number;
  pad: number;
}

/** Eight cage points round a bone: a rounded rectangle, flatter on the back and padded below. */
function digitRing(f: Frame, s: RingShape, y = 0): V3[] {
  const w = s.w * SWELL;
  const b = s.back * SWELL;
  const p = s.pad * SWELL;
  return [
    at(f, w, y, 0),
    at(f, w * 0.8, y, b * 0.8),
    at(f, 0, y, b),
    at(f, -w * 0.8, y, b * 0.8),
    at(f, -w, y, 0),
    at(f, -w * 0.76, y, -p * 0.78),
    at(f, 0, y, -p),
    at(f, w * 0.76, y, -p * 0.78),
  ];
}

/** Frame that halves the bend between the bone before joint i and the bone after it. */
export function jointFrame(c: Chain, i: number): Frame {
  const child = c.bones[i] as Frame;
  return flexed(child, -(c.flex[i] as number) / 2);
}

/** Rings from just past the web to the tip. `first` is the index of the first free joint (1 for all digits). */
function digitRows(c: Chain, girth: readonly number[], first: number, thumb: boolean): { rows: V3[][]; cap: V3 } {
  const [ga, gb, gc] = girth.map((g) => g / 2) as [number, number, number];
  const rows: V3[][] = [];
  const bone = (i: number) => c.bones[i] as Frame;
  const length = (i: number) => c.lengths[i] as number;
  const shape = (r: number, back = 0, pad = 0): RingShape => ({ w: r, back: r * 0.9 + back, pad: r * 0.95 + pad });
  /** Ring on the bisector of joint i, pushed out on the knuckle side as it bends. */
  const joint = (i: number, r: number) => {
    const half = ((c.flex[i] as number) / 2) * RAD;
    const miter = 1 / Math.cos(half) - 1;
    const s = shape(r * (thumb ? 1.09 : 1.06));
    s.back *= 1.04 + miter * 0.95;
    s.pad *= 1 + miter * 0.6;
    rows.push(digitRing(jointFrame(c, i), s));
  };
  const L0 = length(first - 1);
  const L1 = length(first);
  const L2 = length(first + 1);
  const f0 = bone(first - 1);
  const f1 = bone(first);
  const f2 = bone(first + 1);
  if (thumb) {
    rows.push(digitRing(f0, { w: ga * 1.02, back: ga * 0.86, pad: ga * 1.12 }, L0 * 0.52));
    rows.push(digitRing(f0, shape(num(ga, gb, 0.6) * 0.95, 0, 0.8), L0 - 11));
  } else {
    rows.push(digitRing(f0, shape(num(ga, gb, 0.35), 0, 0.8), 24));
    rows.push(digitRing(f0, shape(gb * 0.985, 0, 0.6), L0 - 9.5));
  }
  joint(first, gb);
  const waist = thumb ? 0.92 : 0.965;
  rows.push(digitRing(f1, shape(num(gb, gc, 0.3) * waist, 0, 0.7), thumb ? 12 : Math.min(10, L1 * 0.4)));
  rows.push(digitRing(f1, shape(num(gb, gc, 0.65) * waist, 0, 0.5), L1 - (thumb ? 10 : 7.5)));
  joint(first + 1, num(gb, gc, 0.8));
  // Finger pad: fuller underneath, flatter on the nail side, blunt end.
  rows.push(digitRing(f2, { w: gc * 1.02, back: gc * 0.86, pad: gc * 1.06 }, 8));
  rows.push(digitRing(f2, { w: gc * 1.0, back: gc * 0.74, pad: gc * 1.04 }, L2 - 6.5));
  rows.push(digitRing(moved(f2, at(f2, 0, 0, -gc * 0.1)), { w: gc * 0.66, back: gc * 0.42, pad: gc * 0.62 }, L2 - 0.2));
  return { rows, cap: at(f2, 0, L2 + 1.6, -gc * 0.14) };
}

interface PalmRow {
  /** Distance along each metacarpal, 0 at the wrist crease and 1 at the knuckle. */
  t: number;
  /** x of the outer edges. */
  edge: [number, number];
  back: number;
  palm: number;
  /** Extra depth of thumb ball, hollow and heel. */
  thenar: number;
  hollow: number;
  heel: number;
}

const WRIST_X = [18, 6.5, -6, -18];
const PALM: PalmRow[] = [
  { t: -0.16, edge: [32, -32], back: 21, palm: 21, thenar: 0, hollow: 0, heel: 0 },
  { t: 0.03, edge: [33, -33.5], back: 21, palm: 21.5, thenar: 2, hollow: 0, heel: 2 },
  { t: 0.22, edge: [35, -38], back: 19.5, palm: 20, thenar: 7, hollow: -1, heel: 5 },
  { t: 0.45, edge: [37, -42], back: 17.5, palm: 18, thenar: 7, hollow: -3, heel: 5 },
  { t: 0.69, edge: [38.5, -44], back: 15.5, palm: 15, thenar: 2, hollow: -2, heel: 3 },
  { t: 0.86, edge: [39.5, -44.5], back: 14, palm: 14.5, thenar: 0, hollow: 0, heel: 1 },
];

function palmPoint(row: PalmRow, col: number, cup: number): V3 {
  const back = col >= 1 && col <= 9;
  const side = col === 0 || col === 10;
  // Position across, in fingers: -0.5 is the outer edge of the index, 3.5 of the little finger.
  const c = side ? (col === 0 ? -0.5 : 3.5) : back ? (col - 2) / 2 : (18 - col) / 2;
  const inner = Math.min(2.999, Math.max(0, c));
  const f = Math.floor(inner);
  const t = inner - f;
  const A = FINGERS[f] as FingerSpec;
  const B = FINGERS[f + 1] as FingerSpec;
  const line = (s: FingerSpec, i: number): V3 => [num(WRIST_X[i] as number, s.base[0], clamp01(row.t)), s.base[1] * row.t, s.base[2] * clamp01(row.t)];
  const p = mix(line(A, f), line(B, f + 1), t);
  const edge = c < 0 ? row.edge[0] : c > 3 ? row.edge[1] : null;
  if (edge !== null) p[0] = edge * (side ? 1.03 : back ? 0.95 : 0.93);
  if (!side) {
    const corner = c < 0 || c > 3;
    if (back) p[2] += row.back * (corner ? 0.74 : 1) * SWELL * 0.98;
    else {
      const bulge = c <= 0.5 ? row.thenar * (c < 0 ? 0.6 : 1) : c >= 2.5 ? row.heel * (c > 3 ? 0.6 : 1) : num(row.hollow, 0, Math.abs(c - 1.5));
      p[2] -= (row.palm * (corner ? 0.72 : 1) + bulge) * SWELL * 0.98;
    }
  }
  return cupped(p, cup * step(-0.5, 3.5, c) * clamp01(row.t));
}

/** Share of the web lift taken by the points round the thumb. */
const LIFT = [0, 0, 0.1, 0.6, 1, 1, 0.5, 0];

/** Place every control point for a posed skeleton. */
export function placeCage(s: Skeleton, pose: HandPose, out: Float64Array): void {
  const set = (id: number, p: V3) => {
    out[id * 3] = p[0];
    out[id * 3 + 1] = p[1];
    out[id * 3 + 2] = p[2];
  };
  const get = (id: number): V3 => [out[id * 3] as number, out[id * 3 + 1] as number, out[id * 3 + 2] as number];

  PALM.forEach((row, r) => {
    for (let c = 0; c < RING; c++) set(palmId(r, c), palmPoint(row, c, pose.cup));
  });

  // Knuckle row and web row, built per finger and averaged where two fingers share a point.
  const sum = new Map<number, [V3, number]>();
  const share = (id: number, p: V3) => {
    const e = sum.get(id);
    sum.set(id, e ? [add(e[0], p), e[1] + 1] : [p, 1]);
  };
  s.fingers.forEach((chain, f) => {
    const g = (FINGERS[f] as FingerSpec).girth[0] / 2;
    const bend = chain.flex[0] as number;
    const kf = jointFrame(chain, 0);
    const miter = 1 / Math.cos((bend / 2) * RAD) - 1;
    const kb = 14.2 * (1 + miter * 0.8);
    const kp = 14.5 * (1 + miter * 0.35);
    // Shared points lie at the middle between two fingers: knuckle valleys and webs.
    const knuckle: [number, V3][] = [
      [f === 0 ? 0 : -1, at(kf, g * 1.12, 0, 0)],
      [1 + 2 * f, at(kf, g * (f === 0 ? 1.0 : 0.95), 0, kb * (f === 0 ? 0.72 : 0.84))],
      [2 + 2 * f, at(kf, 0, 0, kb * SWELL)],
      [3 + 2 * f, at(kf, -g * (f === 3 ? 1.0 : 0.95), 0, kb * (f === 3 ? 0.7 : 0.84))],
      [f === 3 ? 10 : -1, at(kf, -g * 1.12, 0, 0)],
      [17 - 2 * f, at(kf, -g * 0.95, 0, -kp * (f === 3 ? 0.74 : 0.96))],
      [18 - 2 * f, at(kf, 0, 0, -kp * SWELL)],
      [19 - 2 * f, at(kf, g * 0.95, 0, -kp * (f === 0 ? 0.74 : 0.96))],
    ];
    for (const [c, p] of knuckle) if (c >= 0) share(palmId(PALM_ROWS - 1, c), p);

    const wf = chain.bones[0] as Frame;
    const ring = digitRing(wf, { w: g, back: g * 0.98, pad: g * 1.02 }, 15);
    const web = flexed(jointFrame(chain, 0), bend * 0.3);
    if (f > 0) {
      ring[0] = at(web, g * 1.0, 17, -3);
      ring[1] = at(web, g * 0.98, 14, 4);
      ring[7] = at(web, g * 0.98, 15, -10);
    }
    if (f < 3) {
      ring[4] = at(web, -g * 1.0, 17, -3);
      ring[3] = at(web, -g * 0.98, 14, 4);
      ring[5] = at(web, -g * 0.98, 15, -10);
    }
    webRing(f).forEach((id, k) => share(id, ring[k] as V3));

    const { rows, cap } = digitRows(chain, (FINGERS[f] as FingerSpec).girth, 1, false);
    rows.forEach((r, i) => r.forEach((p, k) => set(digitId(f, i, k), p)));
    set(capId(f), cap);
  });
  for (const [id, [p, n]] of sum) set(id, mul(p, 1 / n));

  // Thumb: its rings, then the thumb ball and the skin web that ties it to the index side of the palm.
  const { rows, cap } = digitRows(s.thumb, THUMB.girth, 1, true);
  const hole = thumbHole();
  const root = digitRing(s.thumb.bones[0] as Frame, { w: 17, back: 14, pad: 18 }, 4);
  const pull = [0.45, 0.45, 0.4, 0.3, 0.08, 0.04, 0.2, 0.42];
  const webEdge = get(hole[5] as number);
  const knuckleEdge = get(palmId(5, 0));
  hole.forEach((id, k) => set(id, mix(get(id), root[k] as V3, pull[k] as number)));
  const web0 = mix(webEdge, knuckleEdge, 0.35);
  const toWeb = [0, 0, 0, 0.12, 0.36, 0.4, 0.2, 0];
  const first = rows[0] as V3[];
  const second = rows[1] as V3[];
  toWeb.forEach((w, k) => {
    first[k] = mix(first[k] as V3, web0, w);
    second[k] = mix(second[k] as V3, web0, w * 0.22);
  });
  const lift = pose.web ?? 0;
  if (lift) {
    const up = (p: V3, w: number): V3 => [p[0] + lift * w * 0.9, p[1] + lift * w * 0.8, p[2] - lift * w * 0.25];
    LIFT.forEach((w, k) => {
      first[k] = up(first[k] as V3, w);
      second[k] = up(second[k] as V3, w * 0.35);
      set(hole[k] as number, up(get(hole[k] as number), w * 0.85));
    });
    for (const [c, w] of [[1, 0.35], [0, 0.45], [19, 0.35]] as const) set(palmId(5, c), up(get(palmId(5, c)), w));
  }
  rows.forEach((r, i) => r.forEach((p, k) => set(digitId(4, i, k), p)));
  set(capId(4), cap);
  // The unused control point inside the hole.
  set(palmId(HOLE + 1, 0), get(hole[0] as number));
}


/** Smooth points of the closed upper part of the palm as a grid: [row][column], two steps per control quad. */
export function palmGrid(quadPoints: number[][]): number[][] {
  const grid: number[][] = Array.from({ length: 2 * PALM_ROWS + 1 }, () => []);
  let q = 0;
  for (let r = 0; r < PALM_ROWS; r++) {
    for (let c = 0; c < RING; c++) {
      if ((r === HOLE || r === HOLE + 1) && (c === 0 || c === RING - 1)) continue;
      const p = quadPoints[q++] as number[];
      const put = (i: number, k: number, id: number) => ((grid[2 * r + i] as number[])[2 * c + k] = id);
      // Corner order of a palm quad: (r, c), (r + 1, c), (r + 1, c + 1), (r, c + 1).
      put(0, 0, p[0] as number);
      put(1, 0, p[1] as number);
      put(2, 0, p[2] as number);
      put(2, 1, p[3] as number);
      put(2, 2, p[4] as number);
      put(1, 2, p[5] as number);
      put(0, 2, p[6] as number);
      put(0, 1, p[7] as number);
      put(1, 1, p[8] as number);
    }
  }
  return grid;
}
