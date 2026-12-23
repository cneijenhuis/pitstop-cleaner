/*
 * What car and crew are heard doing in a stop, from the same timetable as the picture: single sounds at a
 * time and sounds that last over a stretch. Times in seconds from the moment the car stands still. Pure.
 */
import { touchdown, WHEEL_DOWN, WHEEL_FREE, WHEEL_SEATED } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';

export type Shot = 'clunk' | 'thud' | 'knock' | 'starter' | 'beep' | 'timeUp';
export type Lasting = 'liftUp' | 'liftDown' | 'gun' | 'fuel';

/** A place by the car: metres towards +x and +z of its middle. */
export interface Place {
  x: number;
  z: number;
}

export interface ShotCue {
  at: number;
  sound: Shot;
  level: number;
  place: Place;
  rate: number;
}

export interface LastingCue {
  from: number;
  to: number;
  sound: Lasting;
  place: Place;
  rate: number;
}

/** Front left, front right, rear left, rear right as seen by the driver, who looks towards -z. */
export const WHEEL_PLACES: readonly Place[] = [
  { x: -0.85, z: -1.5 },
  { x: 0.85, z: -1.5 },
  { x: -0.85, z: 1.5 },
  { x: 0.85, z: 1.5 },
];
/** The four guns are not quite alike. */
export const GUN_RATES = [1, 1.09, 0.91, 1.17];

const MIDDLE: Place = { x: 0, z: 0 };
const FUEL_AT: Place = { x: -0.9, z: 0.6 };

/** The fuel man's hand on the car, dull; when, only the round knows (see `lastPat`). */
export const PAT_CUE: ShotCue = { at: 0, sound: 'thud', level: 0.55, place: { x: -0.4, z: -0.5 }, rate: 1.7 };

export function crewCues(plan: StopPlan): { shots: ShotCue[]; lasting: LastingCue[] } {
  const shots: ShotCue[] = [];
  const lasting: LastingCue[] = [];
  const shot = (at: number, sound: Shot, level = 1, place = MIDDLE, rate = 1) => shots.push({ at, sound, level, place, rate });
  const last = (span: { from: number; to: number }, sound: Lasting, place = MIDDLE, rate = 1) =>
    lasting.push({ from: span.from, to: span.to, sound, place, rate });

  shot(plan.up.from, 'clunk');
  last(plan.up, 'liftUp');
  shot(plan.down.from, 'clunk', 0.7, MIDDLE, 0.85);
  last(plan.down, 'liftDown');
  shot(touchdown(plan), 'thud');
  plan.wheels.forEach((wheel, i) => {
    const place = WHEEL_PLACES[i]!;
    const rate = GUN_RATES[i]!;
    last(wheel.loosen, 'gun', place, rate);
    // Pulled off the hub, set down, and the new one on.
    shot(wheel.off.from + WHEEL_FREE, 'knock', 0.6, place, rate * 1.15);
    shot(wheel.off.to + WHEEL_DOWN, 'knock', 1, place, rate * 0.8);
    shot(wheel.on.from + WHEEL_SEATED, 'knock', 0.9, place, rate);
    last(wheel.tighten, 'gun', place, rate);
  });
  last(plan.fuel, 'fuel', FUEL_AT);
  shot(plan.ignition, 'starter', 1, MIDDLE);
  for (let left = 5; left >= 1; left--) shot(plan.done - left, 'beep');
  shot(plan.done, 'timeUp');
  return { shots: shots.sort((a, b) => a.at - b.at), lasting };
}
