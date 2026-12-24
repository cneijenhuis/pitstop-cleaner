import { describe, expect, it, vi } from 'vitest';
import type { ToolState } from '../tools/tools.ts';
import { noise } from './engine.ts';
import { createSound } from './sound.ts';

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
    createGain: () => {
      // Gains start at 0 here, so that an untouched sound reads as silent.
      const n = { ...node(), gain: param() };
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

describe('page hidden', () => {
  it('cuts the sound and suspends, and comes back with the page or else the next gesture', () => {
    const s = setup();
    s.gesture();
    s.sound.update(1 / 60, spray);
    s.hide(true);
    expect(s.levels()).toEqual([0, 0, 0, 0]);
    expect(s.ctx.suspend).toHaveBeenCalledTimes(1);
    const before = s.ctx.resume.mock.calls.length;
    s.gesture('keydown');
    expect(s.ctx.resume).toHaveBeenCalledTimes(before);
    s.hide(false);
    expect(s.ctx.resume).toHaveBeenCalledTimes(before + 1);
  });

  it('makes no context when the page comes back before any gesture', () => {
    const s = setup();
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
    s.hide(true);
    s.hide(false);
    expect(s.ctx.state).toBe('suspended');
    s.sound.paused = false;
    expect(s.ctx.state).toBe('running');
  });
});
