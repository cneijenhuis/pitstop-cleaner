/*
 * The screens around the round: menu, instructions, pause and the way to and from the results. It tells the
 * scene and the sound what to do; which screen follows which is in flow.ts.
 */
import type { Level } from '../dirt/levels.ts';
import { clockText, courseOf, dueStop, finished, raceResult, recordStop, startRace, STOP_COUNT, stopName, windscreen } from '../race/course.ts';
import { registerServiceWorker } from '../pwa/register.ts';
import type { RoundRecord } from '../round/round.ts';
import { CARD_GUARD } from '../round/round.ts';
import { score } from '../score/score.ts';
import { DUSK } from '../scene/time-of-day.ts';
import { createStorage, improve } from '../storage.ts';
import type { Saved } from '../storage.ts';
import { BUILT, isTrack } from '../track/list.ts';
import type { TrackId } from '../track/list.ts';
import { createHowto } from '../ui/howto.ts';
import type { Input } from '../ui/howto.ts';
import { createMenu } from '../ui/menu.ts';
import { createPause } from '../ui/pause.ts';
import { createRaceResult } from '../ui/race-result.ts';
import { advance, frozen, startFlow } from './flow.ts';
import type { FlowEvent } from './flow.ts';

interface Game {
  begin(seed: number, level: Level): void;
  idle(): void;
  setTime(hours: number): void;
  /** Builds the scenery of a track in place of the one there. Not yet there in a scene with Me Lons alone. */
  setTrack?(id: TrackId): void;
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
  /** The tracks offered; replaced in tests. */
  tracks?: readonly TrackId[];
}

/** The parameters that make a round another one than everybody else's. `hard` is for tests only. */
const CHANGING = ['seed', 'dirt', 'stop', 'debug', 'hard'];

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
  const tracks = options.tracks ?? BUILT;
  // `?track=` chooses one. By itself it changes no stop.
  const asked = query.get('track');
  if (isTrack(asked, tracks)) saved.track = asked;
  if (!tracks.includes(saved.track)) saved.track = 'lons';
  let flow = startFlow(saved.seen);
  let game: Game;
  let load: (() => void) | null = null;
  /** The stop of the race that is on the way or was just done. */
  let stop = 0;
  /** Its points are still to be taken. */
  let due = false;
  /** How long the race's result has been up. */
  let shown = 0;
  /** The race just finished, for its result. */
  let done: Parameters<ReturnType<typeof createRaceResult>['show']>[0] = null;

  /** The race is over and its result has not been shown yet. */
  let owed = false;
  /** "Menu" on the way out of a race's last stop leads to its result first. */
  const toMenu = () => send(owed ? 'total' : 'menu');
  const toggle = () => {
    saved.sound = !saved.sound;
    sound.on = saved.sound;
    storage.save(saved);
    show();
  };
  const help = () => send('help');
  const afterPaint = options.afterPaint ?? ((run: () => void) => requestAnimationFrame(() => setTimeout(run)));
  /** A track chosen whose scenery is still to be built. */
  let unbuilt: TrackId | null = null;
  /** The track the scene shows. It comes with Me Lons. */
  let there: TrackId = 'lons';
  const build = () => {
    const id = unbuilt;
    unbuilt = null;
    if (id === null || id === there) return;
    try {
      game.setTrack?.(id);
      there = id;
    } catch (error) {
      // A build that fails must not stop the game, now or at every start: stay where the scene is.
      console.error(error);
      saved.track = there;
      storage.save(saved);
      if (flow.screen === 'menu') menu.show(saved);
    }
  };
  /** The menu names it at once; building takes a moment, after that has been painted. */
  const choose = (id: TrackId) => {
    if (id === saved.track) return;
    saved.track = id;
    storage.save(saved);
    unbuilt = id;
    afterPaint(build);
    show();
  };
  const newRace = () => {
    build();
    saved.race = startRace(options.seed(), counts, saved.track);
    storage.save(saved);
    send('race');
  };
  /** A race goes on at its track, which the menu shows from then on. */
  const race = () => {
    if (!saved.race) return newRace();
    const { track } = saved.race;
    choose(track);
    build();
    // Not to be had: the race waits, rather than go on elsewhere.
    if (saved.track === track) send('race');
  };
  const menu = createMenu(overlay, {
    quick: () => send('quick'),
    race,
    newRace,
    sound: toggle,
    help,
    update: () => load?.(),
    track: choose,
  }, tracks);
  const pause = createPause(overlay, {
    pause: () => send('pause'),
    resume: () => send('resume'),
    restart: () => send('restart'),
    menu: toMenu,
    sound: toggle,
    help,
  });
  const howto = createHowto(overlay, options.input, () => send('close'));
  const total = createRaceResult(overlay, { again: () => ready() && newRace(), menu: () => ready() && send('menu') });
  /** The race's result takes no press while it is new. */
  const ready = () => shown >= CARD_GUARD;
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
    total.show(flow.screen === 'total' ? done : null);
    overlay.classList.toggle('covered', flow.screen !== 'playing' && flow.screen !== 'results');
  }

  /** The main button of the screen that has come up, for keys and screen readers. */
  function focus(): void {
    if (flow.screen === 'menu') menu.focus();
    else if (flow.screen === 'paused') pause.focus();
    else if (flow.screen === 'howto') howto.focus();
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
    if (next.effect === 'begin' || next.effect === 'same' || next.effect === 'stop') build();
    if (next.effect === 'begin') {
      game.setTime(DUSK);
      game.begin(options.seed(), level);
    } else if (next.effect === 'same') game.begin(game.seed, level);
    else if (next.effect === 'stop') {
      stop = dueStop(saved.race!);
      game.setTime(courseOf(saved.race!.track).stops[stop]!.time);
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
      game.idle();
      game.setTime(DUSK);
      worker.check();
    }
    if (flow.screen === 'total') shown = 0;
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
      const best = race.counts && counts && improve(saved, race.track, 'race', raceResult(race.points));
      done = { points: race.points, best, track: race.track, named: tracks.length > 1 };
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
      if (flow.mode === 'race' || !counts || !improve(saved, saved.track, level, points)) return false;
      storage.save(saved);
      return true;
    },
    menu: toMenu,
    /** While the stop is one of a race: what its results say, and what follows them. */
    race: (): { title: string; last: boolean; onward(): void } | null => {
      if (flow.mode !== 'race') return null;
      const last = stop === STOP_COUNT - 1;
      return { title: `${stopName(stop)} \u00b7 ${clockText(courseOf(saved.track).stops[stop]!.time)}`, last, onward: () => send(last ? 'total' : 'next') };
    },
    attach(scene: Game): void {
      game = scene;
      unbuilt = saved.track;
      build();
      show();
      focus();
    },
    /** Whether the game's time runs. */
    get frozen(): boolean {
      return frozen(flow);
    },
    /** Call after each step of `dt` seconds: follows the round to its results and on from them. */
    follow(dt = 0): void {
      shown += dt;
      if (due && game.record) take(game.record);
      const over = game.round.phase === 'over';
      if (over && flow.screen === 'playing') send('over');
      else if (!over && flow.screen === 'results') send('again');
    },
  };
}
