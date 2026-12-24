/*
 * The screens around the round: menu, instructions, pause and the way to and from the results. It tells the
 * scene and the sound what to do; which screen follows which is in flow.ts.
 */
import type { Level } from '../dirt/levels.ts';
import { clockText, dueStop, finished, raceResult, recordStop, startRace, stopName, STOPS, windscreen } from '../race/course.ts';
import { registerServiceWorker } from '../pwa/register.ts';
import type { RoundRecord } from '../round/round.ts';
import { CARD_GUARD } from '../round/round.ts';
import { score } from '../score/score.ts';
import { DUSK } from '../scene/time-of-day.ts';
import { createStorage, improve } from '../storage.ts';
import type { Saved } from '../storage.ts';
import { createHowto } from '../ui/howto.ts';
import type { Input } from '../ui/howto.ts';
import { createMenu } from '../ui/menu.ts';
import { createPause } from '../ui/pause.ts';
import { createRaceCard } from '../ui/race-card.ts';
import { createRaceResult } from '../ui/race-result.ts';
import { advance, frozen, startFlow } from './flow.ts';
import type { FlowEvent } from './flow.ts';

interface Game {
  begin(seed: number, level: Level): void;
  idle(): void;
  setTime(hours: number): void;
  /** What the finished stop came to, and null before that. */
  readonly record: Readonly<RoundRecord> | null;
  readonly seed: number;
  paused: boolean;
  readonly round: { phase: string };
}

export interface AppOptions {
  overlay: HTMLElement;
  sound: { on: boolean; paused: boolean };
  /** The windscreen of a new round. */
  seed: () => number;
  /** The address's parameters. */
  search: string;
  input: Input;
  /** Replaced in tests. */
  register?: typeof registerServiceWorker;
  /** Runs something once the screen as it is now has been painted; replaced in tests. */
  afterPaint?: (run: () => void) => void;
}

/** The parameters that make a round another one than everybody else's. `hard` is for tests only. */
const CHANGING = ['seed', 'dirt', 'stop', 'debug', 'hard'];
/** How long the card before a race's stop shows (s); a tap goes on sooner. */
export const CARD_TIME = 1.8;

