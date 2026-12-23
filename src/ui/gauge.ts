/*
 * What the gauge shows, from the round's clock alone. It runs empty while the crew works, turns yellow for the
 * last five seconds, and counts the overrun up in yellow. Never red.
 */
import { PULL_OFF } from '../round/round.ts';
import type { RoundMoment } from '../round/phase.ts';

/** The last seconds of the stop, in which the gauge is yellow. */
export const LAST_SECONDS = 5;
/** Redraws of the ring per second of the round: with the number of the overrun, under ten DOM writes. */
export const GAUGE_RATE = 8;

export interface Gauge {
  /** Share of the ring that is drawn, 0 to 1. */
  fill: number;
  level: 'work' | 'last' | 'over';
  /** "+3 s" in overrun, else empty. */
  text: string;
}

/** Null while there is nothing to time. */
export function gaugeOf({ phase, t, stop }: RoundMoment, overrun: number): Gauge | null {
  if (phase !== 'stopped') return null;
  if (overrun > 0) {
    const late = Math.floor(overrun * GAUGE_RATE) / GAUGE_RATE;
    return { fill: late / PULL_OFF, level: 'over', text: `+${Math.max(1, Math.ceil(overrun - 1e-6))} s` };
  }
  const left = Math.max(0, Math.ceil((stop - t) * GAUGE_RATE - 1e-6) / GAUGE_RATE);
  return { fill: left / stop, level: stop - t <= LAST_SECONDS + 1e-6 ? 'last' : 'work', text: '' };
}
