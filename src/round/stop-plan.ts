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
  /** The air gun loosens the nut; then the old wheel comes off. */
  loosen: Span;
  off: Span;
  /** The new wheel goes on; then the gun tightens the nut. */
  on: Span;
  tighten: Span;
}

export interface StopPlan {
  /** The built-in air jacks lift the car, and let it down again. */
  up: Span;
  down: Span;
  wheels: readonly WheelPlan[];
  /** Fuel flows. */
  fuel: Span;
  /** The engine is started for the departure. */
  ignition: number;
  /** The mechanics raise a hand, done with their wheels: from when they rise until it is up. */
  hands: readonly Span[];
  /** All is done, and the car may go. */
  done: number;
}

/** How far the jacks lift the car (m). */
export const LIFT = 0.09;

/** How far the wheels hang down when the jacks lift the car (m). */
export const DROOP = 0.03;

/**
 * Moments of a wheel change that are both seen and heard (s): the old wheel breaks free after the start of
 * `off` and touches the ground after its end; the new one is on the hub after the start of `on`.
 */
export const WHEEL_FREE = 0.68;
export const WHEEL_DOWN = 0.7;
export const WHEEL_SEATED = 0.33;

/** When each mechanic starts, and where in the time between them the new wheels go on: never all at once. */
const STARTS = [0, 0.18, 0.32, 0.11];
const SHARES = [0.45, 0.68, 1, 0.86];
/** The last new wheel goes on this long before the end. */
const WHEELS_LAST = 4.02;
/** With the wheel tight they see to the car around it, until their hands go up one after the other, this long before the end. */
const HANDS = [3.1, 2.55, 2.13, 2.85];
const HAND_UP = 0.98;

const span = (from: number, length: number): Span => ({ from, to: from + length });

/** The timetable for a stop of `stop` seconds (10 or more). */
export function stopPlan(stop: number): StopPlan {
  const wheels = STARTS.map((start, i) => {
    const loosen = span(1.1 + start, 0.5);
    const off = span(loosen.to + 0.1, 0.95);
    const on = span(3.9 + (stop - WHEELS_LAST - 3.9) * SHARES[i]!, 0.95);
    return { loosen, off, on, tighten: span(on.to + 0.1, 0.75) };
  });
  return {
    up: span(0.25, 0.6),
    down: span(stop - 1.1, 0.7),
    wheels,
    hands: HANDS.map((before, i) => span(Math.max(stop - before, wheels[i]!.tighten.to + 0.08), HAND_UP)),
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

/** The car controller lifts his board in this time (s), beginning when the car is nearly down. */
export const BOARD_LIFT = 0.36;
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
