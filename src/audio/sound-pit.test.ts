import { describe, expect, it, vi } from 'vitest';
import type { ToolState } from '../tools/tools.ts';
import { createSound } from './sound.ts';

const pit = vi.hoisted(() => ({ made: vi.fn(), update: vi.fn(), hush: vi.fn(), cheer: vi.fn() }));
vi.mock('./pit.ts', () => ({
  PitSounds: class {
    constructor() {
      pit.made();
    }
    update = pit.update;
    hush = pit.hush;
    cheer = pit.cheer;
  },
}));
vi.mock('./engine.ts', () => ({
  SoundEngine: class {
    apply() {}
    silence() {}
    setVolume() {}
  },
}));

describe('the pit around the tools', () => {
  it('is made with the first gesture, follows each step and is hushed with the page', () => {
    const events = new EventTarget();
    const page = Object.assign(new EventTarget(), { hidden: false });
    const ctx = { state: 'running', currentTime: 0, suspend: async () => {}, resume: async () => {}, close: vi.fn(async () => {}) };
    const sound = createSound({ createContext: () => ctx as unknown as AudioContext, events, page: page as unknown as Document });
    events.dispatchEvent(new Event('pointerdown'));
    expect(pit.made).toHaveBeenCalledTimes(1);
    const tools: ToolState = { action: 'wipe', aim: null, direction: { x: 1, y: 0 }, speed: 0, dryness: 0, wetness: 0, grime: 0 };
    const moment = { phase: 'stopped', t: 2, stop: 30 } as const;
    sound.update(1 / 60, tools, moment, 0.5);
    expect(pit.update).toHaveBeenLastCalledWith(true, moment, 0.5, undefined);
    sound.cheer();
    expect(pit.cheer).toHaveBeenCalledTimes(1);
    // Not with the sound off, nor asleep.
    sound.on = false;
    sound.cheer();
    sound.on = true;
    pit.hush.mockClear();
    sound.paused = true;
    sound.cheer();
    expect(pit.cheer).toHaveBeenCalledTimes(1);
    expect(pit.hush).toHaveBeenCalledTimes(1);
    sound.paused = false;
    // Leaving the page gives all up; the next gesture makes it anew.
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.close).toHaveBeenCalledTimes(1);
    page.hidden = false;
    events.dispatchEvent(new Event('touchend'));
    expect(pit.made).toHaveBeenCalledTimes(2);
  });
});
