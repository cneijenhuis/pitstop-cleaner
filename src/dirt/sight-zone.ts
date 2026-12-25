import type { Vec3 } from '../camera/math.ts';
import { DEG } from '../camera/math.ts';
import { onShape } from '../cars/current.ts';
import { DRIVER_EYE } from '../scene/driver-eye.ts';
import { buildWindscreen } from '../scene/windscreen.ts';
import { MAX_W, CELL_COUNT, CELL_MM, GLASS_CELLS, GRID_H, GRID_W, cellCentre } from './grid.ts';

/**
 * Pitch of the line that marks the zone's centre, upwards from level: higher than the driver's gaze, where
 * the player looking in from above sees the visor. The level line still crosses inside the zone.
 */
export const SIGHT_PITCH = 10 * DEG;
/** Share of the glass cells inside the direct zone, where the driver looks straight ahead. */
export const ZONE_SHARE = 0.25;
export const ZONE_WEIGHT = 3;
/**
 * The wider zone, looked through in corners and over crests and dips, including the direct one: its share
 * of the glass cells and its weight. Outside it, a cell counts once.
 */
export const WIDE_SHARE = 0.57;
export const WIDE_WEIGHT = 2;
/** Over this distance outside a zone its weight falls to the next. */
export const ZONE_FADE_MM = 30;
/** The wider zone keeps this far from the roof and the base of the glass. */
export const WIDE_STRIP_MM = 30;
/** Width of the direct ellipse relative to its height. */
const ASPECT = 1.35;
/** The same for the wider zone: much longer sideways. */
const WIDE_ASPECT = 2;
/** How far the wider zone's centre lies from the direct one's towards the middle of the car, 0 to 1. */
const WIDE_SHIFT = 0.6;

export interface SightZone {
  /** Centre of the direct zone in UV. */
  u: number;
  v: number;
  /** Centre on the glass, car-local metres. */
  point: Vec3;
  /** Semi-axes of the direct zone on the unrolled glass in millimetres. */
  radiusU: number;
  radiusV: number;
  /** 1 for cells inside the direct zone. */
  inside: Uint8Array;
  /** 1 for cells inside the wider zone, the direct one among them. */
  wide: Uint8Array;
  /** The wider zone's centre in UV. */
  wideU: number;
  wideV: number;
  /** Once around the wider zone, in UV. */
  outline: readonly (readonly [u: number, v: number])[];
  /** Weight of every cell, 1 to `ZONE_WEIGHT`. */
  weight: Float32Array;
}

/** Lower and upper edge of the glass in millimetres, for every column. */
const EDGES = { low: new Float64Array(MAX_W), high: new Float64Array(MAX_W) };
onShape(() => {
  const low = EDGES.low.fill(Infinity);
  const high = EDGES.high.fill(-Infinity);
  for (const c of GLASS_CELLS) {
    const i = c % GRID_W;
    const y = cellCentre(c)[1];
    low[i] = Math.min(low[i]!, y - CELL_MM.v / 2);
    high[i] = Math.max(high[i]!, y + CELL_MM.v / 2);
  }
});

/** How far (x, y) in millimetres lies from the nearer of roof and base; negative off the glass. */
function fromEdge(x: number, y: number): number {
  const i = Math.min(GRID_W - 1, Math.max(0, Math.floor(x / CELL_MM.u)));
  return Math.min(y - EDGES.low[i]!, EDGES.high[i]! - y);
}

/** 1 up to the zone, falling to 0 over `ZONE_FADE_MM` outside it, in steps of 1/64. */
function fade(outside: number): number {
  const f = 1 - Math.min(1, Math.max(0, outside / ZONE_FADE_MM));
  return Math.round(f * f * (3 - 2 * f) * 64) / 64;
}

/** Where a line forward from the eye crosses the windscreen mesh, with the UV the mesh has there. */
export function sightPoint(eye: Vec3, pitch = SIGHT_PITCH): { u: number; v: number; point: Vec3 } {
  const { positions, uvs, indices } = buildWindscreen();
  const dir = [0, Math.sin(pitch), -Math.cos(pitch)] as const;
  const o = [eye.x, eye.y, eye.z] as const;
  const cross = (a: readonly number[], b: readonly number[]) => [
    a[1]! * b[2]! - a[2]! * b[1]!,
    a[2]! * b[0]! - a[0]! * b[2]!,
    a[0]! * b[1]! - a[1]! * b[0]!,
  ];
  const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  for (let t = 0; t < indices.length; t += 3) {
    const [ia, ib, ic] = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    const a = positions.subarray(ia * 3, ia * 3 + 3);
    const e1 = [0, 1, 2].map((k) => positions[ib * 3 + k]! - a[k]!);
    const e2 = [0, 1, 2].map((k) => positions[ic * 3 + k]! - a[k]!);
    const p = cross(dir, e2);
    const det = dot(e1, p);
    if (Math.abs(det) < 1e-12) continue;
    const s = [o[0] - a[0]!, o[1] - a[1]!, o[2] - a[2]!];
    const wb = dot(s, p) / det;
    const q = cross(s, e1);
    const wc = dot(dir, q) / det;
    const dist = dot(e2, q) / det;
    // A little slack so that a ray through a shared edge is not lost between two triangles.
    if (wb < -1e-6 || wc < -1e-6 || wb + wc > 1 + 1e-6 || dist <= 0) continue;
    const uv = (k: number) => uvs[ia * 2 + k]! * (1 - wb - wc) + uvs[ib * 2 + k]! * wb + uvs[ic * 2 + k]! * wc;
    return { u: uv(0), v: uv(1), point: { x: o[0] + dir[0] * dist, y: o[1] + dir[1] * dist, z: o[2] + dir[2] * dist } };
  }
  throw new Error('the line of sight misses the windscreen');
}

