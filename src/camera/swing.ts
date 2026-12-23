/** Swings per second and damping (1 = no overshoot) of a light, damp cloth. */
const RATE = 2.4;
const DAMPING = 0.4;
/** Farthest the ends swing out (metres). */
export const MAX_SWING = 0.03;

/** The loose ends of the cloth: a damped pendulum in the picture plane that trails behind the hand. Pure. */
export interface Swing {
  /** How far the ends hang aside of their place at rest (metres), and one step earlier. */
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  handX: number;
  handY: number;
}

export const createSwing = (): Swing => ({ x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, handX: NaN, handY: NaN });

/** One step with the hand now at (handX, handY). */
export function stepSwing(s: Swing, dt: number, handX: number, handY: number): void {
  s.prevX = s.x;
  s.prevY = s.y;
  if (dt <= 0) return;
  const dx = Number.isNaN(s.handX) ? 0 : handX - s.handX;
  const dy = Number.isNaN(s.handY) ? 0 : handY - s.handY;
  s.handX = handX;
  s.handY = handY;
  const w = RATE * 2 * Math.PI;
  const damp = 1 + 2 * DAMPING * w * dt + w * w * dt * dt;
  // The ends stay behind while the hand moves on, then fall back (implicit step: stable at any length).
  s.vx = (s.vx - w * w * dt * (s.x - dx)) / damp;
  s.vy = (s.vy - w * w * dt * (s.y - dy)) / damp;
  s.x += s.vx * dt - dx;
  s.y += s.vy * dt - dy;
  const far = Math.hypot(s.x, s.y) / MAX_SWING;
  if (far > 1) {
    s.x /= far;
    s.y /= far;
  }
}
