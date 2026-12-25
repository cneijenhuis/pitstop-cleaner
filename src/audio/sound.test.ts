import { describe, expect, it, vi } from 'vitest';
import type { ToolState } from '../tools/tools.ts';
import { noise } from './engine.ts';
import { STUCK, createSound } from './sound.ts';

/** An audio parameter that remembers where it was last sent. */
function param(value = 0) {
  return {
    value,
    target: value,
    writes: 0,
    /** Time of the latest ramp. */
    from: 0,
    setTargetAtTime(v: number, at = 0) {
      this.from = at;
      this.target = v;
      this.writes++;
    },
    setValueAtTime(v: number) {
      this.target = v;
      this.writes++;
    },
    cancelScheduledValues() {},
  };
}

function fakeContext(resume: (ctx: { state: string }) => Promise<void>) {
  const gains: ReturnType<typeof param>[] = [];
  const node = () => ({
    connect() {},
    start() {},
    gain: param(1),
    frequency: param(),
    Q: param(),
    playbackRate: param(1),
    type: '',
    buffer: null,
    loop: false,
  });
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    createBuffer: (_: number, length: number) => ({ length, copyToChannel() {} }),
    createBufferSource: node,
    createBiquadFilter: node,
    createOscillator: node,
    createChannelSplitter: node,
    createChannelMerger: node,
    createGain: () => {
      // Gains start at 0 here, so that an untouched sound reads as silent.
      const n = { ...node(), disconnect() {}, gain: param() };
      gains.push(n.gain);
      return n;
    },
    resume: vi.fn(() => resume(ctx)),
    suspend: vi.fn(async () => void (ctx.state = 'suspended')),
    close: vi.fn(async () => void (ctx.state = 'closed')),
  };
  return { ctx, gains };
}

const works = async (ctx: { state: string }) => void (ctx.state = 'running');

function setup(resume = works, create?: () => AudioContext) {
  const events = new EventTarget();
  const page = Object.assign(new EventTarget(), { hidden: false });
  const { ctx, gains } = fakeContext(resume);
  const createContext = vi.fn(create ?? (() => ctx as unknown as AudioContext));
  const vibrate = vi.fn();
  const sound = createSound({ createContext, events, page: page as unknown as Document, vibrate });
  const gesture = (type = 'pointerdown') => events.dispatchEvent(new Event(type));
  const hide = (hidden: boolean) => {
    page.hidden = hidden;
    page.dispatchEvent(new Event('visibilitychange'));
  };
  /** The loudness of hiss, rub, scratch and swish as last set (gains 1 to 4; 0 is the master). */
  const levels = () => gains.slice(1, 5).map((g) => g.target);
  return { sound, ctx, gains, createContext, vibrate, gesture, hide, levels };
}

const state = (action: ToolState['action'], over: Partial<ToolState> = {}): ToolState => ({
  action,
  aim: null,
  direction: { x: 1, y: 0 },
  speed: 0,
  dryness: 0,
  wetness: 0,
  grime: 0,
  ...over,
});
const spray = state('spray');
const idle = state(null);

describe('unlocking', () => {
  it('makes no context before a gesture', () => {
    const s = setup();
    s.sound.update(1 / 60, spray);
    expect(s.createContext).not.toHaveBeenCalled();
  });

  it.each(['pointerdown', 'touchend', 'keydown'])('makes and resumes it inside %s, once', async (type) => {
    const s = setup();
    s.gesture(type);
    expect(s.ctx.resume).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    s.gesture(type);
    expect([s.createContext.mock.calls.length, s.ctx.resume.mock.calls.length]).toEqual([1, 1]);
  });

  it('resumes again after an interruption', () => {
    const s = setup();
    s.gesture();
    s.ctx.state = 'interrupted';
    s.gesture('touchend');
    expect(s.ctx.resume).toHaveBeenCalledTimes(2);
  });
});

describe('playing and stopping', () => {
  it('follows the tool and stops with it', () => {
    const s = setup();
    s.gesture();
    s.sound.update(1 / 60, spray);
    expect(s.levels()[0]).toBeGreaterThan(0);
    s.sound.update(1 / 60, idle);
    expect(s.levels()).toEqual([0, 0, 0, 0]);
  });

  it('lets a squirt sound even when a slow frame runs all its steps at once', () => {
    const s = setup();
    s.gesture();
    // The context's clock stands still between the two.
    s.sound.update(1 / 60, spray);
    s.sound.update(1 / 60, idle);
    expect(s.gains[1]!.from).toBeGreaterThanOrEqual(0.1);
  });

  it('writes nothing while nothing changes', () => {
    const s = setup();
    s.gesture();
    s.sound.update(1 / 60, spray);
    const writes = () => s.gains.reduce((n, g) => n + g.writes, 0);
    const before = writes();
    for (let i = 0; i < 100; i++) s.sound.update(1 / 60, spray);
    expect(writes()).toBe(before);
  });

  it('has a master volume, also set before the first gesture', () => {
    const s = setup();
    s.sound.volume = 0;
    s.gesture();
    expect(s.gains[0]!.value).toBe(0);
    s.sound.volume = 2;
    expect([s.sound.volume, s.gains[0]!.target]).toEqual([1, 1]);
  });
});

