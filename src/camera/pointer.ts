export const TAP_MAX_DISTANCE = 10;
export const TAP_MAX_MS = 300;

export type Gesture = 'tap' | 'drag';

/**
 * Classify a finished press: a tap moved less than 10 px and lasted less than 300 ms; anything that
 * moved 10 px or more is a drag. `maxDistance` is the farthest the pointer got from where it went down.
 */
export function classifyPress(maxDistance: number, durationMs: number): Gesture | 'none' {
  if (maxDistance >= TAP_MAX_DISTANCE) return 'drag';
  return durationMs < TAP_MAX_MS ? 'tap' : 'none';
}

/** Tracks one press and reports when it has become a drag. */
export class PressTracker {
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private startT = 0;
  private maxDist = 0;
  private dragging = false;

  begin(x: number, y: number, t: number): void {
    this.startX = this.lastX = x;
    this.startY = this.lastY = y;
    this.startT = t;
    this.maxDist = 0;
    this.dragging = false;
  }

  /** Returns the movement since the previous event once the press is a drag, else null. */
  move(x: number, y: number): { dx: number; dy: number } | null {
    this.maxDist = Math.max(this.maxDist, Math.hypot(x - this.startX, y - this.startY));
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    this.lastX = x;
    this.lastY = y;
    if (!this.dragging) {
      if (this.maxDist < TAP_MAX_DISTANCE) return null;
      this.dragging = true;
      return null; // the slop itself does not turn the view
    }
    return { dx, dy };
  }

  end(t: number): Gesture | 'none' {
    return classifyPress(this.maxDist, t - this.startT);
  }
}
