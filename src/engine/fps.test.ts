import { describe, expect, it } from 'vitest';
import { FpsMeter } from './fps.ts';

describe('FpsMeter', () => {
  it('reports about 60 fps at 60 Hz, at least once per second', () => {
    const m = new FpsMeter();
    const reports: number[] = [];
    for (let i = 0; i <= 120; i++) {
      const r = m.frame((i * 1000) / 60);
      if (r !== null) reports.push(r);
    }
    expect(reports.length).toBeGreaterThanOrEqual(2);
    for (const r of reports) expect(r).toBeGreaterThan(55);
  });

  it('reports nothing before the window closes', () => {
    const m = new FpsMeter(500);
    expect(m.frame(0)).toBeNull();
    expect(m.frame(100)).toBeNull();
  });
});