export function createApp(options: AppOptions) {
  const { overlay, sound } = options;
  const query = new URLSearchParams(options.search);
  // A round the address has changed sets no best.
  const counts = !CHANGING.some((name) => query.has(name));
  const level: Level = query.has('hard') ? 'hard' : 'normal';
  const storage = createStorage();
  const saved: Saved = storage.load();
  // Before the first gesture, so that a silent game makes no sound at all.
  sound.on = saved.sound;
  let flow = startFlow(saved.seen);
  let game: Game;
  let load: (() => void) | null = null;
  /** The stop of the race that is on the way or was just done. */
  let stop = 0;
  /** Its points are still to be taken. */
  let due = false;
  /** How long the card has been up. */
  let card = 0;
  /** The race just finished, for its result. */
  let done: { points: readonly number[]; best: boolean } | null = null;

  /** The race is over and its result has not been shown yet. */
  let owed = false;
  /** "Menu" on the way out of a race's last stop leads to its result first. */
  const toMenu = () => send(owed ? 'total' : 'menu');
  const afterPaint = options.afterPaint ?? ((run: () => void) => requestAnimationFrame(() => setTimeout(run)));
  /** The hour of the card's stop, while the box is still to be lit for it. */
  let unlit: number | null = null;
  const lightNow = () => {
    if (unlit === null) return;
    game.setTime(unlit);
    unlit = null;
  };
  const toggle = () => {
    saved.sound = !saved.sound;
    sound.on = saved.sound;
    storage.save(saved);
    show();
  };
  const help = () => send('help');
  const newRace = () => {
    saved.race = startRace(options.seed(), counts);
    storage.save(saved);
    send('race');
  };
  const race = () => (saved.race ? send('race') : newRace());
  const menu = createMenu(overlay, {
    quick: () => send('quick'),
    race,
    newRace,
    sound: toggle,
    help,
    update: () => load?.(),
  });
  const pause = createPause(overlay, {
    pause: () => send('pause'),
    resume: () => send('resume'),
    restart: () => send('restart'),
    menu: toMenu,
    sound: toggle,
    help,
  });
  const howto = createHowto(overlay, options.input, () => send('close'));
  const raceCard = createRaceCard(overlay, () => {
    // A second tap of the one that asked for the race does not skip it.
    if (card >= CARD_GUARD / 2) send('go');
  });
  const total = createRaceResult(overlay, { again: () => ready() && newRace(), menu: () => ready() && send('menu') });
  /** The race's result takes no press while it is new. */
  const ready = () => card >= CARD_GUARD;
  const worker = (options.register ?? registerServiceWorker)((apply) => {
    load = apply;
    menu.offerUpdate();
  });

  /** The corner button is only there while there is a round to pause. */
  let able = false;
  function show(): void {
    if (flow.screen === 'menu') menu.show(saved);
    else menu.hide();
    able = flow.screen === 'playing' && game.round.phase !== 'over';
    pause.show(flow.screen === 'paused', able, saved.sound, flow.mode === 'quick');
    howto.show(flow.screen === 'howto');
    raceCard.show(flow.screen === 'card' ? stop : null);
    total.show(flow.screen === 'total' ? done : null);
    overlay.classList.toggle('covered', flow.screen !== 'playing' && flow.screen !== 'results');
  }

  /** The main button of the screen that has come up, for keys and screen readers. */
  function focus(): void {
    if (flow.screen === 'menu') menu.focus();
    else if (flow.screen === 'paused') pause.focus();
    else if (flow.screen === 'howto') howto.focus();
    else if (flow.screen === 'card') raceCard.focus();
    else if (flow.screen === 'total') total.focus();
  }

  function send(event: FlowEvent): void {
    const next = advance(flow, event);
    if (next.flow === flow) return;
    flow = next.flow;
    if (flow.screen === 'total') owed = false;
    if (flow.seen !== saved.seen) {
      saved.seen = flow.seen;
      storage.save(saved);
    }
    game.paused = frozen(flow);
    sound.paused = frozen(flow);
    if (next.effect === 'begin') {
      game.setTime(DUSK);
      game.begin(options.seed(), level);
    } else if (next.effect === 'same') game.begin(game.seed, level);
    else if (next.effect === 'card') {
      // The box is made ready and lit while the card covers it. Lighting takes a moment: the card is painted
      // first, so that the tap does not seem to hang.
      stop = dueStop(saved.race!);
      due = false;
      game.idle();
      unlit = STOPS[stop]!.time;
      afterPaint(lightNow);
    } else if (next.effect === 'go') {
      lightNow();
      // An address's change holds for the whole race.
      if (!counts && saved.race!.counts) {
        saved.race = { ...saved.race!, counts: false };
        storage.save(saved);
      }
      due = true;
      game.begin(windscreen(saved.race!, stop), level);
    } else if (next.effect === 'clear') game.idle();
    else if (next.effect === 'idle') {
      due = false;
      unlit = null;
      game.idle();
      game.setTime(DUSK);
      worker.check();
    }
    if (next.flow.screen === 'card' || next.flow.screen === 'total') card = 0;
    // A focused button of the screen that goes would take the next Space or Enter.
    (document.activeElement as HTMLElement | null)?.blur?.();
    show();
    focus();
  }

  // A finger's drag over a screen must not move the page (in iOS home-screen mode it is higher than the
  // viewport), except where a panel has to scroll.
  overlay.addEventListener(
    'touchmove',
    (e) => {
      const panel = (e.target as Element).closest?.('.panel');
      if (!panel || panel.scrollHeight <= panel.clientHeight) e.preventDefault();
    },
    { passive: false },
  );
  // A held Enter must not press the button of the screen that comes next.
  overlay.addEventListener('keydown', (e) => {
    if (e.repeat && e.code === 'Enter') e.preventDefault();
  });
  // Whether keys or a pointer were used last, for the focus ring.
  window.addEventListener('keydown', () => overlay.classList.toggle('keys', true), true);
  window.addEventListener('pointerdown', () => overlay.classList.toggle('keys', false), true);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.round.phase !== 'over') send('hidden');
  });
  /** Keeps the points of a race's stop as soon as there are any: leaving then does not undo them. */
  function take(record: Readonly<RoundRecord>): void {
    due = false;
    const race = recordStop(saved.race!, stop, score(record).total);
    if (finished(race)) {
      const best = race.counts && counts && improve(saved, 'race', raceResult(race.points));
      done = { points: race.points, best };
      owed = true;
      delete saved.race;
    } else saved.race = race;
    storage.save(saved);
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
    if (game.round.phase !== 'over' || flow.screen === 'howto') send('back');
  });

  return {
    /** For the results: keeps a new best of Quick Stop, and says so. A race has its best only at its end. */
    best(points: number): boolean {
      if (flow.mode === 'race' || !counts || !improve(saved, level, points)) return false;
      storage.save(saved);
      return true;
    },
    menu: toMenu,
    /** While the stop is one of a race: what its results say, and what follows them. */
    race: (): { title: string; last: boolean; onward(): void } | null => {
      if (flow.mode !== 'race') return null;
      const last = stop === STOPS.length - 1;
      return { title: `${stopName(stop)} \u00b7 ${clockText(STOPS[stop]!.time)}`, last, onward: () => send(last ? 'total' : 'next') };
    },
    attach(scene: Game): void {
      game = scene;
      show();
      focus();
    },
    /** Whether the game's time runs. */
    get frozen(): boolean {
      return frozen(flow);
    },
    /** Call after each step of `dt` seconds: times the card, and follows the round to its results and on from them. */
    follow(dt = 0): void {
      card += dt;
      if (flow.screen === 'card') {
        if (card >= CARD_TIME) send('go');
        return;
      }
      if (due && game.record) take(game.record);
      const over = game.round.phase === 'over';
      if (over && flow.screen === 'playing') send('over');
      else if (!over && flow.screen === 'results') send('again');
    },
  };
}
