import type { Vec3 } from '../camera/math.ts';
import { DEG } from '../camera/math.ts';

/** Car-local layout of the glass: the car points along -z, y is up. Metres. */
export const GLASS = {
  /** Middle of the chord between the two lower corners of the glass. */
  base: { x: 0, y: 0.5, z: -0.95 } as Vec3,
  /** Length along the glass from the lower to the upper edge. */
  length: 0.72,
  /** Rake from vertical; 62 degrees makes the glass a shallow 28 degree slope. */
  rake: 62 * DEG,
  /** Chord widths at the base and at the roof. */
  widthBottom: 1.16,
  widthTop: 1.04,
  /**
   * How far the middle of the glass bulges outwards compared with its side edges, at the base and at
   * the roof: the screen wraps down at its lower corners like a prototype's, and flattens towards the
   * roof. The taper and the wrap are limited by the 15% texel-size budget.
   */
  sagBottom: 0.15,
  sagTop: 0.08,
};

export interface WindscreenData {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
}

const up = (): Vec3 => ({ x: 0, y: Math.cos(GLASS.rake), z: Math.sin(GLASS.rake) });
export const glassNormal = (): Vec3 => ({ x: 0, y: Math.sin(GLASS.rake), z: -Math.cos(GLASS.rake) });

/**
 * Point on the glass for (s, t) in 0..1. `s` runs across from the car's right (+x) to its left (-x),
 * which is left to right on screen from the hood, and `t` runs from the lower edge to the roof.
 */
export function glassPoint(s: number, t: number): Vec3 {
  const a = up();
  const n = glassNormal();
  const w = GLASS.widthBottom + (GLASS.widthTop - GLASS.widthBottom) * t;
  const lateral = (0.5 - s) * w;
  const sag = GLASS.sagBottom + (GLASS.sagTop - GLASS.sagBottom) * t;
  const bulge = sag * (1 - (2 * s - 1) ** 2);
  return {
    x: GLASS.base.x + lateral + n.x * bulge,
    y: GLASS.base.y + a.y * t * GLASS.length + n.y * bulge,
    z: GLASS.base.z + a.z * t * GLASS.length + n.z * bulge,
  };
}

/**
 * Point on the glass (extended beyond t = 0..1 along the same surface) at a given `s` whose z equals
 * `z`. Used to fit the canopy bodywork under the glass.
 */
export function glassPointAtZ(s: number, z: number): Vec3 & { t: number } {
  const a = up();
  let t = (z - GLASS.base.z) / (a.z * GLASS.length);
  for (let i = 0; i < 30; i++) {
    const p = glassPoint(s, t);
    const dt = (z - p.z) / (a.z * GLASS.length);
    t += dt;
    if (Math.abs(dt) < 1e-9) break;
  }
  return { ...glassPoint(s, t), t };
}

/**
 * Centre of the glass for the camera: halfway between the middle of the curved glass and its edges, so
 * the outline stays centred on screen around it even though the glass bulges.
 */
export function glassCenter(): Vec3 {
  const mid = glassPoint(0.5, 0.5);
  const edge = glassPoint(0, 0.5);
  const n = glassNormal();
  const k = ((mid.x - edge.x) * n.x + (mid.y - edge.y) * n.y + (mid.z - edge.z) * n.z) / 2;
  return { x: mid.x - n.x * k, y: mid.y - n.y * k, z: mid.z - n.z * k };
}

/** Corners and edge midpoints of the glass, for framing the camera. */
export function glassOutline(): Vec3[] {
  const pts: Vec3[] = [];
  for (const t of [0, 0.5, 1]) for (const s of [0, 0.5, 1]) if (!(s === 0.5 && t === 0.5)) pts.push(glassPoint(s, t));
  return pts;
}

/**
 * Grid over the curved glass with UVs from arc length in both directions, so a UV step covers about
 * the same world distance everywhere (u 0..1 left to right, v 0..1 bottom to top, seen from the hood).
 */
export function buildWindscreen(segU = 24, segV = 12): WindscreenData {
  const nu = segU + 1;
  const nv = segV + 1;
  const pts: Vec3[] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) pts.push(glassPoint(i / segU, j / segV));
  const at = (i: number, j: number) => pts[j * nu + i] as Vec3;
  const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  const uvs = new Float32Array(nu * nv * 2);
  // u: cumulative distance along each row, normalised by that row's length.
  for (let j = 0; j < nv; j++) {
    const acc = [0];
    for (let i = 1; i < nu; i++) acc.push((acc[i - 1] as number) + dist(at(i, j), at(i - 1, j)));
    const total = acc[nu - 1] as number;
    for (let i = 0; i < nu; i++) uvs[(j * nu + i) * 2] = (acc[i] as number) / total;
  }
  // v: cumulative distance along each column, normalised by that column's length.
  for (let i = 0; i < nu; i++) {
    const acc = [0];
    for (let j = 1; j < nv; j++) acc.push((acc[j - 1] as number) + dist(at(i, j), at(i, j - 1)));
    const total = acc[nv - 1] as number;
    for (let j = 0; j < nv; j++) uvs[(j * nu + i) * 2 + 1] = (acc[j] as number) / total;
  }

  const positions = new Float32Array(nu * nv * 3);
  pts.forEach((p, k) => positions.set([p.x, p.y, p.z], k * 3));

  const indices = new Uint16Array(segU * segV * 6);
  let k = 0;
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * nu + i;
      const b = a + 1;
      const c = a + nu;
      const d = c + 1;
      // Counter-clockwise seen from outside (from the hood): s grows towards -x, t towards +z/up.
      indices.set([a, b, c, b, d, c], k);
      k += 6;
    }
  }
  return { positions, uvs, indices };
}
