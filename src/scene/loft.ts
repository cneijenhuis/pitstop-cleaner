/**
 * Pure helpers for lofted car bodywork (no Three.js, no DOM): smooth parameter tracks along the car,
 * superellipse half-profiles and a loft that joins cross-sections into an indexed surface.
 *
 * Conventions: metres, y up, the car points along -z. A half-profile is a list of (x, y) points from
 * the bottom of a cross-section, around its +x side, to its top, both ends on the section's centre line.
 */

export type P2 = [number, number];

/**
 * Smooth monotone interpolation through (z, value) keys (Fritsch-Carlson cubic Hermite): no overshoot
 * between keys, constant outside them. Keys must be sorted by z.
 */
export function track(keys: readonly P2[]): (z: number) => number {
  const n = keys.length;
  if (n === 0) throw new Error('track needs keys');
  const xs = keys.map((k) => k[0]);
  const ys = keys.map((k) => k[1]);
  if (n === 1) return () => ys[0] as number;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push(((ys[i + 1] as number) - (ys[i] as number)) / ((xs[i + 1] as number) - (xs[i] as number)));
  const m: number[] = [d[0] as number];
  for (let i = 1; i < n - 1; i++) {
    const a = d[i - 1] as number;
    const b = d[i] as number;
    m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  }
  m.push(d[n - 2] as number);
  return (z: number) => {
    if (z <= (xs[0] as number)) return ys[0] as number;
    if (z >= (xs[n - 1] as number)) return ys[n - 1] as number;
    let i = 0;
    while (z > (xs[i + 1] as number)) i++;
    const h = (xs[i + 1] as number) - (xs[i] as number);
    const t = (z - (xs[i] as number)) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * (ys[i] as number) +
      (t3 - 2 * t2 + t) * h * (m[i] as number) +
      (-2 * t3 + 3 * t2) * (ys[i + 1] as number) +
      (t3 - t2) * h * (m[i + 1] as number)
    );
  };
}

/** Cross-section of a superellipse-like body; `n` (top) and `nb` (bottom) above 2 give flatter faces. */
export interface Section {
  cx: number;
  /** Half width at the widest line (y = ym). */
  hw: number;
  /** Half width at the bottom (tumblehome); defaults to hw. */
  hwb?: number;
  yb: number;
  yt: number;
  /** Height of the widest line; defaults to the middle. */
  ym?: number;
  n: number;
  nb?: number;
}

const spow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

/** Dense half-profile (bottom centre, +x side, top centre) of a section, relative to x = cx. */
export function sectionProfile(s: Section, steps = 48): P2[] {
  const ym = s.ym ?? (s.yb + s.yt) / 2;
  const nb = s.nb ?? s.n;
  const hwb = s.hwb ?? s.hw;
  const out: P2[] = [];
  for (let k = 0; k <= steps; k++) {
    const a = -Math.PI / 2 + (k / steps) * Math.PI;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    if (sn < 0) {
      const w = s.hw + (hwb - s.hw) * Math.abs(sn) ** (2 / nb);
      out.push([w * spow(c, 2 / nb), ym + (ym - s.yb) * spow(sn, 2 / nb)]);
    }
    else out.push([s.hw * spow(c, 2 / s.n), ym + (s.yt - ym) * spow(sn, 2 / s.n)]);
  }
  out[0] = [0, s.yb];
  out[steps] = [0, s.yt];
  return out;
}

