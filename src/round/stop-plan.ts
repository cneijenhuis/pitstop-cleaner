import type { RoundMoment } from './phase.ts';

/*
 * The timetable of a stop: what car and crew do when, in seconds from the moment the car stands still. The
 * picture and the sounds both follow it, so that they always match. Pure.
 */

/** A stretch of time in which something happens. */
export interface Span {
  from: number;
  to: number;
}

/** One wheel, in the order front left, front right, rear left, rear right (as seen by the driver). */
export interface WheelPlan {
  /** The air gun loosens the nut; then the gun mechanic pulls the old wheel off, and has rolled it aside at `aside`. */
  loosen: Span;
  off: Span;
  aside: number;
  /** The tyre carrier puts the new wheel on; then the gun tightens the nut. */
  on: Span;
  tighten: Span;
  /** The carrier picks the old wheel up from there, and has laid it down on the side of the garages. */
  lifted: Span;
  laid: number;
}

/** A gun mechanic and a tyre carrier, who change the wheel on the side of the garages first, then the one opposite. */
export interface PairPlan {
  /** Numbers of the two wheels in `wheels`. */
  first: number;
  second: number;
  /** The gun mechanic goes round the car. */
  round: Span;
  /** The carrier picks the second new wheel up, brings it round the car, and takes the second old one back. */
  pick: Span;
  bring: Span;
  back: Span;
  /** The gun mechanic raises a hand: from when it leaves the gun until it is up. */
  hand: Span;
  /** The air hose, let go by the gun, is drawn back to the garage. */
  reel: Span;
}

export interface StopPlan {
  /** The built-in air jacks lift the car, and let it down again. */
  up: Span;
  down: Span;
  wheels: readonly WheelPlan[];
  /** The one at the front, the one at the rear. */
  pairs: readonly [PairPlan, PairPlan];
  /** Fuel flows. */
  fuel: Span;
  /** The engine is started for the departure. */
  ignition: number;
  /** All is done, and the car may go. */
  done: number;
}

/** How far the jacks lift the car (m). */
export const LIFT = 0.09;

/** How far the wheels hang down when the jacks lift the car (m). */
export const DROOP = 0.03;

/** The shortest stop in which two pairs can change four wheels without running (s). */
export const SHORTEST = 20;

/**
 * Moments of a wheel change that are both seen and heard (s): the old wheel breaks free this long after the start of
 * `off`; the new one is on the hub this long after the start of `on`.
 */
export const WHEEL_FREE = 0.45;
export const WHEEL_SEATED = 0.4;

/** When the pairs start, and how what is left of a longer stop is shared out: at the first wheel, on the way, at the second. */
const PAIRS = [
  { first: 1, second: 0, start: 0.85, spare: [0.15, 0.55, 0.3] },
  { first: 3, second: 2, start: 1, spare: [0.2, 0.55, 0.25] },
] as const;

const span = (from: number, length: number): Span => ({ from, to: from + length });

/** One wheel whose change starts at `from`; the hub is bare for `spare` seconds longer than it has to be. */
function change(from: number, spare: number, fetch: number, away: number): WheelPlan {
  const loosen = span(from, 0.5);
  const off = span(from + 0.6, 0.95);
  const on = span(from + 2.65 + spare, 0.95);
  const lifted = span(on.from + fetch, 0.6);
  return { loosen, off, aside: off.to + 0.75, on, tighten: span(on.from + 1.5, 0.75), lifted, laid: lifted.to + away };
}

