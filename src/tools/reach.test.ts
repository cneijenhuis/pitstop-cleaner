import { describe, expect, it } from 'vitest';
import { REACH_TIME, SPRAY_DWELL, createReach, eased, stepReach } from './reach.ts';
import type { Reach } from './reach.ts';

const DT = 1 / 60;
const right = { x: 1, y: 0 };
const run = (r: Reach, seconds: number, using: boolean, aim: { x: number; y: number } | null, direction = right, path = 0, dt = DT) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) stepReach(r, dt, using, aim, direction, path);
};

describe('reach', () => {
  it('is on the aimed point 0.1 seconds after the press', () => {
    const r = createReach();
    run(r, REACH_TIME, true, { x: 300, y: 200 });
    expect(eased(r.k)).toBeCloseTo(1, 5);
    expect([r.x, r.y]).toEqual([300, 200]);
  });

  it('follows a stroke without any lag, however fast', () => {
    const r = createReach();
    run(r, 0.2, true, { x: 100, y: 200 });
    for (let i = 1; i <= 20; i++) {
      stepReach(r, DT, true, { x: 100 + i * 35, y: 200 + i * 3 }, right, 35);
      expect(Math.hypot(r.x - 100 - i * 35, r.y - 200 - i * 3)).toBeLessThan(0.01);
      expect(r.prevX).toBeCloseTo(100 + (i - 1) * 35);
    }
  });

  it('is back in the corner within 0.4 seconds', () => {
    const r = createReach();
    run(r, 0.3, true, { x: 300, y: 200 });
    run(r, 0.4, false, null);
    expect(r.k).toBe(0);
  });

  it('hardly leaves the glass between quick strokes', () => {
    const r = createReach();
    run(r, 0.3, true, { x: 300, y: 200 });
    for (let n = 0; n < 5; n++) {
      let least = 1;
      for (let i = 0; i < 12; i++) {
        stepReach(r, DT, false, null, right, 0);
        least = Math.min(least, eased(r.k));
      }
      expect(least).toBeGreaterThan(0.85);
      run(r, 0.25, true, { x: 300 - n * 20, y: 200 });
    }
  });

  it('glides to a new stroke elsewhere instead of jumping, and is there after 0.1 seconds', () => {
    const r = createReach();
    run(r, 0.3, true, { x: 100, y: 100 });
    run(r, 0.1, false, null);
    let last = r.x;
    let largest = 0;
    for (let i = 0; i < 6; i++) {
      stepReach(r, DT, true, { x: 700, y: 100 }, right, 0);
      largest = Math.max(largest, r.x - last);
      last = r.x;
    }
    expect(largest).toBeLessThan(200);
    expect(r.x).toBeCloseTo(700, 3);
  });

  it('waits at the edge while the drag is beside the glass and comes back smoothly', () => {
    const r = createReach();
    run(r, 0.3, true, { x: 100, y: 100 });
    run(r, 1, true, null);
    expect([r.x, r.k]).toEqual([100, 1]);
    stepReach(r, DT, true, { x: 200, y: 100 }, right, 0);
    expect(r.x).toBeLessThan(130);
  });

  it('stays in the corner when the press never reaches the glass', () => {
    const r = createReach();
    run(r, 1, true, null);
    expect(r.k).toBe(0);
  });

  it('turns back from any point of the way without a jump', () => {
    const r = createReach();
    let last = 0;
    for (let i = 0; i < 300; i++) {
      const using = i % 37 < 4 || i % 23 < 9;
      stepReach(r, DT, using, using ? { x: 100, y: 100 } : null, right, 0, i > 200);
      expect(Math.abs(eased(r.k) - last)).toBeLessThan(0.3);
      expect(eased(r.prevK)).toBeCloseTo(last);
      last = eased(r.k);
    }
  });

  it('opens the hand from the first step, within 0.1 to 0.25 seconds, and has it closed in the corner', () => {
    const r = createReach();
    stepReach(r, DT, true, { x: 300, y: 200 }, right, 0);
    expect(r.open).toBeGreaterThan(0);
    run(r, 0.1, true, { x: 300, y: 200 });
    expect(r.open).toBeLessThan(1);
    run(r, 0.1, true, { x: 300, y: 200 });
    expect(r.open).toBe(1);
    run(r, 0.4, false, null);
    expect([r.k, r.open]).toEqual([0, 0]);
  });

  it('keeps the hand flat between quick dabs', () => {
    const r = createReach();
    run(r, 0.25, true, { x: 300, y: 200 });
    for (let n = 0; n < 6; n++) {
      run(r, 0.15, false, null);
      expect(r.open).toBe(1);
      run(r, 0.05, true, { x: 300 + n * 10, y: 200 });
      expect(r.open).toBe(1);
    }
  });

  it('opens and closes from the shape it has when it is interrupted', () => {
    const r = createReach();
    let last = 0;
    for (let i = 0; i < 400; i++) {
      const using = i % 41 < 3 || i % 29 < 7;
      stepReach(r, DT, using, using ? { x: 100, y: 100 } : null, right, 0, i > 250);
      expect(Math.abs(r.open - last)).toBeLessThan(0.12);
      expect(r.prevOpen).toBe(last);
      // Never flat in mid-air on the way back.
      expect(r.open).toBeLessThanOrEqual(Math.max(r.k, 1e-9) + 0.001 + (r.touching || r.idle <= 0.18 ? 1 : 0));
      last = r.open;
    }
  });

  it('leaves at once when the player hops off', () => {
    const r = createReach();
    run(r, 0.3, true, { x: 100, y: 100 });
    stepReach(r, DT, false, null, right, 0, true);
    expect(r.k).toBeLessThan(1);
  });

  it('turns the cloth across the stroke, not on a shiver of the finger, and never by more than a quarter turn', () => {
    const r = createReach();
    run(r, 0.3, true, { x: 100, y: 100 }, right);
    expect(r.turn).toBeCloseTo(0, 2);
    // The opposite direction is the same cloth.
    run(r, 0.1, true, { x: 100, y: 100 }, { x: -1, y: 0 }, 10);
    expect(r.turn).toBeCloseTo(0, 2);
    stepReach(r, DT, true, { x: 100, y: 101 }, { x: 0, y: 1 }, 1);
    expect(r.turn).toBeLessThan(0.5);
    run(r, 0.1, true, { x: 100, y: 180 }, { x: 0, y: 1 }, 15);
    expect(Math.abs(Math.sin(r.turn))).toBeGreaterThan(0.995);
  });

  it('moves the same at 30 and at 120 steps per second', () => {
    const [a, b] = [1 / 30, 1 / 120].map((dt) => {
      const r = createReach();
      run(r, 0.2, true, { x: 100, y: 100 }, { x: 0.6, y: 0.8 }, 0, dt);
      run(r, 0.3, false, null, right, 0, dt);
      return r;
    }) as [Reach, Reach];
    expect(Math.abs(a.k - b.k)).toBeLessThan(0.17);
    expect(a.turn).toBeCloseTo(b.turn, 2);
  });
});

describe('the raised bottle', () => {
  it('waits on the glass half a second for the next squirt', () => {
    const r = createReach();
    const step = (using: boolean, seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) stepReach(r, DT, using, using ? { x: 100, y: 100 } : null, right, 0, false, SPRAY_DWELL);
    };
    step(true, 0.15);
    step(false, 0.45);
    expect(r.k).toBe(1);
    step(false, 0.4);
    expect(r.k).toBe(0);
  });
});
