import { describe, expect, it } from 'vitest';
import { DIP_TIME, FULL_LAG_SPEED, LANDING_DIP, MAX_LAG, TAKE_OFF_DIP, createHandMotion, dipCurve, motionX, motionY, stepHandMotion } from './hand-motion.ts';

/** Turn right at full speed for `turn` seconds, then hold; returns the state at `end`. */
function turned(fps: number, turn: number, end: number) {
  const m = createHandMotion();
  for (let i = 1; i <= Math.round(end * fps); i++) stepHandMotion(m, 1 / fps, Math.min(i / fps, turn) * FULL_LAG_SPEED, 0, false);
  return m;
}

describe('dip', () => {
  it('starts and ends at zero and is deepest at -1', () => {
    expect(dipCurve(0)).toBe(0);
    expect(dipCurve(DIP_TIME)).toBe(0);
    const all = Array.from({ length: 200 }, (_, i) => dipCurve((i / 200) * DIP_TIME));
    expect(Math.min(...all)).toBeCloseTo(-1, 2);
    expect(Math.max(...all)).toBeLessThanOrEqual(0);
  });
  it('dips once at take-off and deeper at landing, and comes back to rest', () => {
    const m = createHandMotion();
    const lowest = (jumping: boolean, seconds: number) => {
      let low = 0;
      for (let i = 0; i < seconds * 60; i++) {
        stepHandMotion(m, 1 / 60, 0, 0, jumping);
        low = Math.min(low, m.y);
      }
      return low;
    };
    expect(lowest(false, 0.5)).toBeCloseTo(0);
    expect(lowest(true, 0.65)).toBeCloseTo(-TAKE_OFF_DIP, 3);
    expect(lowest(false, 0.6)).toBeCloseTo(-LANDING_DIP, 3);
    expect(m.y).toBeCloseTo(0);
  });
});

describe('lag behind a turning view', () => {
  it('trails to the left when turning right, stays small and catches up', () => {
    const moving = turned(60, 1, 0.8);
    expect(moving.x).toBeLessThan(-0.002);
    expect(moving.x).toBeGreaterThan(-MAX_LAG);
    expect(turned(60, 0.5, 1.2).x).toBeCloseTo(0, 4);
  });
  it('is the same at 30, 60 and 120 frames per second', () => {
    for (const end of [0.2, 0.5, 0.6]) {
      const [a, b, c] = [30, 60, 120].map((fps) => turned(fps, 0.5, end).x) as [number, number, number];
      expect(a).toBeCloseTo(b, 6);
      expect(c).toBeCloseTo(b, 6);
    }
  });
  it('never passes its limit, even on a jump in the view', () => {
    const m = createHandMotion();
    stepHandMotion(m, 1 / 60, 3, -2, false);
    expect(Math.abs(m.x)).toBeLessThanOrEqual(MAX_LAG);
    expect(Math.abs(m.y)).toBeLessThanOrEqual(MAX_LAG);
  });
  it('does nothing for a pause', () => {
    const m = createHandMotion();
    stepHandMotion(m, 0, 1, 1, true);
    expect(m).toEqual(createHandMotion());
  });
  it('stays at rest when it starts from the current view', () => {
    const m = createHandMotion(0.4, -0.3);
    stepHandMotion(m, 1 / 60, 0.4, -0.3, false);
    expect(m.x).toBeCloseTo(0);
    expect(m.y).toBeCloseTo(0);
  });
  it('can be drawn between two steps', () => {
    const m = createHandMotion();
    stepHandMotion(m, 1 / 60, 0.02, 0.01, true);
    const [x, y] = [m.x, m.y];
    stepHandMotion(m, 1 / 60, 0.04, 0.02, true);
    expect([motionX(m, 0), motionY(m, 0)]).toEqual([x, y]);
    expect([motionX(m, 1), motionY(m, 1)]).toEqual([m.x, m.y]);
    expect(motionX(m, 0.5)).toBeCloseTo((x + m.x) / 2);
  });
});
