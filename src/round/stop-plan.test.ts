import { describe, expect, it } from 'vitest';
import { LIFT, carLift, stopPlan } from './stop-plan.ts';

const STOPS = [10, 11.5, 30, 120];

describe('stop plan', () => {
  it('changes wheels and fuels only while the car is up, each wheel in order, for every length', () => {
    for (const stop of STOPS) {
      const plan = stopPlan(stop);
      expect(plan.wheels).toHaveLength(4);
      for (const w of plan.wheels) {
        const times = [plan.up.to, w.loosen.from, w.loosen.to, w.off.from, w.off.to, w.on.from, w.on.to, w.tighten.from, w.tighten.to, plan.down.from];
        expect(times).toEqual([...times].sort((a, b) => a - b));
      }
      expect(plan.fuel.from).toBeGreaterThan(plan.up.to);
      expect(plan.fuel.to).toBeLessThan(plan.down.from);
      expect(plan.down.to).toBeLessThan(plan.ignition);
      expect(plan.ignition).toBeLessThan(plan.done);
      expect(plan.done).toBe(stop);
    }
  });

  it('never lets two mechanics start or finish together', () => {
    for (const stop of STOPS) {
      for (const key of ['loosen', 'on'] as const) {
        expect(new Set(stopPlan(stop).wheels.map((w) => w[key].from.toFixed(2))).size).toBe(4);
      }
    }
  });

  it('lifts the car after it has stopped and has it down before the crew is done, also in an overrun', () => {
    const lift = (phase: 'arriving' | 'stopped' | 'leaving', t: number) => carLift({ phase, t, stop: 30 });
    expect([lift('arriving', 3.9), lift('stopped', 0), lift('leaving', 0)]).toEqual([0, 0, 0]);
    expect([lift('stopped', 1), lift('stopped', 15), lift('stopped', 28.8)]).toEqual([LIFT, LIFT, LIFT]);
    expect([lift('stopped', 29.7), lift('stopped', 44)]).toEqual([0, 0]);
    for (let t = 0; t < 31; t += 1 / 60) expect(Math.abs(lift('stopped', t + 1 / 60) - lift('stopped', t))).toBeLessThan(0.005);
  });
});
