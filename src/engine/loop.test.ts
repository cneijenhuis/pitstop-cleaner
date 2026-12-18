import { describe, expect, it } from 'vitest';
import { GameLoop, STEP } from './loop.ts';

function setup() {
  let t = 1000;
  let updates = 0;
  let renders = 0;
  let sim = 0;
  const loop = new GameLoop({
    now: () => t,
    update: (dt) => {
      updates++;
      sim += dt;
    },
    render: () => {
      renders++;
    },
  });
  return {
    loop,
    advance: (ms: number) => {
      t += ms;
    },
    get updates() {
      return updates;
    },
    get renders() {
      return renders;
    },
    get sim() {
      return sim;
    },
  };
}

describe('GameLoop', () => {
  it('runs about two steps per 33 ms frame and keeps pace with real time', () => {
    const s = setup();
    s.loop.start();
    for (let i = 0; i < 30; i++) {
      s.advance(33);
      s.loop.frame();
    }
    expect(s.renders).toBe(30);
    expect(s.updates).toBeGreaterThanOrEqual(59);
    expect(s.updates).toBeLessThanOrEqual(60);
    expect(Math.abs(s.sim - 0.99)).toBeLessThan(STEP);
  });

  it('runs one step per 16.67 ms frame', () => {
    const s = setup();
    s.loop.start();
    for (let i = 0; i < 60; i++) {
      s.advance(1000 / 60);
      s.loop.frame();
    }
    expect(s.updates).toBe(60);
  });

  it('caps a 1 s stall at 5 steps and drops the rest', () => {
    const s = setup();
    s.loop.start();
    s.advance(1000);
    expect(s.loop.frame()).toBe(5);
    expect(s.renders).toBe(1);
    s.advance(16.67);
    expect(s.loop.frame()).toBe(1); // backlog was dropped, not carried over
  });

  it('pauses and resumes without a time jump', () => {
    const s = setup();
    s.loop.start();
    s.advance(16.67);
    s.loop.frame();
    const before = s.updates;
    s.loop.stop();
    s.advance(10_000);
    expect(s.loop.frame()).toBe(0);
    expect(s.updates).toBe(before);
    s.loop.start();
    s.advance(1);
    s.loop.frame();
    expect(s.updates).toBe(before);
  });

  it('passes the leftover fraction as alpha', () => {
    let alpha = -1;
    let t = 0;
    const loop = new GameLoop({ now: () => t, update: () => {}, render: (a) => (alpha = a) });
    loop.start();
    t = 1000 / 60 + 1000 / 120; // 1.5 steps
    loop.frame();
    expect(alpha).toBeCloseTo(0.5, 5);
  });
});
