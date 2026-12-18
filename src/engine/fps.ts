/** Counts frames and reports the average fps once per `windowMs`. */
export class FpsMeter {
  private frames = 0;
  private start: number | null = null;

  constructor(private readonly windowMs = 500) {}

  /** Call once per frame with a ms timestamp; returns a new fps value when a window closes. */
  frame(nowMs: number): number | null {
    if (this.start === null) this.start = nowMs;
    this.frames++;
    const elapsed = nowMs - this.start;
    if (elapsed < this.windowMs) return null;
    const fps = (this.frames * 1000) / elapsed;
    this.frames = 0;
    this.start = nowMs;
    return fps;
  }

  reset(): void {
    this.frames = 0;
    this.start = null;
  }
}
