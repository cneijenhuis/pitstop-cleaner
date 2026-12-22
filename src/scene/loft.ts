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
  if (pts.length === 1) return Array.from({ length: count }, () => [...(pts[0] as P2)]);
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

/** Tracks of (z, value) keys for the fields of a section. */
export type SectionKeys = Partial<Record<keyof Section, P2[]>>;

/** Section at z from smooth tracks of each field. */
export function sectionTrack(keys: SectionKeys): (z: number) => Section {
  const t = Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, track(v as P2[])])) as Record<
    string,
    (z: number) => number
  >;
  const at = (k: keyof Section, z: number) => t[k]?.(z);
  return (z) => ({
    cx: at('cx', z) ?? 0,
    hw: at('hw', z) as number,
    hwb: at('hwb', z),
    yb: at('yb', z) as number,
    yt: at('yt', z) as number,
    ym: at('ym', z),
    n: at('n', z) ?? 3,
    nb: at('nb', z),
  });
}

/** Height of a section's upper surface at `x`, or -Infinity outside its width. */
export function topAt(s: Section, x: number): number {
  const k = Math.abs(x - s.cx) / s.hw;
  if (k >= 1) return -Infinity;
  const ym = s.ym ?? (s.yb + s.yt) / 2;
  return ym + (s.yt - ym) * (1 - k ** s.n) ** (1 / s.n);
}

export interface LoftStation {
  z: number;
  /** Centre line x of this section. */
  cx: number;
  /** Half-profile relative to cx (see module comment). */
  profile: P2[];
  /**
   * Profile indices of its lower corner and its widest point. With them the floor, the side below the
   * widest line and the surface above it are sampled separately, so the upper surface keeps its
   * vertices where the lower edge jumps at a wheel arch, and the arch lip stays sharp.
   */
  splits?: [number, number];
  /**
   * The whole ring, for sections that differ left and right: 2 * half - 1 points relative to cx from
   * the bottom centre around the +x side to the top (the middle point) and back down the -x side.
   * `profile` then only serves to look up heights on the outer side.
   */
  ring?: P2[];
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
  /** UV for the whole of each cap; the cap then has its own vertices and a crisp edge. */
  capUv?: P2;
}

/** Points spent on the floor and on the side below the widest line of a split profile. */
const FLOOR_POINTS = 2;
const SIDE_SHARE = 0.25;

export function resampleParts(p: readonly P2[], [corner, wide]: [number, number], count: number): P2[] {
  const side = Math.round(count * SIDE_SHARE);
  return [
    ...resample(p.slice(0, corner + 1), FLOOR_POINTS + 1),
    ...resample(p.slice(corner, wide + 1), side + 1).slice(1),
    ...resample(p.slice(wide), count - FLOOR_POINTS - side).slice(1),
  ];
}

/** Raise the bottom of a section profile (of 48 steps) to `yb`, keeping the surface above it as it is. */
export function cutBelow(profile: readonly P2[], yb: number): { profile: P2[]; splits: [number, number] } {
  const WIDE = 24;
  let k = 0;
  while (k < profile.length - 2 && (profile[k + 1] as P2)[1] <= yb) k++;
  if (k === 0 || yb <= (profile[0] as P2)[1] + 1e-6) return { profile: [...profile], splits: [WIDE / 2, WIDE] };
  const a = profile[k] as P2;
  const b = profile[k + 1] as P2;
  const f = (yb - a[1]) / (b[1] - a[1]);
  const lip: P2 = [a[0] + (b[0] - a[0]) * f, yb];
  return { profile: [[0, yb], lip, ...profile.slice(k + 1)], splits: [1, Math.max(1, WIDE - k + 1)] };
}

/** A corner of a polygon section: position, rounding radius and points spent on the rounding. */
export interface Corner {
  x: number;
  y: number;
  r?: number;
  n?: number;
}

