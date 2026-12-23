import { describe, expect, it } from 'vitest';
import { MAX_SWING, createSwing, stepSwing } from './swing.ts';

describe('swing', () => {
  it('trails behind the hand, swings through once and comes to rest', () => {
    const s = createSwing();
    stepSwing(s, 1 / 60, 0, 0);
    let least = 0;
    for (let i = 1; i <= 10; i++) {
      stepSwing(s, 1 / 60, i * 0.004, 0);
      least = Math.min(least, s.x);
    }
    expect(least).toBeLessThan(-0.005);
    let most = 0;
    for (let i = 0; i < 90; i++) {
      stepSwing(s, 1 / 60, 0.04, 0);
      most = Math.max(most, s.x);
    }
    expect(most).toBeGreaterThan(0.0005);
    expect(Math.abs(s.x)).toBeLessThan(0.0005);
  });

  it('never swings too far, however hard the hand is pulled', () => {
    const s = createSwing();
    for (let i = 0; i < 100; i++) {
      stepSwing(s, 1 / 60, Math.sin(i) * 3, Math.cos(i * 1.7) * 3);
      expect(Math.hypot(s.x, s.y)).toBeLessThanOrEqual(MAX_SWING * 1.0001);
    }
  });
});
