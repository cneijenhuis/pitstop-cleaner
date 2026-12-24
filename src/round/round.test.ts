import { describe, expect, it, vi } from 'vitest';
import { JUMP_HURRY, JUMP_TIME, JUMP_WAIT } from '../camera/jump.ts';
import { passing } from './passing.ts';
import { stopPlan } from './stop-plan.ts';
import { ARRIVE_TIME, LEAVE_TIME } from './phase.ts';
import { CARD_GUARD, DEFAULT_STOP, PULL_OFF, Round, STUMBLE_TIME, parseStop } from './round.ts';

const DT = 1 / 60;

function setup(stop = 30) {
  const measure = vi.fn(() => ({ coverage: 0.5, quality: 0.9, zoneCoverage: 0.6, restCoverage: 0.4 }));
  const round = new Round({ stop, dirtiness: 0.6, seed: 7 }, measure);
  let steps = 0;
  const step = () => {
    round.step(DT);
    steps++;
  };
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) step();
  };
  const until = (done: () => boolean) => {
    for (let i = 0; !done(); i++) {
      if (i > 20000) throw new Error('never');
      step();
    }
  };
  const arrive = () => {
    round.start();
    until(() => round.phase === 'stopped');
  };
  return { round, measure, run, until, arrive, steps: () => steps };
}