/** Open polyline through corners, each rounded by an arc of its radius (tangent to both edges). */
export function roundedPath(corners: readonly Corner[]): P2[] {
  const out: P2[] = [];
  corners.forEach((c, i) => {
    const a = corners[i - 1];
    const b = corners[i + 1];
    const n = c.n ?? 1;
    if (!a || !b || n < 2) {
      for (let k = 0; k < n; k++) out.push([c.x, c.y]);
      return;
    }
    const la = Math.hypot(a.x - c.x, a.y - c.y);
    const lb = Math.hypot(b.x - c.x, b.y - c.y);
    const u: P2 = [(a.x - c.x) / la, (a.y - c.y) / la];
    const v: P2 = [(b.x - c.x) / lb, (b.y - c.y) / lb];
    const turn = Math.acos(Math.min(1, Math.max(-1, u[0] * v[0] + u[1] * v[1]))) / 2; // half the inner angle
    const cut = Math.min((c.r ?? 0) / Math.tan(turn), la * 0.48, lb * 0.48);
    const r = cut * Math.tan(turn);
    // Centre of the arc on the bisector, and the sweep between the two tangent points.
    const d = Math.hypot(u[0] + v[0], u[1] + v[1]) || 1;
    const m: P2 = [c.x + ((u[0] + v[0]) / d) * (r / Math.sin(turn)), c.y + ((u[1] + v[1]) / d) * (r / Math.sin(turn))];
    const a0 = Math.atan2(c.y + u[1] * cut - m[1], c.x + u[0] * cut - m[0]);
    let da = Math.atan2(c.y + v[1] * cut - m[1], c.x + v[0] * cut - m[0]) - a0;
    if (da > Math.PI) da -= 2 * Math.PI;
    if (da < -Math.PI) da += 2 * Math.PI;
    for (let k = 0; k < n; k++) {
      const t = a0 + (da * k) / (n - 1);
      out.push([m[0] + r * Math.cos(t), m[1] + r * Math.sin(t)]);
    }
  });
  return out;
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
    if (st.ring) {
      const acc = [0];
      st.ring.forEach((p, i) => {
        const q = st.ring?.[i - 1];
        if (q) acc.push((acc[i - 1] as number) + Math.hypot(p[0] - q[0], p[1] - q[1]));
      });
      st.ring.forEach((p, i) => {
        positions.push(st.cx + p[0], p[1], st.z);
        uvs.push(...uvOf((acc[H - 1] as number) - (acc[i] as number), st.z));
      });
      continue;
    }
    const half = st.splits ? resampleParts(st.profile, st.splits, H) : resample(st.profile, H);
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
    let ring = s * R;
    if (o.capUv) {
      ring = positions.length / 3;
      for (let k = 0; k < R; k++) {
        const a = (s * R + k) * 3;
        positions.push(positions[a] as number, positions[a + 1] as number, positions[a + 2] as number);
        uvs.push(...o.capUv);
      }
    }
    const centre = positions.length / 3;
    positions.push(st.cx, cy / R, st.z);
    uvs.push(...(o.capUv ?? uvOf(0, st.z)));
    for (let k = 0; k < R - 1; k++) {
      const a = ring + k;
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
 * Bottom of a body around a wheel arch: `floor` outside the arch, an elliptical arch above the axle
 * (`radius` along the car, `rise` above the axle, the same by default) and a vertical edge below it.
 * Returns the z values where the edge jumps, to sample on both sides of it.
 */
export function archBottom(axleZ: number, axleY: number, radius: number, floor: number, rise = radius) {
  const eps = 1e-3;
  return {
    at(z: number): number {
      const k = Math.abs(z - axleZ) / radius;
      if (k >= 1) return floor;
      return Math.max(floor, axleY + rise * Math.sqrt(1 - k * k));
    },
    breaks: [axleZ - radius - eps, axleZ - radius + eps, axleZ + radius - eps, axleZ + radius + eps],
  };
}
