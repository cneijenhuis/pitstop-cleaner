import { describe, expect, it } from 'vitest';
import { gaugeOf } from './gauge.ts';
import { cardLines } from './round-ui.ts';

const at = (t: number) => ({ phase: 'stopped' as const, t, stop: 30 });

describe('gauge', () => {
  it('runs empty, turns yellow for the last five seconds and counts the overrun up', () => {
    expect(gaugeOf(at(0), 0)).toEqual({ fill: 1, level: 'work', text: '' });
    expect(gaugeOf(at(15), 0)).toEqual({ fill: 0.5, level: 'work', text: '' });
    expect(gaugeOf(at(24.9), 0)?.level).toBe('work');
    expect(gaugeOf(at(25), 0)?.level).toBe('last');
    expect(gaugeOf(at(30), 0)?.fill).toBe(0);
    expect(gaugeOf(at(32.5), 2.5)).toMatchObject({ level: 'over', text: '+3 s' });
    expect(gaugeOf(at(45), 15)).toEqual({ fill: 1, level: 'over', text: '+15 s' });
  });

  it('is away when there is nothing to time', () => {
    for (const phase of ['ready', 'arriving', 'leaving', 'over'] as const) expect(gaugeOf({ phase, t: 0, stop: 30 }, 0)).toBeNull();
  });

  it('changes at most eight times a second', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 60; i++) seen.add(gaugeOf(at(10 + i / 60), 0)!.fill);
    expect(seen.size).toBeLessThanOrEqual(9);
  });
});

describe('end card', () => {
  it('says what was cleaned, smeared and overrun', () => {
    expect(cardLines({ coverage: 0.834, quality: 0.94, overrun: 0, stumbles: 0, hoodTime: 1 })).toEqual([
      ['Cleaned', '83%'],
      ['Smeared', '6%'],
      ['Overrun', 'none'],
    ]);
    expect(cardLines({ coverage: 1, quality: 1, overrun: 15, stumbles: 0, hoodTime: 1 })[2]).toEqual(['Overrun', '+15.0 s']);
  });
});
