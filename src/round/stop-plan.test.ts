import { describe, expect, it } from 'vitest';
import { JUMP_HURRY, JUMP_TIME } from '../camera/jump.ts';
import { BOARD_LIFT, LIFT, MISHAP, PAT_AWAY, PAT_EVERY, PAT_FIRST, PAT_SECOND, boardFree, carLift, lastPat, patHeight, patting, grabbing, waveSweep, releasing, stopPlan, WHEEL_FREE, WHEEL_WIGGLE } from './stop-plan.ts';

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
    expect(BOARD_LIFT).toBeLessThan(JUMP_HURRY.standing);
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
        // Six to eight metres at a jog.
        expect(round.to - round.from).toBeLessThan(2.6);
        for (const way of [bring, back]) expect(way.to - way.from).toBeLessThan(3.4);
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
    expect(PAT_AWAY).toBeLessThan(JUMP_TIME.standing);
    expect(patting({ phase: 'stopped', t: 32 + PAT_AWAY, stop: 30, off: 32 })).toBeCloseTo(0, 9);
    expect(patting({ phase: 'leaving', t: 0, stop: 30, off: 32 })).toBe(0);
  });

  it('leaves no hub bare for longer than it takes to put the next wheel on, however long the stop is', () => {
    for (const stop of STOPS) for (let seed = 0; seed < 50; seed++) for (const { off, on } of stopPlan(stop, seed).wheels) expect(on.from - off.to).toBeLessThan(1.2);
  });
});

