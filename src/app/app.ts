/*
 * The screens around the round: menu, instructions, pause and the way to and from the results. It tells the
 * scene and the sound what to do; which screen follows which is in flow.ts.
 */
import type { Level } from '../dirt/levels.ts';
import { registerServiceWorker } from '../pwa/register.ts';
import { createStorage, improve } from '../storage.ts';
import type { Saved } from '../storage.ts';
import { createHowto } from '../ui/howto.ts';
import type { Input } from '../ui/howto.ts';
import { createMenu } from '../ui/menu.ts';
import { createPause } from '../ui/pause.ts';
import type { Grade } from '../score/score.ts';
import { advance, frozen, startFlow } from './flow.ts';
import type { FlowEvent } from './flow.ts';

interface Game {
  begin(seed: number, level: Level): void;
  idle(): void;
  readonly seed: number;
  paused: boolean;
  readonly round: { phase: string };
}

export interface AppOptions {
  overlay: HTMLElement;
  sound: { on: boolean; paused: boolean };
  /** The windscreen of a new round. */
  seed: () => number;
  /** False where the address changes the rounds: they set no best. */
  counts: boolean;
  input: Input;
}

/** The parameters that make a round another one than everybody else's. */
export const CHANGING = ['seed', 'dirt', 'stop', 'debug'];

export function createApp(options: AppOptions) {
  const { overlay, sound } = options;
  const storage = createStorage();
  const saved: Saved = storage.load();
  // Before the first gesture, so that a silent game makes no sound at all.
  sound.on = saved.sound;
  let flow = startFlow(saved.seen);
  let game: Game;
  let load: (() => void) | null = null;

  const toggle = () => {
    saved.sound = !saved.sound;
    sound.on = saved.sound;
    storage.save(saved);
    show();
  };
  const help = () => send('help');
  const menu = createMenu(overlay, {
    play: () => send('play'),
    level: (level) => {
      saved.level = level;
      storage.save(saved);
      show();
    },
    sound: toggle,
    help,
    update: () => load?.(),
  });
  const pause = createPause(overlay, {
    pause: () => send('pause'),
    resume: () => send('resume'),
    restart: () => send('restart'),
    menu: () => send('menu'),
    sound: toggle,
    help,
  });
  const howto = createHowto(overlay, options.input, () => send('close'));
  const worker = registerServiceWorker((apply) => {
    load = apply;
    menu.offerUpdate();
  });

  /** The corner button is only there while there is a round to pause. */
  let able = false;
  function show(): void {
    if (flow.screen === 'menu') menu.show(saved);
    else menu.hide();
    able = flow.screen === 'playing' && game.round.phase !== 'over';
    pause.show(flow.screen === 'paused', able, saved.sound);
    howto.show(flow.screen === 'howto');
  }

  function send(event: FlowEvent): void {
    const next = advance(flow, event);
    if (next.flow === flow) return;
    flow = next.flow;
    if (flow.seen !== saved.seen) {
      saved.seen = flow.seen;
      storage.save(saved);
    }
    game.paused = frozen(flow);
    sound.paused = frozen(flow);
    if (next.effect === 'begin') game.begin(options.seed(), saved.level);
    else if (next.effect === 'same') game.begin(game.seed, saved.level);
    else if (next.effect === 'idle') {
      game.idle();
      worker.check();
    }
    // A focused button of the screen that goes would take the next Space or Enter.
    (document.activeElement as HTMLElement | null)?.blur?.();
    show();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.round.phase !== 'over') send('hidden');
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
    if (game.round.phase !== 'over' || flow.screen === 'howto') send('back');
  });

  return {
    /** For the results: keeps a new best, and says so. */
    best(points: number, grade: Grade): boolean {
      if (!options.counts || !improve(saved, saved.level, points, grade)) return false;
      storage.save(saved);
      return true;
    },
    menu: () => send('menu'),
    attach(scene: Game): void {
      game = scene;
      show();
    },
    /** Whether the game's time runs. */
    get frozen(): boolean {
      return frozen(flow);
    },
    /** Call after each step: follows the round to its results and on from them. */
    follow(): void {
      const over = game.round.phase === 'over';
      if (over && flow.screen === 'playing') send('over');
      else if (!over && flow.screen === 'results') send('again');
    },
  };
}
