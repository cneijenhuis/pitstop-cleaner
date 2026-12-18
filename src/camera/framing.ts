import type { Vec3 } from './math.ts';
import { DEG, clamp, directionOf } from './math.ts';

export interface View {
  position: Vec3;
  yaw: number;
  pitch: number;
  /** Vertical field of view in degrees. */
  fovY: number;
  aspect: number;
}

export interface Span {
  /** Fraction of the screen width covered by the points (0..1). */
  width: number;
  /** Fraction of the screen height covered by the points (0..1). */
  height: number;
  /** True when every point is in front of the camera and inside the screen. */
  visible: boolean;
}

/** Project a world point to normalised device coordinates (-1..1), or null when behind the camera. */
export function project(view: View, p: Vec3): { x: number; y: number } | null {
  const f = directionOf(view.yaw, view.pitch);
  // Right = forward x up(0,1,0), normalised (looking along +z that is -x); up = right x forward.
  const rl = Math.hypot(f.z, f.x) || 1;
  const r = { x: -f.z / rl, y: 0, z: f.x / rl };
  const u = {
    x: r.y * f.z - r.z * f.y,
    y: r.z * f.x - r.x * f.z,
    z: r.x * f.y - r.y * f.x,
  };
  const rel = { x: p.x - view.position.x, y: p.y - view.position.y, z: p.z - view.position.z };
  const zc = rel.x * f.x + rel.y * f.y + rel.z * f.z;
  if (zc <= 0.01) return null;
  const xc = rel.x * r.x + rel.y * r.y + rel.z * r.z;
  const yc = rel.x * u.x + rel.y * u.y + rel.z * u.z;
  const tanY = Math.tan((view.fovY * DEG) / 2);
  return { x: xc / (zc * tanY * view.aspect), y: yc / (zc * tanY) };
}

/** How much of the screen the points span. */
export function spanOf(view: View, points: Vec3[]): Span {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let visible = true;
  for (const p of points) {
    const q = project(view, p);
    if (!q) {
      visible = false;
      continue;
    }
    minX = Math.min(minX, q.x);
    maxX = Math.max(maxX, q.x);
    minY = Math.min(minY, q.y);
    maxY = Math.max(maxY, q.y);
  }
  if (!Number.isFinite(minX)) return { width: 0, height: 0, visible: false };
  if (minX < -1 || maxX > 1 || minY < -1 || maxY > 1) visible = false;
  return { width: (maxX - minX) / 2, height: (maxY - minY) / 2, visible };
}

export interface FramingInput {
  /** Points on the glass outline (corners and edge midpoints). */
  points: Vec3[];
  /** The point the hood camera looks at. */
  target: Vec3;
  /** Builds the camera position for a distance (looking at the target). */
  viewAt: (distance: number) => View;
  /** Wanted fraction of the limiting screen dimension. */
  fill: number;
}

/**
 * Distance from the target at which the points fill `fill` of the limiting screen dimension and are
 * still entirely on screen. Found by bisection: the span shrinks as the camera moves back.
 */
export function framingDistance(input: FramingInput): number {
  const { viewAt, points, fill } = input;
  // The limiting dimension is whichever the glass fills more: width in portrait, height on phones in
  // landscape, and width again on squarer desktop windows where the glass is wider than it is tall.
  const limiting = (d: number): number => {
    const s = spanOf(viewAt(d), points);
    return Math.max(s.width, s.height);
  };
  let lo = 0.25;
  let hi = 30;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (limiting(mid) > fill) lo = mid;
    else hi = mid;
  }
  let d = hi;
  // Make sure the other dimension fits too (never the case at the supported aspects, but cheap to guard).
  for (let i = 0; i < 40 && !spanOf(viewAt(d), points).visible; i++) d *= 1.04;
  return clamp(d, 0.25, 30);
}
