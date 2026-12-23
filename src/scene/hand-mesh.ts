/** Small vector, frame and raw-mesh helpers for the first-person hands (pure, no WebGL). Units: mm. */
export type V3 = [number, number, number];

export const RAD = Math.PI / 180;
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
export const mix = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const num = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
/** Smooth step from 0 at `a` to 1 at `b`. */
export function step(a: number, b: number, v: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Right-handed frame: x sideways, y along, z out of the back. */
export interface Frame {
  o: V3;
  x: V3;
  y: V3;
  z: V3;
}

export const IDENTITY: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/** Point given in frame coordinates, to parent coordinates. */
export function at(f: Frame, x: number, y: number, z: number): V3 {
  return [
    f.o[0] + f.x[0] * x + f.y[0] * y + f.z[0] * z,
    f.o[1] + f.x[1] * x + f.y[1] * y + f.z[1] * z,
    f.o[2] + f.x[2] * x + f.y[2] * y + f.z[2] * z,
  ];
}

/** Parent point to frame coordinates. */
export function into(f: Frame, p: V3): V3 {
  const d = sub(p, f.o);
  return [dot(d, f.x), dot(d, f.y), dot(d, f.z)];
}

export function moved(f: Frame, o: V3): Frame {
  return { o, x: f.x, y: f.y, z: f.z };
}

/** Rotate a vector about a unit axis (radians). */
export function spin(v: V3, axis: V3, a: number): V3 {
  const c = Math.cos(a);
  return add(add(mul(v, c), mul(cross(axis, v), Math.sin(a))), mul(axis, dot(axis, v) * (1 - c)));
}

/** Turn a frame about a unit axis through its own origin (degrees). */
export function turn(f: Frame, axis: V3, deg: number): Frame {
  const a = deg * RAD;
  return { o: f.o, x: spin(f.x, axis, a), y: spin(f.y, axis, a), z: spin(f.z, axis, a) };
}

/** Flex a joint: y bends away from the back (towards -z). */
export const flexed = (f: Frame, deg: number): Frame => turn(f, f.x, -deg);

/** Distance from a point to a segment, with the nearest point. */
export function toSegment(p: V3, a: V3, b: V3): { d: number; q: V3; t: number } {
  const ab = sub(b, a);
  const t = clamp01(dot(sub(p, a), ab) / (dot(ab, ab) || 1));
  const q = add(a, mul(ab, t));
  return { d: len(sub(p, q)), q, t };
}

/** Indexed triangles with per-vertex uv and linear colour. */
export interface RawMesh {
  pos: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

export const rawMesh = (): RawMesh => ({ pos: [], uv: [], col: [], idx: [] });

/** Append `b` to `a`; returns the index of the first vertex added. */
export function append(a: RawMesh, b: RawMesh): number {
  const base = a.pos.length / 3;
  for (const v of b.pos) a.pos.push(v);
  for (const v of b.uv) a.uv.push(v);
  for (const v of b.col) a.col.push(v);
  for (const i of b.idx) a.idx.push(i + base);
  return base;
}

/** sRGB hex to linear rgb. */
export function rgb(hex: number): V3 {
  const c = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [c((hex >> 16) & 255), c((hex >> 8) & 255), c(hex & 255)];
}

/** Smooth normals; vertices at the same place (uv seams) share one normal. */
export function smoothNormals(pos: ArrayLike<number>, idx: ArrayLike<number>): Float32Array {
  const n = pos.length / 3;
  const ids = new Map<string, number>();
  const weld = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(num3(pos, i, 0) * 50)},${Math.round(num3(pos, i, 1) * 50)},${Math.round(num3(pos, i, 2) * 50)}`;
    const e = ids.get(k);
    if (e === undefined) ids.set(k, i);
    weld[i] = e ?? i;
  }
  const out = new Float32Array(n * 3);
  accumulate(pos, idx, out, weld);
  for (let i = 0; i < n; i++) {
    const w = weld[i] as number;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = out[w * 3 + c] as number;
  }
  return out;
}

const num3 = (p: ArrayLike<number>, i: number, c: number) => p[i * 3 + c] as number;

/** Area-weighted vertex normals, normalised in place. `weld` optionally redirects vertices. */
export function accumulate(pos: ArrayLike<number>, idx: ArrayLike<number>, out: Float32Array, weld?: Int32Array): void {
  out.fill(0);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] as number;
    const b = idx[t + 1] as number;
    const c = idx[t + 2] as number;
    const ux = num3(pos, b, 0) - num3(pos, a, 0);
    const uy = num3(pos, b, 1) - num3(pos, a, 1);
    const uz = num3(pos, b, 2) - num3(pos, a, 2);
    const vx = num3(pos, c, 0) - num3(pos, a, 0);
    const vy = num3(pos, c, 1) - num3(pos, a, 1);
    const vz = num3(pos, c, 2) - num3(pos, a, 2);
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      const w = (weld ? (weld[v] as number) : v) * 3;
      out[w] = (out[w] as number) + nx;
      out[w + 1] = (out[w + 1] as number) + ny;
      out[w + 2] = (out[w + 2] as number) + nz;
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i] as number, out[i + 1] as number, out[i + 2] as number) || 1;
    out[i] = (out[i] as number) / l;
    out[i + 1] = (out[i + 1] as number) / l;
    out[i + 2] = (out[i + 2] as number) / l;
  }
}

/** Grid of points joined into quads; `closed` joins the last column to the first (with its own uv). */
export function gridMesh(
  rows: V3[][],
  uv: (row: number, col: number) => [number, number],
  color: (row: number, col: number) => V3,
  flip = false,
): RawMesh {
  const m = rawMesh();
  const w = (rows[0] as V3[]).length;
  rows.forEach((r, i) =>
    r.forEach((p, k) => {
      m.pos.push(...p);
      m.uv.push(...uv(i, k));
      m.col.push(...color(i, k));
    }),
  );
  for (let i = 0; i < rows.length - 1; i++) {
    for (let k = 0; k < w - 1; k++) {
      const a = i * w + k;
      const b = a + 1;
      const c = a + w + 1;
      const d = a + w;
      if (flip) m.idx.push(a, b, c, a, c, d);
      else m.idx.push(a, c, b, a, d, c);
    }
  }
  return m;
}

const spow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

/** Closed superellipse ring in a frame's xz plane, from +x through +z; the first point is repeated. */
export function ringPoints(f: Frame, rx: number, rz: number, seg: number, n = 2, wobble?: (a: number) => number): V3[] {
  const out: V3[] = [];
  for (let k = 0; k <= seg; k++) {
    const a = ((k % seg) / seg) * Math.PI * 2;
    const s = 1 + (wobble ? wobble(a) : 0);
    out.push(at(f, rx * s * spow(Math.cos(a), 2 / n), 0, rz * s * spow(Math.sin(a), 2 / n)));
  }
  return out;
}
