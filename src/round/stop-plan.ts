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
  /** The crew is done; they step back. */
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
export const WHEEL_FREE = 0.35;
export const WHEEL_DOWN = 0.7;
export const WHEEL_SEATED = 0.33;

/** When each mechanic starts, and where in the time between them the new wheels go on: never all at once. */
const STARTS = [0, 0.18, 0.32, 0.11];
const SHARES = [0.45, 0.68, 1, 0.86];

const span = (from: number, length: number): Span => ({ from, to: from + length });

/** The timetable for a stop of `stop` seconds (10 or more). */
export function stopPlan(stop: number): StopPlan {
  return {
    up: span(0.25, 0.6),
    down: span(stop - 1.1, 0.7),
    wheels: STARTS.map((start, i) => {
      const loosen = span(1.1 + start, 0.5);
      const off = span(loosen.to + 0.1, 0.6);
      const on = span(3.4 + (stop - 3.8 - 3.4) * SHARES[i]!, 0.7);
      return { loosen, off, on, tighten: span(on.to + 0.1, 0.75) };
    }),
    fuel: { from: 1.5, to: stop - 2.6 },
    ignition: stop - 0.3,
    done: stop,
  };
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

/** How high the car stands above the ground now (m). Whoever is on its hood goes up and down with it. */
export function carLift({ phase, t, stop }: RoundMoment, plan = stopPlan(stop)): number {
  if (phase !== 'stopped') return 0;
  return LIFT * eased(through(plan.up, t)) * (1 - eased(through(plan.down, t)));
}
