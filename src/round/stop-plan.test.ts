import { describe, expect, it } from 'vitest';
import { JUMP_DURATION } from '../camera/jump.ts';
import { BOARD_LIFT, LIFT, PAT_AWAY, PAT_EVERY, PAT_FIRST, PAT_SECOND, boardFree, carLift, lastPat, patHeight, patting, releasing, stopPlan } from './stop-plan.ts';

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

  it('has each hand up after its last wheel, all of them before the car is let down, and the board up before it goes', () => {
    for (const stop of STOPS) {
      const plan = stopPlan(stop);
      plan.hands.forEach((h, i) => {
        expect(h.from).toBeGreaterThan(plan.wheels[i]!.tighten.to);
        expect(h.to).toBeLessThan(plan.down.from);
      });
      expect(new Set(plan.hands.map((h) => h.to.toFixed(2))).size).toBe(4);
      const free = (t: number, aboard = false, phase: 'stopped' | 'leaving' = 'stopped') => releasing({ phase, t, stop, aboard }, plan);
      expect(free(plan.down.to - 0.05)).toBe(false);
      expect(boardFree(plan) + BOARD_LIFT).toBeLessThan(plan.done);
      expect(free(boardFree(plan))).toBe(true);
      // While somebody is on the car it stays down, however long that takes.
      expect(free(stop + 20, true)).toBe(false);
      expect(free(0, false, 'leaving')).toBe(true);
    }
    // After a hop off at the last moment, too, it is up before the car goes.
    expect(BOARD_LIFT).toBeLessThan(JUMP_DURATION);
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

  it('has the fuel man pat the car twice, pause and repeat, only in an overrun and until the player hops off', () => {
    const pats = (off?: number) => {
      const times = new Set<number>();
      for (let t = 0; t < 35; t += 1 / 60) {
        const at = lastPat({ phase: 'stopped', t, stop: 30, off });
        if (at !== null) times.add(at);
      }
      return [...times].map((at) => at - 30);
    };
    expect(pats().slice(0, 4).map((at) => +at.toFixed(6))).toEqual([PAT_FIRST, PAT_FIRST + PAT_SECOND, PAT_FIRST + PAT_EVERY, PAT_FIRST + PAT_EVERY + PAT_SECOND].map((at) => +at.toFixed(6)));
    for (const at of pats()) expect(patHeight(at)).toBeCloseTo(0, 6);
    expect(pats(30 + PAT_FIRST + 0.1)).toHaveLength(1);
    expect(pats(29.8)).toEqual([]);
    expect(patting({ phase: 'stopped', t: 30, stop: 30 })).toBe(0);
    expect(patting({ phase: 'stopped', t: 32, stop: 30 })).toBe(1);
    // Away again by the time the player lands and the car goes.
    expect(PAT_AWAY).toBeLessThan(JUMP_DURATION);
    expect(patting({ phase: 'stopped', t: 32 + PAT_AWAY, stop: 30, off: 32 })).toBeCloseTo(0, 9);
    expect(patting({ phase: 'leaving', t: 0, stop: 30, off: 32 })).toBe(0);
  });
});
