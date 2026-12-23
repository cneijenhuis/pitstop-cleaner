/*
 * What the driver says about a stop: one short line, about the costliest fault if one cost many points, else
 * fitting the grade. Pure: the same record and seed give the same line.
 */
import type { Score } from './score.ts';

/** A fault that cost at least this many points is talked about. An S cannot have one. */
export const MANY_POINTS = 10;
/** The sight zone is "clearly dirtier": this many times as much left as elsewhere, and by this much more. */
export const ZONE_TIMES = 1.5;
export const ZONE_MORE = 0.02;

export type Subject = 'held' | 'smears' | 'sight' | 'dirt' | 'spotless' | 'good' | 'fair';

export const LINES: Record<Subject, readonly string[]> = {
  held: ['I was ready ages ago. Get off.', 'We just lost places while you polished.', 'Lovely. Now ask what the clock says.'],
  smears: ['It is all streaks. Spray before you wipe.', 'You have buttered my window.', 'Every light is going to smear. Great.'],
  sight: ['That is right in front of my eyes.', 'Clean everywhere but where I look.', 'Guess where I have to look. Yes, there.'],
  dirt: ['I can still see bugs out here.', 'You left me plenty of bugs.', 'Still some muck on there.'],
  spotless: ['Glass? What glass. Perfect.', 'Beautiful. I can see tomorrow.', 'Outstanding. Do not ever leave us.'],
  good: ['Very good. That will do nicely.', 'Clear enough to attack. Nice one.', 'Good job. Back out we go.'],
  fair: ['Okay. I can work with that.', 'It will do until the next stop.', 'Not bad. Not your best.'],
};

export interface Stop {
  zoneCoverage: number;
  restCoverage: number;
}

export function subject(stop: Stop, score: Score): Subject {
  const inZone = 1 - stop.zoneCoverage;
  const elsewhere = 1 - stop.restCoverage;
  const sight = inZone >= ZONE_TIMES * elsewhere && inZone - elsewhere >= ZONE_MORE;
  const faults: [Subject, number][] = [
    ['held', -score.overrun],
    ['smears', -score.smears],
    [sight ? 'sight' : 'dirt', 100 - score.clean],
  ];
  // The first of two that cost the same.
  const [worst, cost] = faults.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (cost >= MANY_POINTS) return worst;
  return score.grade === 'S' ? 'spotless' : score.grade === 'A' ? 'good' : 'fair';
}

export function radioLine(stop: Stop, score: Score, seed: number): string {
  const lines = LINES[subject(stop, score)];
  return lines[(seed >>> 0) % lines.length]!;
}
