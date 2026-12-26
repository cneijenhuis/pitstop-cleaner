import type { Vec3 } from '../camera/math.ts';
import { DEG } from '../camera/math.ts';
import { carShape, onShape } from '../cars/current.ts';
import type { GlassShape } from '../cars/shape.ts';
import { hoodSection } from './hood.ts';
import { topAt } from './loft.ts';

/*
 * The windscreen is a patch of a cone lying on its back: its top line is the raked centreline of the
 * glass and its round section gives the bubble-canopy wrap. A cone unrolls flat without stretching,
 * so the flat pattern of the glass gives UVs with the same texel size everywhere.
 *
 * Car-local metres: the car points along -z, y is up. A point on the cone is (phi, m): `phi` is the
 * angle around the section (0 on the centreline, positive towards +x), `m` scales the distance from the
 * apex (1 at the base of the centreline, smaller towards the roof).
 */
export const GLASS = { square: 2, ...carShape().glass } as GlassShape & { square: number };

const along: Vec3 = { x: 0, y: 0, z: 0 };
const out: Vec3 = { x: 0, y: 0, z: 0 };
const APEX: Vec3 = { x: 0, y: 0, z: 0 };
onShape(({ glass }) => {
  Object.assign(GLASS, { square: 2 }, glass);
  Object.assign(along, { y: Math.sin(GLASS.rake), z: Math.cos(GLASS.rake) });
  Object.assign(out, { y: Math.cos(GLASS.rake), z: -Math.sin(GLASS.rake) });
  Object.assign(APEX, { y: GLASS.base.y + along.y * GLASS.apex, z: GLASS.base.z + along.z * GLASS.apex });
});

/** The section in the direction `phi`, for a radius of 1: how far it reaches, and how that changes with `phi`. */
function reach(phi: number): [k: number, slope: number] {
  const n = GLASS.square;
  if (n === 2) return [1, 0];
  const [s, c] = [Math.sin(phi), Math.cos(phi)];
  const sum = Math.abs(s) ** n + Math.abs(c) ** n;
  return [sum ** (-1 / n), -(sum ** (-1 / n - 1)) * (Math.abs(s) ** (n - 2) - Math.abs(c) ** (n - 2)) * s * c];
}

/** Vector from the apex to the cone's base section at `phi`. */
function ray(phi: number): Vec3 {
  const [k] = reach(phi);
  const sag = GLASS.radius * GLASS.flat * (1 - k * Math.cos(phi));
  return {
    x: GLASS.radius * k * Math.sin(phi),
    y: -along.y * GLASS.apex - out.y * sag,
    z: -along.z * GLASS.apex - out.z * sag,
  };
}

/** Point on the cone. */
export function conePoint(phi: number, m: number): Vec3 {
  const r = ray(phi);
  return { x: r.x * m, y: APEX.y + r.y * m, z: APEX.z + r.z * m };
}

/** The `m` at which the generator `phi` crosses the plane at `z` (used to loft the canopy under the glass). */
export function coneAtZ(phi: number, z: number): number {
  return (z - APEX.z) / ray(phi).z;
}

/** Outward unit normal of the cone at `phi`. */
export function glassNormal(phi = 0): Vec3 {
  const r = ray(phi);
  const [k, d] = reach(phi);
  const c = k * Math.cos(phi) + d * Math.sin(phi);
  const s = k * Math.sin(phi) - d * Math.cos(phi);
  // Tangent around the section x ray, both lying in the surface.
  const t = { x: c, y: -out.y * GLASS.flat * s, z: -out.z * GLASS.flat * s };
  const n = { x: t.y * r.z - t.z * r.y, y: t.z * r.x - t.x * r.z, z: t.x * r.y - t.y * r.x };
  const l = Math.hypot(n.x, n.y, n.z);
  return { x: n.x / l, y: n.y / l, z: n.z / l };
}

/** `m` of the upper edge of the glass at `phi`. */
export function glassTop(phi: number): number {
  const top = 1 - GLASS.length / GLASS.apex;
  return coneAtZ(phi, conePoint(0, top).z + GLASS.topSweep * (phi / GLASS.phiTop) ** 2);
}

