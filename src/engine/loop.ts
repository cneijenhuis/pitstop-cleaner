export const STEP = 1 / 60;
export const MAX_STEPS = 5;

export interface LoopOptions {
  /** Monotonic clock in milliseconds. */
  now: () => number;
  /** Advance game logic by exactly `dt` seconds. */
  update: (dt: number) => void;
  /** Draw once per frame; `alpha` (0..1) is the fraction of a step left in the accumulator. */
  render: (alpha: number) => void;
  step?: number;
  maxSteps?: number;
}

/**
 * Fixed-step loop with an accumulator. The caller invokes `frame()` once per display frame
 * (requestAnimationFrame); the loop itself knows nothing about the DOM.
 */
export class GameLoop {
  private readonly now: () => number;
  private readonly updateFn: (dt: number) => void;
  private readonly renderFn: (alpha: number) => void;
  private readonly step: number;
  private readonly maxSteps: number;
  private last = 0;
  private acc = 0;
  private running = false;

  constructor(opts: LoopOptions) {
    this.now = opts.now;
    this.updateFn = opts.update;
    this.renderFn = opts.render;
    this.step = opts.step ?? STEP;
    this.maxSteps = opts.maxSteps ?? MAX_STEPS;
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = this.now();
    this.acc = 0;
  }

  stop(): void {
    this.running = false;
    this.acc = 0;
  }

  /** Run the updates due since the previous frame, then render once. Returns the steps run. */
  frame(): number {
    if (!this.running) return 0;
    const t = this.now();
    this.acc += Math.max(0, (t - this.last) / 1000);
    this.last = t;
    let steps = 0;
    // The epsilon keeps 2 x 1/60 s frames from losing a step to float rounding.
    while (this.acc >= this.step - 1e-9 && steps < this.maxSteps) {
      this.updateFn(this.step);
      this.acc -= this.step;
      steps++;
    }
    if (steps === this.maxSteps) this.acc = 0; // drop the backlog after a stall
    if (this.acc < 0) this.acc = 0;
    this.renderFn(Math.min(1, this.acc / this.step));
    return steps;
  }
}
