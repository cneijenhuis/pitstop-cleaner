import { describe, expect, it } from 'vitest';
import { HAND_DEPTH, HAND_WIDTH, handLayout } from './hand-layout.ts';

describe('handLayout', () => {
  for (const [name, aspect] of [['portrait', 390 / 844], ['landscape', 844 / 390], ['desktop', 1280 / 800]] as const) {
    it(`puts the hands in the lower corners and inside the screen (${name})`, () => {
      const l = handLayout(aspect, 60);
      const halfH = HAND_DEPTH * Math.tan(Math.PI / 6);
      const halfW = halfH * aspect;
      expect(l.left.x).toBeLessThan(0);
      expect(l.right.x).toBeGreaterThan(0);
      expect(l.left.y).toBeLessThan(0);
      expect(Math.abs(l.left.x) + (HAND_WIDTH * l.left.scale) / 2).toBeLessThanOrEqual(halfW);
      expect(l.left.z).toBe(-HAND_DEPTH);
    });
  }

  it('shrinks the hands on narrow screens', () => {
    expect(handLayout(390 / 844, 60).left.scale).toBeLessThan(handLayout(844 / 390, 60).left.scale);
  });
});