describe('round', () => {
  it('waits for the start, then the car arrives in four seconds and stands', () => {
    const { round, run } = setup();
    run(10);
    expect(round.moment).toEqual({ phase: 'ready', t: 0, stop: 30, seed: 7 });
    round.start();
    run(ARRIVE_TIME - DT);
    expect(round.phase).toBe('arriving');
    run(DT);
    expect(round.phase).toBe('stopped');
    expect(round.moment.t).toBeCloseTo(0);
  });

  it('jumps on and off, and may jump again while the crew works', () => {
    const { round, arrive, run } = setup();
    arrive();
    for (let i = 0; i < 2; i++) {
      round.jump();
      expect(round.stance).toMatchObject({ at: 'jumping', to: 'hood' });
      run(JUMP_TIME.hood);
      expect(round.stance.at).toBe('hood');
      round.jump();
      expect(round.stance.at).toBe('hood');
      round.hopOff();
      run(JUMP_TIME.standing);
      expect(round.stance.at).toBe('standing');
    }
    expect(round.record).toBeNull();
    expect(round.phase).toBe('stopped');
  });

  it('releases the car when the crew is done and the player stands', () => {
    const { round, arrive, run, measure } = setup(10);
    arrive();
    round.jump();
    run(5);
    round.hopOff();
    run(1);
    expect(round.phase).toBe('stopped');
    run(4);
    expect(round.phase).toBe('leaving');
    expect(measure).toHaveBeenCalledTimes(1);
    expect(round.record).toEqual({ coverage: 0.5, quality: 0.9, zoneCoverage: 0.6, restCoverage: 0.4, overrun: 0, stumbles: 0, hoodTime: expect.closeTo(5 - JUMP_TIME.hood, 1) });
    round.jump();
    expect(round.stance.at).toBe('standing');
    run(LEAVE_TIME);
    expect(round.phase).toBe('over');
  });

  it('counts overrun until the landing beside the car', () => {
    const { round, arrive, run, until } = setup(10);
    arrive();
    round.jump();
    run(12);
    expect(round.phase).toBe('stopped');
    round.hopOff();
    until(() => round.phase === 'leaving');
    expect(round.record?.overrun).toBeCloseTo(2 + JUMP_TIME.standing, 1);
    // A hop-off under way when the crew finishes counts too.
    const late = setup(10);
    late.arrive();
    late.round.jump();
    late.run(10 - JUMP_TIME.standing / 2);
    late.round.hopOff();
    late.until(() => late.round.phase === 'leaving');
    expect(late.round.record?.overrun).toBeCloseTo(JUMP_TIME.standing / 2, 1);
  });

  it('lets somebody pass on the way, for which hopping off costs no overrun', () => {
    // Hopping off later and later: the longest is the one that lets the carrier with the last old wheel pass.
    let [longest, at] = [0, 0];
    for (let t = 15; t < 28; t += 0.1) {
      const time = passing(stopPlan(30, 7))('standing', t);
      expect(time).toBeGreaterThanOrEqual(JUMP_HURRY.standing);
      expect(time).toBeLessThanOrEqual(JUMP_TIME.standing + JUMP_WAIT + 1e-9);
      if (time > longest) [longest, at] = [time, t];
    }
    expect(longest).toBeGreaterThan(JUMP_TIME.standing + 0.3);
    const { round, arrive, run, until } = setup();
    arrive();
    round.jump();
    run(at);
    round.hopOff();
    const { t } = round.moment;
    let last = -1;
    until(() => {
      if (round.stance.at !== 'jumping') return true;
      expect(round.stance.progress).toBeGreaterThan(last);
      last = round.stance.progress;
      return false;
    });
    expect(round.moment.t - t).toBeCloseTo(longest, 1);
    expect(round.overrun).toBe(0);
  });

  it('allows a jump that lands after the crew is done, as overrun already, but none once it is done', () => {
    const { round, arrive, run, until } = setup(10);
    arrive();
    run(10 - 0.2);
    round.jump();
    expect(round.stance.at).toBe('jumping');
    run(JUMP_TIME.hood);
    expect(round.stance.at).toBe('hood');
    expect(round.overrun).toBeGreaterThan(0.4);
    round.hopOff();
    until(() => round.phase === 'leaving');
    expect(round.record?.overrun).toBeCloseTo(JUMP_TIME.hood - 0.2 + JUMP_TIME.standing, 1);
  });

  it('takes the player off after 15 seconds of overrun and records exactly 15', () => {
    const { round, arrive, run, until } = setup(10);
    arrive();
    round.jump();
    run(10 + PULL_OFF - DT);
    expect(round.stance.at).toBe('hood');
    run(DT);
    expect(round.stance).toMatchObject({ at: 'jumping', to: 'standing' });
    until(() => round.phase === 'leaving');
    expect(round.record?.overrun).toBe(PULL_OFF);
  });

  it('puts the landing back by exactly one second after a stumble, whatever else is tapped', () => {
    const landing = (early: number | null) => {
      const scene = setup();
      const { round, run, until, steps } = scene;
      round.start();
      if (early === null) until(() => round.phase === 'stopped');
      else {
        run(early);
        round.jump();
        expect(round.stance).toMatchObject({ at: 'standing', stumble: 0 });
        round.jump();
        until(() => round.phase === 'stopped');
      }
      until(() => {
        round.jump();
        return round.stance.at === 'hood';
      });
      return { at: steps(), round, scene };
    };
    const perfect = landing(null);
    for (const early of [0.1, 2, ARRIVE_TIME - DT]) {
      const stumbled = landing(early);
      expect(stumbled.at - perfect.at).toBe(60);
      stumbled.round.hopOff();
      stumbled.scene.until(() => stumbled.round.stance.at === 'standing');
      stumbled.scene.until(() => stumbled.round.phase === 'leaving');
      expect(stumbled.round.record?.stumbles).toBe(1);
    }
  });

  it('shows the stumble for about a second', () => {
    const { round, run } = setup();
    round.start();
    run(1);
    round.jump();
    run(STUMBLE_TIME / 2);
    expect(round.stance).toEqual({ at: 'standing', stumble: expect.closeTo(0.5, 5) });
    run(STUMBLE_TIME);
    expect(round.stance).toEqual({ at: 'standing', stumble: null });
  });

  it('goes on with the same stumble when tapped again during it', () => {
    const { round, run } = setup();
    round.start();
    run(1);
    round.jump();
    run(STUMBLE_TIME / 2);
    round.jump();
    expect(round.stance).toEqual({ at: 'standing', stumble: expect.closeTo(0.5, 5) });
  });

  it('lets the car leave a player who never jumped as soon as the crew is done', () => {
    const { round, arrive, run } = setup(10);
    arrive();
    run(10 - DT);
    expect(round.phase).toBe('stopped');
    run(DT);
    expect(round.phase).toBe('leaving');
    expect(round.record).toMatchObject({ overrun: 0, hoodTime: 0 });
  });

  it('says since when the player is on the way off, for the crew to make room', () => {
    const { round, arrive, run } = setup(10);
    arrive();
    round.jump();
    run(2);
    expect(round.moment.off).toBeUndefined();
    round.hopOff();
    const { t } = round.moment;
    run(0.2);
    expect(round.moment.off).toBe(t);
    run(1);
    round.jump();
    run(0.2);
    expect(round.moment.off).toBeUndefined();
  });

  it('goes on to the next stop from the end card, but not at once', () => {
    const { round, arrive, run, until } = setup(10);
    expect(round.next(1)).toBe(false);
    arrive();
    until(() => round.phase === 'over');
    run(CARD_GUARD - 2 * DT);
    expect(round.next(1)).toBe(false);
    run(2 * DT);
    expect(round.next(1)).toBe(true);
    expect(round.moment).toEqual({ phase: 'ready', t: 0, stop: 10, seed: 1 });
    expect(round.settings.seed).toBe(1);
    expect(round.record).toBeNull();
    expect(round.overrun).toBe(0);
    expect(round.hasJumped).toBe(false);
  });

  it('can be broken off anywhere and set up anew', () => {
    const { round, arrive, run } = setup(10);
    arrive();
    round.jump();
    run(3);
    round.reset({ seed: 5, level: 'hard' });
    expect(round.moment).toEqual({ phase: 'ready', t: 0, stop: 10, seed: 5 });
    expect(round.settings).toMatchObject({ seed: 5, level: 'hard', stop: 10 });
    expect([round.hasJumped, round.record, round.stance]).toEqual([false, null, { at: 'standing', stumble: null }]);
  });
});

describe('the player aboard', () => {
  it('is told from the jump onto the car until the jump off it begins', () => {
    const { round, run, until, arrive } = setup();
    expect(round.moment.aboard).toBeFalsy();
    arrive();
    expect(round.moment.aboard).toBeFalsy();
    round.jump();
    run(DT);
    expect(round.moment.aboard).toBe(true);
    until(() => round.stance.at === 'hood');
    expect(round.moment.aboard).toBe(true);
    round.hopOff();
    run(DT);
    expect(round.moment.aboard).toBeFalsy();
  });
});

describe('stop parameter', () => {
  it('takes 20 to 120 seconds and ignores the rest', () => {
    expect(parseStop('?stop=20')).toBe(20);
    expect(parseStop('?stop=120&seed=3')).toBe(120);
    expect(parseStop('?stop=45.5')).toBe(45.5);
    for (const bad of ['', '?stop=', '?stop=9', '?stop=19.9', '?stop=121', '?stop=abc', '?stop=-20', '?stop=1e2']) {
      expect(parseStop(bad)).toBe(DEFAULT_STOP);
    }
  });
});