/** The timetable for a stop of `stop` seconds (`SHORTEST` or more). Longer ones have longer pauses, not slower movements. */
export function stopPlan(stop: number): StopPlan {
  // With more time to spare they do not have to hurry round the car with a wheel.
  const ease = Math.min(0.6, Math.max(0, stop - SHORTEST) * 0.1);
  const left = Math.max(0, stop - SHORTEST - ease);
  const wheels: WheelPlan[] = [];
  const pair = ({ first, second, start, spare: [here, way, there] }: (typeof PAIRS)[number]): PairPlan => {
    const a = (wheels[first] = change(start, here * left, 2.15, 1.05 + ease / 2));
    const b = (wheels[second] = change(a.on.from + 5.8 + way * left, 0.2 + there * left, 2.35, 3.96 + ease));
    const bring = { from: b.on.from - 3.5 - ease, to: b.on.from };
    return {
      first,
      second,
      round: { from: b.loosen.from - 3.25, to: b.loosen.from - 0.2 },
      pick: { from: bring.from - 0.6, to: bring.from },
      bring,
      back: { from: b.lifted.to, to: b.laid - 0.55 },
      hand: span(b.tighten.to + 0.05, 1),
      reel: span(b.tighten.to + 0.3, 2.4),
    };
  };
  const pairs = [pair(PAIRS[0]), pair(PAIRS[1])] as const;
  return {
    up: span(0.25, 0.6),
    down: span(stop - 1.3, 0.7),
    wheels,
    pairs,
    fuel: { from: 1.5, to: stop - 2.6 },
    ignition: stop - 0.3,
    done: stop,
  };
}

/**
 * While the player keeps the car waiting, the fuel man pats it beside the windscreen: two pats, a pause, and
 * again. The first one comes this long after the crew is done, the second one follows, then the next pair (s).
 */
export const PAT_FIRST = 0.95;
export const PAT_SECOND = 0.36;
export const PAT_EVERY = 1.8;
/** He steps up to the car in this time, and is away from it as fast once the player hops off (s). */
export const PAT_STEP = 0.7;
export const PAT_AWAY = 0.64;

/** How near the fuel man is to the car, 0 to 1, evenly in time. */
export function patting({ phase, t, stop, off = Infinity }: RoundMoment): number {
  if (phase !== 'stopped' || t <= stop || off <= stop) return 0;
  const until = Math.min(t, off);
  return Math.max(0, Math.min(1, (until - stop) / PAT_STEP) - Math.max(0, t - off) / PAT_AWAY);
}

/** How far the patting hand is from the car, 0 (it touches) to 1, `late` seconds after the crew is done. */
export function patHeight(late: number): number {
  const c = (late - PAT_FIRST + PAT_EVERY) % PAT_EVERY;
  if (c < PAT_SECOND) return 0.7 * Math.sin((Math.PI * c) / PAT_SECOND);
  return eased(Math.min(1, (c - PAT_SECOND) / 0.3, (PAT_EVERY - c) / 0.3));
}

/** When the hand last touched the car up to now (s of 'stopped'), or null if it has not yet. */
export function lastPat({ phase, t, stop, off = Infinity }: RoundMoment): number | null {
  const late = Math.min(t, off) - stop - PAT_FIRST;
  if (phase !== 'stopped' || late < 0 || off <= stop) return null;
  const pair = Math.floor(late / PAT_EVERY);
  const second = late - pair * PAT_EVERY >= PAT_SECOND;
  return stop + PAT_FIRST + pair * PAT_EVERY + (second ? PAT_SECOND : 0);
}

/** How far `t` is through a stretch: 0 before, 1 after. */
export const through = (s: Span, t: number): number => Math.min(1, Math.max(0, (t - s.from) / (s.to - s.from)));

const eased = (k: number) => k * k * (3 - 2 * k);

/** The moment the tyres are back on the ground: the body still settles until `down.to`. */
export function touchdown({ down }: StopPlan): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 30; i++) {
    const k = (low + high) / 2;
    if (LIFT * (1 - eased(k)) > DROOP) low = k;
    else high = k;
  }
  return down.from + high * (down.to - down.from);
}

/** The car controller lifts his board in this time (s), beginning when the car is nearly down: straight up first, for all to see. */
export const BOARD_LIFT = 0.58;
export const boardFree = ({ down }: StopPlan): number => down.to - 0.02;

/** Whether the board goes up, or is up: the crew is done and the player is off the car, or on the way down from it. */
export function releasing({ phase, t, aboard = false }: RoundMoment, plan: StopPlan): boolean {
  return phase === 'leaving' || phase === 'over' || (phase === 'stopped' && t >= boardFree(plan) && !aboard);
}

/** How high the car stands above the ground now (m). Whoever is on its hood goes up and down with it. */
export function carLift({ phase, t, stop }: RoundMoment, plan = stopPlan(stop)): number {
  if (phase !== 'stopped') return 0;
  return LIFT * eased(through(plan.up, t)) * (1 - eased(through(plan.down, t)));
}
