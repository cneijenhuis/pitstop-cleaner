import { describe, expect, it } from 'vitest';
import { LINES, radioLine, subject } from './radio.ts';
import { points, score } from './score.ts';

const stop = (coverage: number, quality = 1, overrun = 0) => score({ coverage, quality, overrun });

describe('points for clean glass', () => {
  it('follows the curve, rounded down', () => {
    for (const [share, want] of [[0, 0], [0.45, 25], [0.9, 50], [0.93, 62], [0.96, 75], [0.98, 88], [0.998, 100], [1, 100]] as const) {
      expect(points(share), String(share)).toBe(want);
    }
    expect(stop(0.995).total).toBeGreaterThan(95);
    expect(stop(0.995).total).toBeLessThan(100);
    expect(points(0.8999)).toBe(49);
    expect(points(0.997999)).toBe(99);
    // A hair below from adding up is not a point less.
    expect(points(0.96 - 1e-12)).toBe(75);
    expect(points(0.998 - 1e-12)).toBe(100);
    let last = 0;
    for (let i = 0; i <= 1000; i++) {
      expect(points(i / 1000)).toBeGreaterThanOrEqual(last);
      last = points(i / 1000);
    }
  });
});

describe('points lost', () => {
  it('counts smeared glass as not cleaned', () => {
    const smeared = stop(0.98, 0.98);
    expect(smeared.clean).toBe(88);
    expect(smeared.smears).toBe(points(0.98 * 0.98) - 88);
    expect(smeared.total).toBeLessThan(stop(0.98).total);
    // Never touched: nothing, although nothing is smeared.
    expect(stop(0)).toMatchObject({ clean: 0, smears: 0, total: 0 });
  });

  it('takes ten for every second begun, and never goes below 0', () => {
    expect(stop(0.96, 1, 1.2)).toEqual({ clean: 75, smears: 0, overrun: -20, total: 55 });
    expect(stop(1, 1, 2.3).overrun).toBe(-30);
    expect(stop(1, 1, 2 + 1e-9).overrun).toBe(-20);
    expect(stop(1, 1, 0.01).overrun).toBe(-10);
    expect(stop(1, 1, 15).total).toBe(0);
    expect(Object.is(stop(1).overrun, 0)).toBe(true);
    expect(Object.is(stop(1).smears, 0)).toBe(true);
  });
});

describe('the driver on the radio', () => {
  const said = (coverage: number, quality: number, overrun: number, zoneCoverage = coverage, restCoverage = coverage) =>
    subject({ coverage, zoneCoverage, restCoverage }, stop(coverage, quality, overrun));

  it('names the costliest fault', () => {
    expect(said(0.99, 1, 4)).toBe('held');
    expect(said(0.98, 0.95, 0)).toBe('smears');
    expect(said(0.96, 1, 0, 0.9, 0.98)).toBe('sight');
    expect(said(0.96, 1, 0, 0.98, 0.95)).toBe('dirt');
    expect(said(0, 1, 0)).toBe('filthy');
    expect(said(0.5, 1, 0, 0.3, 0.6)).toBe('filthy');
    // Held a second, but most was lost to the dirt.
    expect(said(0.9, 1, 1)).toBe('dirt');
  });

  it('fits the points when nothing cost many points', () => {
    expect(said(0.997, 1, 0, 0.99, 1)).toBe('spotless');
    expect(said(0.987, 1, 0)).toBe('good');
    expect(said(0.985, 0.99, 0)).toBe('fair');
    // Full praise from 95 points on, content from 85.
    const fits = (total: number) => subject({ coverage: 1, zoneCoverage: 1, restCoverage: 1 }, { clean: 100, smears: 0, overrun: 0, total });
    expect([95, 94, 85, 84].map(fits)).toEqual(['spotless', 'good', 'good', 'fair']);
  });

  it('says the same for the same stop, and has several lines for each', () => {
    const points = stop(0.96);
    const zone = { coverage: 0.96, zoneCoverage: 0.96, restCoverage: 0.96 };
    expect(radioLine(zone, points, 7)).toBe(radioLine(zone, points, 7));
    expect(new Set([0, 1, 2].map((seed) => radioLine(zone, points, seed))).size).toBe(3);
    for (const lines of Object.values(LINES)) expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(radioLine(zone, points, 4294967295)).toBeTruthy();
  });
});
