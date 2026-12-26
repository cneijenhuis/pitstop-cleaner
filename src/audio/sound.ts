/*
 * Sound and vibration for the tools. The audio context is made, and woken, only inside a user gesture, as
 * iOS demands; it sleeps while the game is paused or the sound off. Once the page has been left, iOS may
 * leave a context that never resumes, or says it runs and stays silent: so it is closed then, and the first
 * gesture after coming back makes a new one. Whatever the browser lacks or refuses is left out without a word.
 */
import type { Action, ToolState } from '../tools/tools.ts';
import { SoundEngine } from './engine.ts';
import { SoundState } from './levels.ts';
import type { Kept } from './nodes.ts';
import { PitSounds } from './pit.ts';
import type { RoundMoment } from '../round/phase.ts';

/** Browsers differ in which of these they count as a gesture, so each one tries. */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

/** Vibration (ms) for each squirt, and when the cloth starts after a rest of at least this long (s). */
const PULSE = 15;
const QUIET = 0.5;
/** A context still not running, or with a clock that has not moved, this long after a gesture is replaced (ms). */
export const STUCK = 500;

export interface SoundHost {
  createContext: () => AudioContext;
  /** Hears the gestures. */
  events: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  page: Pick<Document, 'addEventListener' | 'removeEventListener' | 'hidden'>;
  vibrate?: (ms: number) => unknown;
  /** Asks to be heard like a video: iOS mutes other web audio in silent mode. */
  claimPlayback?: () => void;
  /** Milliseconds, as `performance.now`. */
  now?: () => number;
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
  /** How loud against the master volume: less for what goes on behind a screen. */
  let level = 1;
  let failed = false;
  let on = true;
  let paused = false;
  let mirrored = false;
  const kept: Kept = new Map();
  const now = host.now ?? (() => performance.now());
  /** When the context was last expected to run, and what its clock said. */
  let asked: { at: number; time: number } | null = null;
  /** There has been a context: a later failure is not for good. */
  let made = false;
  let action: Action | null = null;
  /** Seconds since a tool was last in use. */
  let rested = QUIET;

  const ignore = () => {};
  const make = () => {
    try {
      host.claimPlayback?.();
    } catch {
      // Then silent mode mutes the game.
    }
    const fresh = host.createContext();
    ctx = fresh;
    made = true;
    // Made while paused, it is unlocked but not heard.
    engine = new SoundEngine(fresh, paused ? 0 : volume * level, kept);
    if (mirrored) engine.mirrored = true;
    try {
      pit = new PitSounds(fresh, engine.master, Math.floor(Math.random() * 2 ** 32), kept, engine.out);
    } catch {
      // Then the tools alone are heard.
    }
  };
  /** Gives the context up, whether it closes or not. */
  const drop = () => {
    const old = ctx;
    ctx = null;
    engine = null;
    pit = null;
    asked = null;
    try {
      if (old && old.state !== 'closed') void old.close()?.catch(ignore);
    } catch {
      // Left behind.
    }
  };
  const wake = () => {
    if (failed || host.page.hidden || !on) return;
    // A pause leaves the context asleep. Without one, this gesture may be the only one to make it in: the
    // pause screen's buttons are the first things touched after coming back.
    if (paused && ctx && !asked) return;
    try {
      const at = now();
      if (ctx && asked && at - asked.at >= STUCK) {
        if (ctx.state !== 'running' || ctx.currentTime <= asked.time) drop();
        else asked = null;
      }
      if (!ctx) make();
      const current = ctx!;
      asked ??= { at, time: current.currentTime };
      // 'suspended', or 'interrupted' on iOS after a call or another app.
      if (current.state !== 'running' && current.state !== 'closed') void current.resume()?.catch(ignore);
    } catch {
      drop();
      failed = !made;
    }
  };
  /** Cut at once and put to sleep: the game is paused or the sound off. */
  const sleep = () => {
    asked = null;
    if (!ctx) return;
    try {
      engine?.silence(ctx.currentTime);
      pit?.hush();
      if (ctx.state !== 'closed') void ctx.suspend()?.catch(ignore);
    } catch {
      // Silence either way.
    }
  };
  // Never made anew from here: only a gesture may.
  const visibility = () => {
    if (host.page.hidden) drop();
  };
  for (const type of GESTURES) host.events.addEventListener(type, wake, true);
  host.events.addEventListener('pagehide', drop);
  host.page.addEventListener('visibilitychange', visibility);

  return {
    /**
     * Call after each game step with what the tools are doing, the round's moment and where the player looks. `ear`:
     * heard from there instead of where the player is (a replay, which does not vibrate); `against`: how loud.
     */
    update(dt: number, tools: Readonly<ToolState>, moment?: RoundMoment, yaw = 0, ear?: Readonly<{ x: number; z: number }>, against = 1): void {
      if (against !== level) {
        level = against;
        if (ctx && !paused) engine?.setVolume(volume * level, ctx.currentTime);
      }
      if (!ear && tools.action && tools.action !== action && (tools.action === 'spray' || rested >= QUIET)) {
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
        pit?.update(tools.action !== null, moment, yaw, ear);
      } catch {
        pit = null;
      }
    },
    /** A cheer may be wanted soon. */
    prepareCheer(): void {
      try {
        if (on) pit?.prepareCheer();
      } catch {
        // Then it takes its moment later.
      }
    },
    /** The crew cheers. Call it from the tap that leads there: that wakes the sound first, if it slept. */
    cheer(): void {
      if (!on || paused) return;
      try {
        pit?.cheer();
      } catch {
        // Without it, then.
      }
    },
    /** For the debug readout: 'off' before the first gesture, 'failed' without support, else the context's state. */
    get state(): string {
      return failed ? 'failed' : (ctx?.state ?? 'off');
    },
    /** Master volume, 0 (mute) to 1. */
    set volume(value: number) {
      volume = Math.min(1, Math.max(0, value));
      if (ctx) engine?.setVolume(volume * level, ctx.currentTime);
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
    /** The box is on the left of the car: every sound changes ears. */
    set mirrored(value: boolean) {
      if (value === mirrored) return;
      mirrored = value;
      if (engine) engine.mirrored = value;
    },
    /** The pause. Ending it, too, has to come from a gesture. */
    set paused(value: boolean) {
      if (value === paused) return;
      paused = value;
      if (paused) {
        sleep();
        return;
      }
      // One made during the pause is still mute.
      if (ctx) engine?.setVolume(volume * level, ctx.currentTime);
      wake();
    },
    dispose(): void {
      for (const type of GESTURES) host.events.removeEventListener(type, wake, true);
      host.events.removeEventListener('pagehide', drop);
      host.page.removeEventListener('visibilitychange', visibility);
      drop();
    },
  };
}
