import { describe, expect, it } from 'vitest';
import { computeSize } from './sizing.ts';

describe('computeSize', () => {
  it('caps the pixel ratio at 2', () => {
    const s = computeSize({ innerWidth: 390, innerHeight: 844, devicePixelRatio: 3 });
    expect(s.pixelRatio).toBe(2);
  });

  it('keeps a lower pixel ratio', () => {
    expect(computeSize({ innerWidth: 800, innerHeight: 600, devicePixelRatio: 1.5 }).pixelRatio).toBe(1.5);
  });

  it('prefers the visual viewport', () => {
    const s = computeSize({
      innerWidth: 390,
      innerHeight: 844,
      devicePixelRatio: 2,
      visualViewport: { width: 390, height: 785 },
    });
    expect(s.height).toBe(785);
  });

  it('falls back to the window and swaps aspect on rotation', () => {
    const portrait = computeSize({ innerWidth: 390, innerHeight: 844, devicePixelRatio: 2 });
    const landscape = computeSize({ innerWidth: 844, innerHeight: 390, devicePixelRatio: 2 });
    expect(portrait.aspect).toBeCloseTo(390 / 844);
    expect(landscape.aspect).toBeCloseTo(844 / 390);
  });

  it('never returns a zero size', () => {
    const s = computeSize({ innerWidth: 0, innerHeight: 0, devicePixelRatio: 0 });
    expect(s.width).toBe(1);
    expect(s.pixelRatio).toBe(1);
  });
});