describe('small mishaps', () => {
  const SEEDS = Array.from({ length: 200 }, (_, seed) => seed);

  it.each([20, 30, 120])('are one to four in every stop, cost 0.5 to 1.5 s each, and differ from seed to seed (stop %i)', (stop) => {
    const kinds = new Map<string, number>();
    const counts = new Set<number>();
    for (const seed of SEEDS) {
      const { mishaps, wheels } = stopPlan(stop, seed);
      counts.add(mishaps.length);
      expect(mishaps.length, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      expect(mishaps.length, `seed ${seed}`).toBeLessThanOrEqual(4);
      // Everybody meets a gun that does not catch, with time to notice it.
      expect(Math.max(...mishaps.map(({ kind, cost }) => (kind === 'loosen' || kind === 'tighten' ? cost : 0))), `seed ${seed}`).toBeGreaterThan(0.75);
      for (const { wheel, kind, cost } of mishaps) {
        expect(cost).toBeGreaterThanOrEqual(MISHAP[0]);
        expect(cost).toBeLessThanOrEqual(MISHAP[1]);
        kinds.set(`${wheel} ${kind}`, (kinds.get(`${wheel} ${kind}`) ?? 0) + 1);
        // It is in the times of the wheel, and nowhere else.
        const w = wheels[wheel]!;
        const lost = { off: w.free - w.off.from - WHEEL_FREE, on: w.seated - w.on.from - WHEEL_WIGGLE, loosen: w.loosen.from - (w.slips.loosen?.from ?? 0), tighten: w.tighten.from - (w.slips.tighten?.from ?? 0) }[kind];
        expect(lost, `${kind} of ${wheel}, seed ${seed}`).toBeCloseTo(cost, 6);
      }
      const slips = wheels.flatMap((w) => [w.slips.loosen, w.slips.tighten]).filter((s) => s).length;
      expect(slips).toBe(mishaps.filter(({ kind }) => kind === 'loosen' || kind === 'tighten').length);
    }
    expect(kinds.size).toBe(16);
    expect(counts.size).toBe(4);
  });

  it.each([20, 30, 120])('never spoil the stop: everything in its order, hands up before the car is let down, and the same again for the same seed (stop %i)', (stop) => {
    for (const seed of SEEDS) {
      const plan = stopPlan(stop, seed);
      expect(stopPlan(stop, seed)).toEqual(plan);
      expect(plan.done).toBe(stop);
      for (const { first, second, round, pick, bring, back, hand } of plan.pairs) {
        const [a, b] = [plan.wheels[first]!, plan.wheels[second]!];
        for (const { slips, loosen, off, free, aside, on, seated, tighten } of [a, b]) {
          const times = [plan.up.to, slips.loosen?.from ?? loosen.from, slips.loosen?.to ?? loosen.from, loosen.from, loosen.to, off.from, free, off.to, aside, on.from, seated, slips.tighten?.from ?? tighten.from, slips.tighten?.to ?? tighten.from, tighten.from, tighten.to];
          expect(times, `seed ${seed}`).toEqual([...times].sort((x, y) => x - y));
        }
        expect(round.from).toBeGreaterThan(a.tighten.to);
        expect(round.from - a.tighten.to, `seed ${seed}`).toBeLessThanOrEqual(1.5);
        expect(round.to).toBeLessThan(b.slips.loosen?.from ?? b.loosen.from);
        expect(pick.from).toBeGreaterThan(a.laid);
        expect(bring.to).toBe(b.on.from);
        expect(back.from).toBe(b.lifted.to);
        expect(b.laid).toBeLessThan(stop - 0.3);
        expect(hand.to).toBeLessThan(plan.down.from);
      }
    }
  });

  it('leave the crew at the same pace in every longer stop: done after about 16 to 20 s, the rear pair out of step', () => {
    let done = 0;
    for (const seed of SEEDS) {
      const { wheels, pairs, mishaps } = stopPlan(30, seed);
      const long = stopPlan(120, seed);
      expect([long.wheels, long.mishaps]).toEqual([wheels, mishaps]);
      const [front, rear] = [wheels[1]!, wheels[3]!].map((w) => (w.slips.loosen ?? w.loosen).from) as [number, number];
      expect(rear - front, `seed ${seed}`).toBeGreaterThan(0.25);
      const last = pairs.map(({ second }) => wheels[second]!.tighten.to);
      expect(Math.min(...last)).toBeGreaterThan(14);
      expect(Math.max(...last)).toBeLessThan(21);
      done += Math.max(...last) / SEEDS.length;
    }
    expect(done).toBeGreaterThan(16);
    expect(done).toBeLessThan(20);
  });
});

describe('second wheels put off', () => {
  const SEEDS = Array.from({ length: 200 }, (_, seed) => seed);

  it('sends the carriers five seconds later with them where there is room, and keeps the end of the stop', () => {
    for (const stop of [30, 32.5, 45, 120]) for (const seed of SEEDS) {
      const plan = stopPlan(stop, seed, 5);
      for (const { second, round, pick, bring, hand } of plan.pairs) {
        const wheel = plan.wheels[second]!;
        // He has the wheel ready and waits with it; the gun mechanic goes round shortly before him.
        if (stop >= 32.5) expect(bring.from - pick.to, `seed ${seed}, ${stop}`).toBeCloseTo(5, 6);
        expect(pick.from).toBeGreaterThan(plan.wheels[plan.pairs[0].second === second ? plan.pairs[0].first : plan.pairs[1].first]!.laid);
        expect(bring.from - round.from).toBeGreaterThan(1.5);
        expect(bring.from - round.from).toBeLessThan(5);
        expect(hand.to).toBeLessThan(plan.down.from);
        expect(wheel.laid).toBeLessThan(stop - 0.3);
      }
      expect([plan.done, plan.fuel.to, plan.down.from, plan.ignition]).toEqual([stop, stop - 2.6, stop - 1.3, stop - 0.3]);
    }
  });

  it('puts them off less or not at all in a stop too short for it', () => {
    for (const seed of SEEDS) {
      for (const stop of [20, 22, 25, 28]) {
        const plan = stopPlan(stop, seed, 5);
        for (const { second, hand } of plan.pairs) {
          expect(plan.wheels[second]!.tighten.to, `seed ${seed}, ${stop}`).toBeLessThan(stop - 2.4);
          expect(hand.to).toBeLessThan(plan.down.from);
        }
        if (stop === 20) expect(plan.pairs.map((p) => p.bring.from - p.pick.to)).toEqual([0, 0]);
      }
    }
  });
});

describe('hands at the end', () => {
  it.each([20, 22, 24, 30, 120])('go up when the work is done, for about 3 s until the nod, and again once the hose is off (stop %i)', (stop) => {
    for (let seed = 0; seed < 200; seed++) {
      const { pairs, fuel, down } = stopPlan(stop, seed);
      if (stop >= 30) expect(pairs.every(({ rest }) => rest)).toBe(true);
      if (stop === 20) expect(pairs.some(({ rest }) => rest)).toBe(false);
      const nods: number[] = [];
      for (const { hand, rest } of pairs) if (rest) {
        const { nod, lower, raise } = rest;
        nods.push(nod);
        expect(nod).toBeGreaterThan(hand.to + 1);
        expect(lower.from).toBeGreaterThan(nod + 0.5);
        expect(lower.from - hand.to, `seed ${seed}`).toBeGreaterThan(2.5);
        expect(lower.from - hand.to, `seed ${seed}`).toBeLessThan(4);
        expect(raise.from).toBeGreaterThan(lower.to + 1);
        expect(raise.from).toBeGreaterThan(fuel.to);
        expect(raise.to).toBeLessThan(down.from);
      }
      // One look at a time.
      if (nods.length > 1) expect(Math.abs(nods[0]! - nods[1]!)).toBeGreaterThan(1.2);
    }
  });
});

describe('waving the player off', () => {
  /** How often the hand beckons between two moments after all is done. */
  const beats = (from: number, to: number) => {
    const seen = new Set<number>();
    for (let late = from; late < to; late += 1 / 60) {
      const at = lastPat({ phase: 'stopped', t: 30 + late, stop: 30 });
      if (at !== null && at - 30 >= from) seen.add(at);
    }
    return seen.size;
  };

  it('gets more urgent, and ends in a reach for them', () => {
    expect(beats(6, 10)).toBeGreaterThan(beats(1, 5));
    expect(beats(10, 14)).toBeGreaterThan(beats(6, 10));
    expect(waveSweep(0.5)).toBe(0);
    for (const late of [2, 7, 12]) expect(Math.max(...Array.from({ length: 120 }, (_, k) => Math.abs(waveSweep(late + k / 60))))).toBeGreaterThan(0.9);
    expect(grabbing(14)).toBe(0);
    expect(grabbing(15)).toBe(1);
    // Nothing of it jumps.
    for (let late = 0; late < 15; late += 1 / 120) {
      for (const f of [patHeight, waveSweep, grabbing]) expect(Math.abs(f(late + 1 / 120) - f(late)), `${f.name} at ${late.toFixed(2)}`).toBeLessThan(0.2);
    }
  });
});
