import { describe, expect, it } from 'vitest';
import { hash, mulberry32, noise } from './random.ts';

describe('random', () => {
  it('repeats a sequence for a seed and differs between seeds', () => {
    const take = (seed: number) => Array.from({ length: 5 }, mulberry32(seed));
    expect(take(7)).toEqual(take(7));
    expect(take(7)).not.toEqual(take(8));
    for (const v of take(7)) expect(v >= 0 && v < 1).toBe(true);
  });

  it('gives smooth noise in 0 to 1 that meets the lattice values', () => {
    expect(noise(3, 4, -2)).toBe(hash(3, 4, -2));
    for (let x = -3; x < 3; x += 0.01) {
      const v = noise(3, x, 0.4);
      expect(v >= 0 && v < 1).toBe(true);
      expect(Math.abs(noise(3, x + 0.01, 0.4) - v)).toBeLessThan(0.03);
    }
  });
});