export function createSightZone(eye: Vec3 = DRIVER_EYE): SightZone {
  const { u, v, point } = sightPoint(eye);
  // Whole millimetres and 1/64 weights: tiny differences in the trigonometry cannot change a cell.
  const cx = Math.round(u * GRID_W * CELL_MM.u);
  const cy = Math.round(v * GRID_H * CELL_MM.v);
  const dx = (cell: number) => cellCentre(cell)[0] - cx;
  const dy = (cell: number) => cellCentre(cell)[1] - cy;

  // Height of the ellipse such that it holds `ZONE_SHARE` of the glass, wherever the centre is.
  const sizes = Array.from(GLASS_CELLS, (c) => Math.sqrt((dx(c) / ASPECT) ** 2 + dy(c) ** 2)).sort((a, b) => a - b);
  const radiusV = Math.ceil(sizes[Math.floor(sizes.length * ZONE_SHARE)]!);
  const radiusU = radiusV * ASPECT;

  const inside = new Uint8Array(CELL_COUNT);
  /** How far each cell lies outside the direct zone, along the ray from its centre. */
  const beyond = new Float64Array(CELL_COUNT);
  for (const c of GLASS_CELLS) {
    const x = dx(c);
    const y = dy(c);
    const r = Math.sqrt((x / radiusU) ** 2 + (y / radiusV) ** 2);
    if (r <= 1) inside[c] = 1;
    else beyond[c] = Math.sqrt(x * x + y * y) * (1 - 1 / r);
  }

  // The wider zone: a rounded box around a centre nearer the middle of the car, as tall as its share asks.
  const wx = Math.round(cx + (GRID_W * CELL_MM.u * 0.5 - cx) * WIDE_SHIFT);
  const wy = cy;
  /** 1 on the outline of the shape of height `ry`, more outside, as a cube of the distance from the centre. */
  const shape = (x: number, y: number, ry: number) => Math.abs((x - wx) / (WIDE_ASPECT * ry)) ** 3 + Math.abs((y - wy) / ry) ** 3;
  const member = (x: number, y: number, ry: number) => shape(x, y, ry) <= 1 && fromEdge(x, y) >= WIDE_STRIP_MM;
  const holds = (c: number, ry: number) => inside[c] === 1 || member(...cellCentre(c), ry);
  let [lo, hi] = [0, 600];
  for (let n = 0; n < 16; n++) {
    const mid = (lo + hi) / 2;
    let count = 0;
    for (const c of GLASS_CELLS) if (holds(c, mid)) count++;
    if (count < GLASS_CELLS.length * WIDE_SHARE) lo = mid;
    else hi = mid;
  }
  const ry = Math.round(hi);

  const wide = new Uint8Array(CELL_COUNT);
  const weight = new Float32Array(CELL_COUNT).fill(1);
  for (const c of GLASS_CELLS) {
    const [x, y] = cellCentre(c);
    let outside = 0;
    if (holds(c, ry)) wide[c] = 1;
    else {
      const r = Math.cbrt(shape(x, y, ry));
      const past = r > 1 ? Math.hypot(x - wx, y - wy) * (1 - 1 / r) : 0;
      outside = Math.max(past, WIDE_STRIP_MM - fromEdge(x, y));
    }
    const near = inside[c] === 1 ? 1 : fade(beyond[c]!);
    weight[c] = 1 + (WIDE_WEIGHT - 1) * Math.max(fade(outside), near) + (ZONE_WEIGHT - WIDE_WEIGHT) * near;
  }

  const outline = Array.from({ length: 180 }, (_, k): [number, number] => {
    const a = (k * Math.PI) / 90;
    const [ax, ay] = [Math.cos(a), Math.sin(a)];
    let far = 0;
    while (member(wx + ax * (far + 2), wy + ay * (far + 2), ry)) far += 2;
    return [(wx + ax * far) / (GRID_W * CELL_MM.u), (wy + ay * far) / (GRID_H * CELL_MM.v)];
  });
  return { u, v, point, radiusU, radiusV, inside, wide, wideU: wx / (GRID_W * CELL_MM.u), wideV: wy / (GRID_H * CELL_MM.v), outline, weight };
}

let driver: SightZone | undefined;
onShape(() => (driver = undefined));

/** The zone of the driver in the car, computed once for each class. */
export function driverZone(): SightZone {
  return (driver ??= createSightZone());
}