/** A browser that hands out a new fake context each time, with a clock set by the test. */
function phone(resume: (ctx: { state: string }) => Promise<void> = works) {
  const events = new EventTarget();
  const page = Object.assign(new EventTarget(), { hidden: false });
  const made: (ReturnType<typeof fakeContext> & { buffers: unknown[] })[] = [];
  /** How the next contexts answer `resume`. */
  const next = { resume };
  const claim = vi.fn();
  let time = 1000;
  const createContext = vi.fn(() => {
    const context = fakeContext(next.resume);
    // What the pit needs besides.
    const part = () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, gain: param(1), pan: param(), delayTime: param(), curve: null });
    Object.assign(context.ctx, { createWaveShaper: part, createDelay: part, createStereoPanner: part });
    const buffers: unknown[] = [];
    const create = context.ctx.createBuffer;
    context.ctx.createBuffer = (channels: number, length: number) => {
      const b = create(channels, length);
      buffers.push(b);
      return b;
    };
    made.push({ ...context, buffers });
    return context.ctx as unknown as AudioContext;
  });
  const sound = createSound({ createContext, events, page: page as unknown as Document, claimPlayback: claim, now: () => time });
  const gesture = (type: string) => events.dispatchEvent(new Event(type));
  /** A finger's tap, as the browser reports it. */
  const tap = () => ['pointerdown', 'pointerup', 'touchend', 'click'].forEach(gesture);
  const hide = (hidden: boolean) => {
    page.hidden = hidden;
    page.dispatchEvent(new Event('visibilitychange'));
  };
  /** Time passes; running clocks of `alive` contexts move on unless stalled. */
  const wait = (ms: number, clocks = true) => {
    time += ms;
    if (clocks) for (const m of made) if (m.ctx.state === 'running') m.ctx.currentTime += ms / 1000;
  };
  const alive = () => made.filter((m) => m.ctx.state !== 'closed').length;
  const last = () => made.at(-1)!;
  return { sound, events, page, made, next, claim, createContext, gesture, tap, hide, wait, alive, last };
}

const never = () => new Promise<void>(() => {});

