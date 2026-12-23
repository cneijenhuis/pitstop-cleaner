import type { Pose } from '../camera/pose.ts';
import { DEG, directionOf } from '../camera/math.ts';
import { GLASS_LIFT, GLASS_UV_SIZE, glassHit, isOnGlass } from '../scene/windscreen.ts';

/** A point on the unrolled glass in millimetres: x along u (left to right from the hood), y towards the roof. */
export interface GlassPoint {
  x: number;
  y: number;
}

/** A point on the screen in CSS pixels from the top left corner of the canvas. */
export interface ScreenPoint {
  x: number;
  y: number;
}

/** What is needed to turn a screen point into a ray: the drawn camera pose and the canvas. */
export interface ScreenView {
  pose: Pose;
  /** Vertical field of view in degrees. */
  fovY: number;
  width: number;
  height: number;
}

/** The point of the glass drawn under a screen point, or null beside the glass. */
export function screenToGlass(view: ScreenView, at: ScreenPoint): GlassPoint | null {
  const { yaw, pitch, position } = view.pose;
  const f = directionOf(yaw, pitch);
  // The camera's right and up, as in framing.ts.
  const rl = Math.hypot(f.z, f.x) || 1;
  const r = { x: -f.z / rl, z: f.x / rl };
  const u = { x: -r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y };
  const tan = Math.tan((view.fovY * DEG) / 2);
  const sx = ((at.x / view.width) * 2 - 1) * tan * (view.width / view.height);
  const sy = (1 - (at.y / view.height) * 2) * tan;
  const dir = { x: f.x + r.x * sx + u.x * sy, y: f.y + u.y * sy, z: f.z + r.z * sx + u.z * sy };
  const uv = glassHit(position, dir, GLASS_LIFT);
  if (!uv || !isOnGlass(uv[0], uv[1])) return null;
  return { x: uv[0] * GLASS_UV_SIZE.u * 1000, y: uv[1] * GLASS_UV_SIZE.v * 1000 };
}

/** Screen distance between the samples of a move, in pixels. */
const STEP_PX = 4;

/** Longest merged piece and how far its points may lie off it, millimetres. */
const MERGE_LENGTH = 40;
const MERGE_OFF = 2;

/** Adds a piece, lengthening the one before when both make a nearly straight line: every wipe costs. */
function append(segments: [GlassPoint, GlassPoint][], from: GlassPoint, to: GlassPoint): void {
  const last = segments[segments.length - 1];
  if (last && last[1] === from) {
    const [start] = last;
    const dx = to.x - start.x;
    const dy = to.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length > 0 && length <= MERGE_LENGTH && Math.abs((from.x - start.x) * dy - (from.y - start.y) * dx) <= MERGE_OFF * length) {
      last[1] = to;
      return;
    }
  }
  segments.push([from, to]);
}

/**
 * The pieces of a straight screen move that run over the glass, as segments on the glass. The move is
 * sampled closely, so a fast drag that leaves the glass and returns leaves out just what lies beside it.
 */
export function glassSegments(view: ScreenView, from: ScreenPoint, to: ScreenPoint): [GlassPoint, GlassPoint][] {
  const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP_PX));
  const segments: [GlassPoint, GlassPoint][] = [];
  let last = screenToGlass(view, from);
  for (let i = 1; i <= n; i++) {
    const next = screenToGlass(view, { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n });
    if (last && next) append(segments, last, next);
    last = next;
  }
  return segments;
}