/** Resample a polyline to `count` points evenly spaced by arc length (ends kept). */
export function resample(pts: readonly P2[], count: number): P2[] {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as P2;
    const b = pts[i] as P2;
    acc.push((acc[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = acc[acc.length - 1] as number;
  const out: P2[] = [];
  let j = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / (count - 1)) * total;
    while (j < pts.length - 2 && (acc[j + 1] as number) < target) j++;
    const a = pts[j] as P2;
    const b = pts[j + 1] as P2;
    const seg = (acc[j + 1] as number) - (acc[j] as number);
    const t = seg > 0 ? Math.min(1, Math.max(0, (target - (acc[j] as number)) / seg)) : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

export interface LoftStation {
  z: number;
  /** Centre line x of this section. */
  cx: number;
  /** Half-profile relative to cx (see module comment). */
  profile: P2[];
}

export interface LoftOptions {
  /** Points per half-profile after resampling (ring has 2 * half - 1 points plus a seam copy). */
  half: number;
  /**
   * UV for a vertex from its girth `g` (metres along the surface from the top centre line, positive on
   * the +x side) and its z. Defaults to (g, z).
   */
  uv?: (g: number, z: number) => P2;
  /** Close the first and last ring with a fan to the ring's centre. */
  capStart?: boolean;
  capEnd?: boolean;
}

export interface SurfaceData {
  positions: number[];
  uvs: number[];
  indices: number[];
}

/**
 * Loft through the stations (sorted by z, nose first). The ring seam lies on the bottom centre line.
 * Faces are wound counter-clockwise seen from outside.
 */
export function loft(stations: readonly LoftStation[], o: LoftOptions): SurfaceData {
  const H = o.half;
  const uvOf = o.uv ?? ((g: number, z: number): P2 => [g, z]);
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const st of stations) {
    const half = resample(st.profile, H);
    // Girth from the bottom centre along the half-profile.
    const acc = [0];
    for (let i = 1; i < H; i++) {
      const a = half[i - 1] as P2;
      const b = half[i] as P2;
      acc.push((acc[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const top = acc[H - 1] as number;
    const push = (x: number, y: number, g: number) => {
      positions.push(st.cx + x, y, st.z);
      const [u, v] = uvOf(g, st.z);
      uvs.push(u, v);
    };
    for (let i = 0; i < H; i++) {
      const p = half[i] as P2;
      push(p[0], p[1], top - (acc[i] as number));
    }
    for (let i = H - 2; i >= 0; i--) {
      const p = half[i] as P2;
      push(-p[0], p[1], (acc[i] as number) - top);
    }
  }
  const indices: number[] = [];
  // Ring: H points on +x (bottom..top), H - 1 on -x (top..bottom): the bottom centre appears twice (seam).
  const R = 2 * H - 1;
  for (let s = 0; s < stations.length - 1; s++) {
    for (let k = 0; k < R - 1; k++) {
      const a = s * R + k;
      const b = a + 1;
      const c = a + R;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const cap = (s: number, front: boolean) => {
    const st = stations[s] as LoftStation;
    let cy = 0;
    for (let k = 0; k < R; k++) cy += positions[(s * R + k) * 3 + 1] as number;
    const centre = positions.length / 3;
    positions.push(st.cx, cy / R, st.z);
    const [u, v] = uvOf(0, st.z);
    uvs.push(u, v);
    for (let k = 0; k < R - 1; k++) {
      const a = s * R + k;
      if (front) indices.push(centre, a + 1, a);
      else indices.push(centre, a, a + 1);
    }
  };
  if (o.capStart) cap(0, true);
  if (o.capEnd) cap(stations.length - 1, false);
  return { positions, uvs, indices };
}

/** Sample positions along z: uniform steps between the ends plus the given extra breakpoints. */
export function samples(z0: number, z1: number, step: number, extra: readonly number[] = []): number[] {
  const n = Math.max(1, Math.round((z1 - z0) / step));
  const out = new Set<number>();
  for (let i = 0; i <= n; i++) out.add(+(z0 + ((z1 - z0) * i) / n).toFixed(5));
  for (const e of extra) if (e >= z0 && e <= z1) out.add(+e.toFixed(5));
  return [...out].sort((a, b) => a - b);
}

/**
 * Bottom of a body around a wheel arch: `floor` outside the arch, the arch circle above the axle and a
 * vertical edge below it. Returns the z values where the edge jumps, to sample on both sides of it.
 */
export function archBottom(axleZ: number, axleY: number, radius: number, floor: number) {
  const eps = 1e-3;
  return {
    at(z: number): number {
      const dz = Math.abs(z - axleZ);
      if (dz >= radius) return floor;
      return Math.max(floor, axleY + Math.sqrt(radius * radius - dz * dz));
    },
    breaks: [axleZ - radius - eps, axleZ - radius + eps, axleZ + radius - eps, axleZ + radius + eps],
  };
}