describe('leaving the page and coming back', () => {
  it('closes the context on leaving and makes the next one only inside a gesture', () => {
    const s = phone();
    s.tap();
    s.sound.update(1 / 60, spray);
    s.hide(true);
    expect(s.last().ctx.state).toBe('closed');
    s.gesture('keydown');
    s.hide(false);
    s.wait(10_000);
    expect(s.made).toHaveLength(1);
    expect(s.sound.state).toBe('off');
    s.tap();
    expect([s.made.length, s.last().ctx.state]).toEqual([2, 'running']);
    expect(s.claim).toHaveBeenCalledTimes(2);
    s.sound.update(1 / 60, spray);
    expect(s.last().gains[1]!.target).toBeGreaterThan(0);
  });

  it('takes pagehide as leaving, and hidden twice as once', () => {
    const s = phone();
    s.tap();
    s.events.dispatchEvent(new Event('pagehide'));
    s.hide(true);
    s.hide(true);
    expect(s.made[0]!.ctx.close).toHaveBeenCalledTimes(1);
    s.hide(false);
    s.events.dispatchEvent(new Event('pageshow'));
    expect(s.made).toHaveLength(1);
    s.tap();
    expect(s.alive()).toBe(1);
  });

  it('uses the finished buffers again', () => {
    const s = phone();
    s.tap();
    expect(s.made[0]!.buffers.length).toBeGreaterThan(5);
    s.hide(true);
    s.hide(false);
    s.tap();
    expect(s.last().buffers).toHaveLength(0);
  });

  it('works with the pause screen up: unlocked by its first tap, heard only after it', () => {
    const s = phone();
    s.tap();
    s.hide(true);
    s.sound.paused = true;
    s.hide(false);
    // The browser lets only the end of a touch start sound: the start of it changes nothing there.
    s.next.resume = never;
    s.gesture('pointerdown');
    const made = s.last();
    expect(s.made).toHaveLength(2);
    made.ctx.resume.mockImplementation(() => works(made.ctx));
    s.gesture('pointerup');
    s.gesture('touchend');
    expect(made.ctx.state).toBe('running');
    expect(made.gains[0]!.value).toBe(0);
    s.sound.update(1 / 60, spray);
    expect(made.gains[1]!.target).toBe(0);
    // "Go on".
    s.sound.paused = false;
    s.gesture('click');
    expect(made.gains[0]!.target).toBe(1);
    s.sound.update(1 / 60, spray);
    expect(made.gains[1]!.target).toBeGreaterThan(0);
    expect(s.made).toHaveLength(2);
  });

  it.each([
    ['never settles its resume', 'suspended', never],
    ['stays interrupted', 'interrupted', async () => {}],
  ])('replaces a context that %s, at the next tap, once', (_, state, resume) => {
    const s = phone();
    s.next.resume = (ctx) => {
      ctx.state = state;
      return resume();
    };
    s.tap();
    s.next.resume = works;
    s.wait(STUCK - 1);
    s.tap();
    expect(s.made).toHaveLength(1);
    s.wait(1);
    s.tap();
    expect([s.made.length, s.alive(), s.last().ctx.state]).toEqual([2, 1, 'running']);
  });

  it('replaces a context that says it runs while its clock stands still', () => {
    const s = phone();
    s.tap();
    s.wait(5000);
    s.tap();
    s.wait(5000);
    s.tap();
    expect(s.made).toHaveLength(1);
    s.wait(STUCK, false);
    s.tap();
    expect([s.made.length, s.alive()]).toEqual([2, 1]);
  });

  it('keeps a context that the pause has put to sleep', () => {
    const s = phone();
    s.tap();
    s.sound.paused = true;
    s.wait(5000);
    s.tap();
    expect(s.last().ctx.state).toBe('suspended');
    s.sound.paused = false;
    s.wait(5000);
    s.tap();
    expect(s.made).toHaveLength(1);
  });

  it('goes on when closing is refused, one way or the other', () => {
    for (const close of [() => Promise.reject(new Error('no')), () => { throw new Error('no'); }]) {
      const s = phone();
      s.tap();
      s.made[0]!.ctx.close.mockImplementation(close);
      expect(() => s.hide(true)).not.toThrow();
      s.hide(false);
      s.tap();
      expect([s.made.length, s.last().ctx.state]).toEqual([2, 'running']);
    }
  });

  it('tries again at a later tap when no new context can be had', () => {
    const s = phone();
    s.tap();
    s.hide(true);
    s.hide(false);
    s.createContext.mockImplementationOnce(() => {
      throw new Error('too many');
    });
    s.gesture('touchend');
    expect(s.sound.state).toBe('off');
    s.tap();
    expect(s.last().ctx.state).toBe('running');
  });

  it('makes none while the sound is switched off meanwhile, and one with the switch', () => {
    const s = phone();
    s.tap();
    s.hide(true);
    s.sound.paused = true;
    s.sound.on = false;
    s.hide(false);
    s.tap();
    expect([s.made.length, s.alive()]).toEqual([1, 0]);
    s.sound.on = true;
    s.tap();
    s.sound.paused = false;
    expect([s.made.length, s.last().ctx.state, s.last().gains[0]!.target]).toEqual([2, 'running', 1]);
  });

  it('never holds more than one, however often the page is left', () => {
    const s = phone();
    for (let i = 0; i < 50; i++) {
      s.tap();
      s.wait(1000);
      s.tap();
      expect(s.alive()).toBe(1);
      s.hide(true);
      s.sound.paused = true;
      s.hide(false);
      s.tap();
      s.sound.paused = false;
      s.tap();
      expect(s.alive()).toBe(1);
    }
    expect(s.made.length).toBeLessThanOrEqual(101);
  });

  it('makes no context when the page comes back before any gesture', () => {
    const s = phone();
    s.hide(true);
    s.hide(false);
    expect(s.createContext).not.toHaveBeenCalled();
  });
});

describe('silent mode', () => {
  const host = (claimPlayback: () => void) => {
    const { ctx } = fakeContext(works);
    const events = new EventTarget();
    const createContext = vi.fn(() => ctx as unknown as AudioContext);
    const page = Object.assign(new EventTarget(), { hidden: false }) as unknown as Document;
    const sound = createSound({ createContext, events, page, claimPlayback });
    return { sound, createContext, gesture: () => events.dispatchEvent(new Event('touchend')) };
  };

  it('asks once to be heard like media, before the context is made', () => {
    const order: string[] = [];
    const h = host(() => order.push('claim'));
    h.createContext.mockImplementationOnce(() => {
      order.push('context');
      return fakeContext(works).ctx as unknown as AudioContext;
    });
    expect(h.sound.state).toBe('off');
    h.gesture();
    h.gesture();
    expect(order).toEqual(['claim', 'context']);
  });

  it('goes on when the browser refuses', () => {
    const h = host(() => {
      throw new Error('no');
    });
    h.gesture();
    expect(h.createContext).toHaveBeenCalledTimes(1);
    expect(h.sound.state).not.toBe('failed');
  });
});

