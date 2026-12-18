import { describe, expect, it } from 'vitest';
import { DUSK, duskLighting, lightingFor } from './time-of-day.ts';

describe('lightingFor', () => {
  it('is deterministic', () => {
    expect(lightingFor(DUSK)).toEqual(lightingFor(DUSK));
    expect(lightingFor(7.3)).toEqual(lightingFor(7.3));
  });

  it('makes the floodlights stronger than the sun at dusk', () => {
    const p = duskLighting();
    expect(p.time).toBe(DUSK);
    expect(p.floodStrength).toBeGreaterThan(p.sunIntensity);
  });

  it('keeps the sun direction normalised and low at dusk', () => {
    const [x, y, z] = duskLighting().sunDirection;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 6);
    expect(y).toBeLessThan(0.2);
  });

  it('wraps hours and stays continuous across the day boundary', () => {
    expect(lightingFor(25).skyTop).toBe(lightingFor(1).skyTop);
    const a = lightingFor(23.999);
    const b = lightingFor(0);
    expect(Math.abs(a.floodStrength - b.floodStrength)).toBeLessThan(0.01);
  });

  it('returns plain data only', () => {
    expect(JSON.parse(JSON.stringify(duskLighting()))).toEqual(duskLighting());
  });
});