/** `m` of the lower edge at `phi`: where the cone runs into the hood. */
function glassBottom(phi: number): number {
  let lo = glassTop(phi);
  let hi = 1.05;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    const p = conePoint(phi, m);
    if (p.y > topAt(hoodSection(p.z), p.x)) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/** Cone coordinates for (s, t) in 0..1 (see `glassPoint`). */
export function glassCone(s: number, t: number): { phi: number; m: number } {
  const k = 1 - 2 * s;
  const low = glassBottom(k * GLASS.phiBottom);
  const high = glassTop(k * GLASS.phiTop);
  return { phi: k * (GLASS.phiBottom + (GLASS.phiTop - GLASS.phiBottom) * t), m: low + (high - low) * t };
}

/**
 * Point on the glass for (s, t) in 0..1. `s` runs across from the car's right (+x) to its left (-x),
 * which is left to right on screen from the hood, and `t` runs from the lower edge to the roof. `lift`
 * moves it off the surface.
 */
export function glassPoint(s: number, t: number, lift = 0): Vec3 {
  const { phi, m } = glassCone(s, t);
  const p = conePoint(phi, m);
  const n = glassNormal(phi);
  return { x: p.x + n.x * lift, y: p.y + n.y * lift, z: p.z + n.z * lift };
}

// Unrolled cone: polar angle of each generator, integrated once from the centreline outwards.
const STEPS = 256;
const PHI_MAX = 80 * DEG;
const unroll: number[] = [0];
onShape(() => {
  unroll.length = 1;
  const unit = (phi: number) => {
    const r = ray(phi);
    const l = Math.hypot(r.x, r.y, r.z);
    return [r.x / l, r.y / l, r.z / l] as const;
  };
  for (let i = 1; i <= STEPS; i++) {
    const a = unit((PHI_MAX * (i - 1)) / STEPS);
    const b = unit((PHI_MAX * i) / STEPS);
    unroll.push((unroll[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
});

/** Position in the flat pattern, metres: x to the right seen from the hood (-x of the car), y up the glass. */
function flat(phi: number, m: number): [number, number] {
  const k = (Math.min(Math.abs(phi), PHI_MAX) / PHI_MAX) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(k));
  const psi = (unroll[i] as number) + ((unroll[i + 1] as number) - (unroll[i] as number)) * (k - i);
  const r = ray(phi);
  const rho = m * Math.hypot(r.x, r.y, r.z);
  return [-Math.sign(phi) * rho * Math.sin(psi), -rho * Math.cos(psi)];
}

const flatAt = (s: number, t: number): [number, number] => {
  const { phi, m } = glassCone(s, t);
  return flat(phi, m);
};

/** Outline of the glass in (s, t), once around from the lower left corner. */
function edge(n: number): [number, number][] {
  const e: [number, number][] = [];
  for (let i = 0; i < n; i++) e.push([i / n, 0]);
  for (let i = 0; i < n; i++) e.push([1, i / n]);
  for (let i = 0; i < n; i++) e.push([1 - i / n, 1]);
  for (let i = 0; i < n; i++) e.push([0, 1 - i / n]);
  return e;
}

let FLAT_EDGE: [number, number][] = [];
const FLAT = { half: 0, y0: 0, y1: 0 };

/** Size of the UV square on the glass in metres: the width that u spans and the length that v spans. */
export const GLASS_UV_SIZE = { u: 0, v: 0 };

const toUv = ([x, y]: [number, number]): [number, number] => [0.5 + x / (2 * FLAT.half), (y - FLAT.y0) / (FLAT.y1 - FLAT.y0)];

/** UV of the glass at (s, t): the unrolled flat pattern, scaled to 0..1. */
export function glassUv(s: number, t: number): [number, number] {
  return toUv(flatAt(s, t));
}

let UV_EDGE: [number, number][] = [];
onShape(() => {
  FLAT_EDGE = edge(48).map(([s, t]) => flatAt(s, t));
  FLAT.half = Math.max(...FLAT_EDGE.map((p) => p[0]));
  FLAT.y0 = Math.min(...FLAT_EDGE.map((p) => p[1]));
  FLAT.y1 = Math.max(...FLAT_EDGE.map((p) => p[1]));
  Object.assign(GLASS_UV_SIZE, { u: 2 * FLAT.half, v: FLAT.y1 - FLAT.y0 });
  UV_EDGE = FLAT_EDGE.map(toUv);
});

/**
 * Whether (u, v) lies on the glass. The glass tapers and its lower edge is curved, so it does not fill
 * the UV square; cells outside it must be masked out of a grid laid over the UVs.
 */
export function isOnGlass(u: number, v: number): boolean {
  return contains(UV_EDGE, u, v);
}

function contains(outline: [number, number][], u: number, v: number): boolean {
  let inside = false;
  // Plain indexing: this runs for every cell of the grid while the page loads.
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i]!;
    const b = outline[j]!;
    const ay = a[1];
    const by = b[1];
    if (ay > v === by > v) continue;
    const ax = a[0];
    const bx = b[0];
    if (u < ((bx - ax) * (v - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** Height of the drawn glass above the cone, along its normal. */
export const GLASS_LIFT = 0.012;

/** How far the lip of the seal reaches in over the edge of the glass, metres (roughly, see `sealOutline`). */
export const SEAL_LIP = 0.008;

/**
 * Outline of the glass in (s, t), moved outwards by about `grow` metres (inwards if negative). Closed: runs
 * from the upper left corner down the side, along the base, up the other side and back along the roof.
 */
export function sealOutline(grow: number): [s: number, t: number][] {
  const side = grow / (2 * GLASS.radius * GLASS.phiBottom);
  const down = grow / GLASS.length;
  const up = down * 0.7;
  const e: [number, number][] = [];
  const [N, SIDE, TOP] = [64, 12, 24];
  for (let i = 0; i <= SIDE; i++) e.push([-side, 1 - i / SIDE + (i === 0 ? up : i === SIDE ? -down : 0)]);
  for (let i = 1; i < N; i++) e.push([i / N, -down]);
  for (let i = 0; i <= SIDE; i++) e.push([1 + side, i / SIDE + (i === 0 ? -down : i === SIDE ? up : 0)]);
  for (let i = 1; i <= TOP; i++) e.push([1 - i / TOP - (i === TOP ? side : 0), 1 + up]);
  return e;
}

let VISIBLE_EDGE: [number, number][] = [];
onShape(({ glass }) => {
  VISIBLE_EDGE = sealOutline(-(glass.lip ?? SEAL_LIP)).map(([s, t]) => glassUv(s, t));
});

/**
 * Whether (u, v) lies on the glass that the player can see and clean: inside the lip of the seal, which is
 * built from the same outline.
 */
export function isOnVisibleGlass(u: number, v: number): boolean {
  return contains(VISIBLE_EDGE, u, v);
}

/**
 * UV where a ray from outside first meets the glass `lift` metres above the cone, or null if it misses.
 * The point need not be on the glass (see `isOnGlass`).
 */
export function glassHit(origin: Vec3, dir: Vec3, lift = 0): [u: number, v: number] | null {
  const shifted = (phi: number) => {
    const up = glassNormal(phi);
    return coneHit({ x: origin.x - up.x * lift, y: origin.y - up.y * lift, z: origin.z - up.z * lift }, dir);
  };
  // At the sides a ray can see the lifted glass and still pass the cone itself: start from a side angle then.
  let hit = coneHit(origin, dir) ?? (lift ? (shifted(GLASS.phiBottom) ?? shifted(-GLASS.phiBottom)) : null);
  for (let n = 0; n < 6 && hit && lift; n++) hit = shifted(hit.phi);
  return hit && toUv(flat(hit.phi, hit.m));
}

/**
 * Where a ray first meets the cone. With m the distance from the apex (linear along the ray), the cone is
 * x^2 + (w / flat)^2 + 2 radius m w / flat = 0, where w is the offset along the outward axis: a quadratic.
 */
function coneHit(origin: Vec3, dir: Vec3): { phi: number; m: number } | null {
  const q: Vec3 = { x: origin.x, y: origin.y - APEX.y, z: origin.z - APEX.z };
  const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
  const [m0, m1] = [-dot(along, q) / GLASS.apex, -dot(along, dir) / GLASS.apex];
  const [w0, w1] = [dot(out, q) / GLASS.flat, dot(out, dir) / GLASS.flat];
  const R = GLASS.radius;
  if (GLASS.square !== 2) return squareHit([q.x, m0 * R + w0, m0 * R], [dir.x, m1 * R + w1, m1 * R]);
  const a = dir.x * dir.x + w1 * w1 + 2 * R * m1 * w1;
  const b = 2 * (q.x * dir.x + w0 * w1 + R * (m0 * w1 + m1 * w0));
  const c = q.x * q.x + w0 * w0 + 2 * R * m0 * w0;
  const disc = b * b - 4 * a * c;
  if (disc < 0 || Math.abs(a) < 1e-12) return null;
  const roots = [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)].sort((x, y) => x - y);
  for (const t of roots) {
    const m = m0 + m1 * t;
    if (t <= 0 || m <= 0) continue;
    const phi = Math.atan2((q.x + dir.x * t) / (m * R), 1 + (w0 + w1 * t) / (m * R));
    // The far side of the section is not glass.
    if (Math.abs(phi) <= PHI_MAX) return { phi, m };
  }
  return null;
}

/**
 * The same for a squarer section: |x|^n + |y|^n = r^n, where all three are linear along the ray. The distance from it is
 * convex, so Newton's steps from outside end on the first hit, or run past the lowest point: a miss.
 */
function squareHit([x0, y0, r0]: number[] & { length: 3 }, [x1, y1, r1]: number[] & { length: 3 }): { phi: number; m: number } | null {
  const n = GLASS.square;
  let t = 0;
  for (let i = 0; i < 40; i++) {
    const [x, y, r] = [x0! + x1! * t, y0! + y1! * t, r0! + r1! * t];
    const l = (Math.abs(x) ** n + Math.abs(y) ** n) ** (1 / n);
    const f = l - r;
    if (Math.abs(f) < 1e-10) {
      const phi = Math.atan2(x, y);
      return t > 0 && r > 0 && Math.abs(phi) <= PHI_MAX ? { phi, m: r / GLASS.radius } : null;
    }
    const slope = (Math.sign(x) * Math.abs(x) ** (n - 1) * x1! + Math.sign(y) * Math.abs(y) ** (n - 1) * y1!) / l ** (n - 1) - r1!;
    if (f < 0 || slope >= 0) return null;
    t -= f / slope;
  }
  return null;
}

/** Points around the edge of the glass, for framing the camera. */
export function glassOutline(): Vec3[] {
  return edge(6).map(([s, t]) => glassPoint(s, t));
}

/** Centre of the box around the glass, for the camera to look at. */
export function glassCenter(): Vec3 {
  const pts = glassOutline();
  const mid = (f: (p: Vec3) => number) => (Math.min(...pts.map(f)) + Math.max(...pts.map(f))) / 2;
  return { x: 0, y: mid((p) => p.y), z: mid((p) => p.z) };
}

export interface WindscreenData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
}

/** Grid over the glass, `lift` metres above the canopy surface, with the flat pattern as UVs. */
export function buildWindscreen(segU = 28, segV = 12, lift = 0): WindscreenData {
  const nu = segU + 1;
  const nv = segV + 1;
  const positions = new Float32Array(nu * nv * 3);
  const normals = new Float32Array(nu * nv * 3);
  const uvs = new Float32Array(nu * nv * 2);
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const k = j * nu + i;
      const s = i / segU;
      const t = j / segV;
      const p = glassPoint(s, t, lift);
      const n = glassNormal(glassCone(s, t).phi);
      positions.set([p.x, p.y, p.z], k * 3);
      normals.set([n.x, n.y, n.z], k * 3);
      uvs.set(glassUv(s, t), k * 2);
    }
  }
  const indices = new Uint16Array(segU * segV * 6);
  let k = 0;
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * nu + i;
      const b = a + 1;
      const c = a + nu;
      const d = c + 1;
      // Counter-clockwise seen from outside (from the hood): s grows towards -x, t towards the roof.
      indices.set([a, b, c, b, d, c], k);
      k += 6;
    }
  }
  return { positions, normals, uvs, indices };
}