describe('without support', () => {
  it('stays silent when there is no audio, trying only once', () => {
    const s = setup(works, () => {
      throw new TypeError('not a constructor');
    });
    expect(() => {
      s.gesture();
      s.gesture();
      s.sound.update(1 / 60, spray);
      s.hide(true);
      s.sound.volume = 0.5;
      s.sound.dispose();
    }).not.toThrow();
    expect(s.createContext).toHaveBeenCalledTimes(1);
  });

  it('swallows a rejected resume', async () => {
    const s = setup(() => Promise.reject(new Error('NotAllowedError')));
    s.gesture();
    s.sound.update(1 / 60, spray);
    await new Promise((r) => setTimeout(r, 0));
    // Vitest fails the run on an unhandled rejection.
    expect(s.levels().slice(0, 1)).toEqual([0]);
  });

  it('works without vibration', () => {
    const events = new EventTarget();
    const page = Object.assign(new EventTarget(), { hidden: false }) as unknown as Document;
    const sound = createSound({ createContext: () => fakeContext(works).ctx as unknown as AudioContext, events, page });
    expect(() => sound.update(1 / 60, spray)).not.toThrow();
  });
});

describe('vibration', () => {
  it('pulses for each squirt, and when the cloth starts but not for each dab of a quick series', () => {
    const s = setup();
    const run = (t: ToolState, seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) s.sound.update(1 / 60, t);
    };
    run(spray, 1);
    expect(s.vibrate).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i++) {
      run(idle, 0.2);
      run(state('wipe'), 0.05);
    }
    expect(s.vibrate).toHaveBeenCalledTimes(1);
    run(idle, 0.6);
    run(state('wipe'), 0.1);
    expect(s.vibrate).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 3; i++) {
      run(idle, 0.05);
      run(spray, 0.15);
    }
    expect(s.vibrate).toHaveBeenCalledTimes(5);
  });

  it('ignores a vibration that throws', () => {
    const s = setup();
    s.vibrate.mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => s.sound.update(1 / 60, spray)).not.toThrow();
  });
});

describe('noise', () => {
  it('is the same every time, within -1 and 1, and without offset', () => {
    const a = noise(40_000);
    expect(a).toEqual(noise(40_000));
    let sum = 0;
    for (const v of a) {
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
      sum += v;
    }
    expect(Math.abs(sum / a.length)).toBeLessThan(0.02);
  });
});

describe('the sound switch and the pause', () => {
  it('makes no sound at all while off, and comes on with the switch', () => {
    const s = setup();
    s.sound.on = false;
    s.gesture();
    expect(s.createContext).not.toHaveBeenCalled();
    s.sound.on = true;
    expect(s.ctx.state).toBe('running');
    s.sound.on = false;
    expect(s.ctx.state).toBe('suspended');
    s.gesture();
    expect(s.ctx.state).toBe('suspended');
  });

  it('sleeps through a pause, whatever is touched or seen', () => {
    const s = setup();
    s.gesture();
    s.sound.update(1 / 60, state('spray'));
    s.sound.paused = true;
    expect(s.ctx.state).toBe('suspended');
    expect(s.levels()).toEqual([0, 0, 0, 0]);
    s.gesture('click');
    expect(s.ctx.state).toBe('suspended');
    s.sound.paused = false;
    expect(s.ctx.state).toBe('running');
  });
});

describe('a replay', () => {
  const ear = { x: 2, z: -3 };

  it('is as loud as asked against the master volume, does not vibrate, and stays so in a new context', () => {
    const s = setup();
    s.gesture();
    s.sound.update(1 / 60, state('spray'), undefined, 0, ear, 0.33);
    expect(s.gains[0]!.target).toBeCloseTo(0.33);
    expect(s.vibrate).not.toHaveBeenCalled();
    s.sound.update(1 / 60, state(null));
    expect(s.gains[0]!.target).toBe(1);
  });

  it('is as quiet in the context made after leaving the page', () => {
    const s = phone();
    s.tap();
    s.sound.update(1 / 60, spray, undefined, 0, ear, 0.33);
    s.hide(true);
    s.hide(false);
    s.tap();
    expect(s.last().gains[0]!.value).toBeCloseTo(0.33);
  });
});
