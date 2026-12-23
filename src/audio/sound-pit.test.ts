import { describe, expect, it, vi } from 'vitest';
import type { ToolState } from '../tools/tools.ts';
import { createSound } from './sound.ts';

const pit = vi.hoisted(() => ({ made: vi.fn(), update: vi.fn(), hush: vi.fn() }));
vi.mock('./pit.ts', () => ({
  PitSounds: class {
    constructor() {
      pit.made();
    }
    update = pit.update;
    hush = pit.hush;
  },
}));
vi.mock('./engine.ts', () => ({
  SoundEngine: class {
    apply() {}
    silence() {}
  },
}));

describe('the pit around the tools', () => {
  it('is made with the first gesture, follows each step and is hushed with the page', () => {
    const events = new EventTarget();
    const page = Object.assign(new EventTarget(), { hidden: false });
    const ctx = { state: 'running', currentTime: 0, suspend: async () => {}, resume: async () => {} };
    const sound = createSound({ createContext: () => ctx as unknown as AudioContext, events, page: page as unknown as Document });
    events.dispatchEvent(new Event('pointerdown'));
    expect(pit.made).toHaveBeenCalledTimes(1);
    const tools: ToolState = { action: 'wipe', aim: null, direction: { x: 1, y: 0 }, speed: 0, dryness: 0, wetness: 0, grime: 0 };
    const moment = { phase: 'stopped', t: 2, stop: 30 } as const;
    sound.update(1 / 60, tools, moment, 0.5);
    expect(pit.update).toHaveBeenLastCalledWith(true, moment, 0.5);
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(pit.hush).toHaveBeenCalledTimes(1);
  });
});
