import { describe, expect, it } from 'vitest';
import { JUMP_DURATION } from '../camera/jump.ts';
import { BOARD_LIFT, LIFT, PAT_AWAY, PAT_EVERY, PAT_FIRST, PAT_SECOND, boardFree, carLift, lastPat, patHeight, patting, releasing, stopPlan } from './stop-plan.ts';

const STOPS = [20, 21.5, 30, 120];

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

  it('has both gun mechanics with a hand up after their second wheel, before the car is let down, and the board up before it goes', () => {
    for (const stop of STOPS) {
      const plan = stopPlan(stop);
      for (const { hand, second, reel } of plan.pairs) {
        expect(hand.from).toBeGreaterThan(plan.wheels[second]!.tighten.to);
        expect(hand.to).toBeLessThan(plan.down.from);
        expect(reel.to).toBeLessThan(plan.down.from);
      }
      expect(plan.pairs[0].hand.to).not.toBeCloseTo(plan.pairs[1].hand.to, 2);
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

  it('changes the wheel at the garages first and then the one opposite, each person with one thing at a time', () => {
    for (const stop of STOPS) {
      const { wheels, pairs, done } = stopPlan(stop);
      expect(pairs.map((p) => [p.first, p.second])).toEqual([[1, 0], [3, 2]]);
      for (const { first, second, round, pick, bring, back } of pairs) {
        const [a, b] = [wheels[first]!, wheels[second]!];
        // The gun mechanic.
        const gun = [a.loosen.from, a.off.to, a.aside, a.tighten.from, a.tighten.to, round.from, round.to, b.loosen.from, b.off.to, b.aside, b.tighten.from];
        expect(gun).toEqual([...gun].sort((x, y) => x - y));
        // The carrier: new wheel on, old one away, the next one round the car, and the last one back.
        const tyre = [a.aside, a.on.from, a.on.to, a.lifted.from, a.lifted.to, a.laid, pick.from, pick.to, bring.to, b.on.to, b.lifted.from, b.lifted.to, back.to, b.laid, done];
        expect(tyre).toEqual([...tyre].sort((x, y) => x - y));
        expect(bring.to).toBe(b.on.from);
        expect(b.aside).toBeLessThan(b.on.from);
        // Six to eight metres, of which nobody runs a single one.
        expect(round.to - round.from).toBeGreaterThan(2.9);
        expect(bring.to - bring.from).toBeGreaterThan(3.4);
        expect(back.to - back.from).toBeGreaterThan(3.4);
      }
      // Eight times a gun, never two at the very same moment.
      expect(new Set(wheels.flatMap((w) => [w.loosen.from, w.tighten.from]).map((t) => t.toFixed(2))).size).toBe(8);
    }
  });

  it('lifts the car after it has stopped and has it down before the crew is done, also in an overrun', () => {
    const lift = (phase: 'arriving' | 'stopped' | 'leaving', t: number) => carLift({ phase, t, stop: 30 });
    expect([lift('arriving', 3.9), lift('stopped', 0), lift('leaving', 0)]).toEqual([0, 0, 0]);
    expect([lift('stopped', 1), lift('stopped', 15), lift('stopped', 28.6)]).toEqual([LIFT, LIFT, LIFT]);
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

  it('leaves no hub of the usual stop bare for longer than it takes to fetch the wheel at leisure', () => {
    for (const { off, on } of stopPlan(30).wheels) expect(on.from - off.to).toBeLessThan(4.2);
  });
});
