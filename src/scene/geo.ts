import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One cross-section of a lofted body, at distance `z` along the car (nose at -z). */
export interface Section {
  z: number;
  /** Lateral centre of the section (for fenders). */
  cx?: number;
  /** Half width. */
  hw: number;
  /** Bottom and top of the section. */
  yb: number;
  yt: number;
  /** Superellipse exponent: 2 is an ellipse, higher is boxier. */
  n?: number;
}

export interface PlanBounds {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Top-down planar UVs: u across the car, v from tail (0) to nose (1) so the nose is the image top. */
export function planUv(x: number, z: number, b: PlanBounds): [number, number] {
  return [(x - b.x0) / (b.x1 - b.x0), 1 - (z - b.z0) / (b.z1 - b.z0)];
}

const spow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

/**
 * Smooth body from a list of cross-sections (superellipse rings joined along z). The end sections
 * should be tiny so the ends close up. UVs are a top-down plan projection for the livery texture.
 */
export function loft(sections: Section[], bounds: PlanBounds, ring = 20): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  for (const s of sections) {
    const n = s.n ?? 3;
    const ym = (s.yb + s.yt) / 2;
    const hh = (s.yt - s.yb) / 2;
    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2;
      const x = (s.cx ?? 0) + s.hw * spow(Math.cos(a), 2 / n);
      const y = ym + hh * spow(Math.sin(a), 2 / n);
      pos.push(x, y, s.z);
      uv.push(...planUv(x, s.z, bounds));
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < sections.length - 1; i++) {
    for (let k = 0; k < ring; k++) {
      const a = i * ring + k;
      const b = i * ring + ((k + 1) % ring);
      const c = (i + 1) * ring + k;
      const d = (i + 1) * ring + ((k + 1) % ring);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Give a geometry planar UVs from its world positions (used for boxes in the livery mesh). */
export function withPlanUv(g: BufferGeometry, bounds: PlanBounds): BufferGeometry {
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [u, v] = planUv(p.getX(i), p.getZ(i), bounds);
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

/** Box centred at (x, y, z) with the given size. */
export function box(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  return new BoxGeometry(w, h, d).translate(x, y, z);
}

/** Cylinder with its axis along x, centred at (x, y, z). */
export function cylinderX(radius: number, length: number, x: number, y: number, z: number, seg = 24): BufferGeometry {
  return new CylinderGeometry(radius, radius, length, seg).rotateZ(Math.PI / 2).translate(x, y, z);
}

/** Cylinder with its axis along y, centred at (x, y, z). */
export function cylinderY(rTop: number, rBottom: number, height: number, x: number, y: number, z: number, seg = 12): BufferGeometry {
  return new CylinderGeometry(rTop, rBottom, height, seg).translate(x, y, z);
}

export function sphere(radius: number, x: number, y: number, z: number, seg = 12): BufferGeometry {
  return new SphereGeometry(radius, seg, Math.max(6, seg >> 1)).translate(x, y, z);
}

/** Rounded limb: a cylinder from `a` to `b` with the given radius. */
export function limb(a: [number, number, number], b: [number, number, number], radius: number, seg = 8): BufferGeometry {
  const dir = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  const g = new CylinderGeometry(radius, radius, len, seg, 1);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

/** Limb with rounded ends (a capsule from `a` to `b`). */
export function capsule(a: [number, number, number], b: [number, number, number], radius: number, seg = 8): BufferGeometry {
  return merge([
    limb(a, b, radius, seg),
    sphere(radius, a[0], a[1], a[2], seg),
    sphere(radius, b[0], b[1], b[2], seg),
  ]);
}

/** Add a per-vertex colour attribute (hex in sRGB) so many parts can share one material. */
export function colored(g: BufferGeometry, hex: number): BufferGeometry {
  const c = new Color(hex);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(arr, 3));
  return g;
}

/** Merge geometries into one mesh worth of data; all must share the same attributes. */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const prepared = parts.map((p) => (p.index ? p : p.toNonIndexed()));
  const out = mergeGeometries(prepared, false);
  if (!out) throw new Error('geometry merge failed: attribute mismatch');
  return out;
}

/** Axis a prism is extruded along; its outline is given in the other two axes (x-axis: (z, y)). */
export type PrismAxis = 'x' | 'y' | 'z';

/**
 * Flat-shaded prism: a convex outline extruded between two positions along an axis. Outline points
 * are (z, y) for the x axis, (x, z) for the y axis and (x, y) for the z axis, in either winding.
 */
export function prism(outline: [number, number][], axis: PrismAxis, from: number, to: number): BufferGeometry {
  const map = (a: number, b: number, c: number): [number, number, number] =>
    axis === 'x' ? [c, b, a] : axis === 'y' ? [a, c, b] : [a, b, c];
  // Orient the outline so that faces wind outwards: (a, b, axis) must be a right-handed frame.
  let area = 0;
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length] as [number, number];
    area += p[0] * q[1] - q[0] * p[1];
  });
  const handed = axis === 'x' ? -1 : axis === 'y' ? -1 : 1;
  const pts = area * handed * Math.sign(to - from) > 0 ? outline : [...outline].reverse();
  const pos: number[] = [];
  const idx: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    const k = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i] as [number, number];
    const q = pts[(i + 1) % n] as [number, number];
    quad(map(p[0], p[1], from), map(q[0], q[1], from), map(q[0], q[1], to), map(p[0], p[1], to));
  }
  for (const [at, flip] of [[from, true], [to, false]] as const) {
    const k = pos.length / 3;
    for (const p of pts) pos.push(...map(p[0], p[1], at));
    for (let i = 1; i < n - 1; i++) {
      if (flip) idx.push(k, k + i + 1, k + i);
      else idx.push(k, k + i, k + i + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Strip of quads between two rows of points (same length); faces wind so a, b, a' is counter-clockwise. */
export function ribbon(a: [number, number, number][], b: [number, number, number][]): BufferGeometry {
  const pos: number[] = [];
  for (const p of a) pos.push(...p);
  for (const p of b) pos.push(...p);
  const n = a.length;
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) idx.push(i, i + 1, n + i, i + 1, n + i + 1, n + i);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
