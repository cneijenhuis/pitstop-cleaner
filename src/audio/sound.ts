/*
 * Sound and vibration for the tools. The audio context is made, and woken, only inside a user gesture, as
 * iOS demands; it sleeps while the page is hidden. Whatever the browser lacks or refuses is left out
 * without a word.
 */
import type { Action, ToolState } from '../tools/tools.ts';
import { SoundEngine } from './engine.ts';
import { SoundState } from './levels.ts';
import { PitSounds } from './pit.ts';
import type { RoundMoment } from '../round/phase.ts';

/** Browsers differ in which of these they count as a gesture, so each one tries. */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

/** Vibration (ms) for each squirt, and when the cloth starts after a rest of at least this long (s). */
const PULSE = 15;
const QUIET = 0.5;

export interface SoundHost {
  createContext: () => AudioContext;
  /** Hears the gestures. */
  events: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  page: Pick<Document, 'addEventListener' | 'removeEventListener' | 'hidden'>;
  vibrate?: (ms: number) => unknown;
  /** Asks to be heard like a video: iOS mutes other web audio in silent mode. */
  claimPlayback?: () => void;
}

function browser(): SoundHost {
  // Older iOS knows the prefixed name only.
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return {
    createContext: () => new (w.AudioContext ?? w.webkitAudioContext!)(),
    events: window,
    page: document,
    claimPlayback: () => {
      const { audioSession } = navigator as unknown as { audioSession?: { type: string } };
      if (audioSession) audioSession.type = 'playback';
    },
    vibrate: typeof navigator.vibrate === 'function' ? (ms) => navigator.vibrate(ms) : undefined,
  };
}

export function createSound(host: SoundHost = browser()) {
  const state = new SoundState();
  let ctx: AudioContext | null = null;
  let engine: SoundEngine | null = null;
  let pit: PitSounds | null = null;
  let volume = 1;
  let failed = false;
  let on = true;
  let paused = false;
  let action: Action | null = null;
  /** Seconds since a tool was last in use. */
  let rested = QUIET;

  const ignore = () => {};
  const wake = () => {
    if (failed || host.page.hidden || paused || !on) return;
    try {
      if (!ctx) {
        try {
          host.claimPlayback?.();
        } catch {
          // Then silent mode mutes the game.
        }
        ctx = host.createContext();
        engine = new SoundEngine(ctx, volume);
        try {
          pit = new PitSounds(ctx, engine.master, Math.floor(Math.random() * 2 ** 32));
        } catch {
          // Then the tools alone are heard.
        }
      }
      // 'suspended', or 'interrupted' on iOS after a call or another app.
      if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume()?.catch(ignore);
    } catch {
      failed = true;
      engine = null;
    }
  };
  /** Cut at once and put to sleep: the page is away, the game paused or the sound off. */
  const sleep = () => {
    if (!ctx) return;
    try {
      engine?.silence(ctx.currentTime);
      pit?.hush();
      if (ctx.state !== 'closed') void ctx.suspend()?.catch(ignore);
    } catch {
      // Silence either way.
    }
  };
  // Back again: works without a gesture in some browsers; if not, the next one wakes it.
  const visibility = () => {
    if (!ctx) return;
    if (host.page.hidden) sleep();
    else wake();
  };
  for (const type of GESTURES) host.events.addEventListener(type, wake, true);
  host.page.addEventListener('visibilitychange', visibility);

  return {
    /** Call after each game step with what the tools are doing, the round's moment and where the player looks. */
    update(dt: number, tools: Readonly<ToolState>, moment?: RoundMoment, yaw = 0): void {
      if (tools.action && tools.action !== action && (tools.action === 'spray' || rested >= QUIET)) {
        try {
          host.vibrate?.(PULSE);
        } catch {
          // No pulse.
        }
      }
      action = tools.action;
      rested = action ? 0 : rested + dt;
      const levels = state.step(dt, tools);
      if (!engine || ctx?.state !== 'running' || paused || !on) return;
      engine.apply(levels, ctx.currentTime);
      try {
        pit?.update(tools.action !== null, moment, yaw);
      } catch {
        pit = null;
      }
    },
    /** For the debug readout: 'off' before the first gesture, 'failed' without support, else the context's state. */
    get state(): string {
      return failed ? 'failed' : (ctx?.state ?? 'off');
    },
    /** Master volume, 0 (mute) to 1. */
    set volume(value: number) {
      volume = Math.min(1, Math.max(0, value));
      if (ctx) engine?.setVolume(volume, ctx.currentTime);
    },
    get volume() {
      return volume;
    },
    /** The sound switch. Set it from a gesture: iOS wakes sound only then. */
    set on(value: boolean) {
      if (value === on) return;
      on = value;
      if (on) wake();
      else sleep();
    },
    /** The pause. Ending it, too, has to come from a gesture. */
    set paused(value: boolean) {
      if (value === paused) return;
      paused = value;
      if (paused) sleep();
      else wake();
    },
    dispose(): void {
      for (const type of GESTURES) host.events.removeEventListener(type, wake, true);
      host.page.removeEventListener('visibilitychange', visibility);
      if (ctx && ctx.state !== 'closed') void ctx.close()?.catch(ignore);
    },
  };
}
