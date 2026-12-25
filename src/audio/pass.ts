/*
 * A car going by on the main straight, as heard at a time `t` from the moment it is level with the box: it
 * drives towards -z on a line LATERAL metres away. Pure.
 */
import type { PassingCar } from './schedule.ts';

/** Seconds it is heard before and after. */
export const LEAD = 2.4;
export const TAIL = 3;
/** Metres from the box to its line, and the speed of sound. */
export const LATERAL = 25;
const SOUND = 343;

const bell = (t: number, width: number) => 1 / (1 + (t / width) ** 2);
const ramp = (v: number) => Math.min(1, Math.max(0, v));

/** Pitch against the car at rest (Doppler): high while it comes, low once it has gone. */
export function doppler(speed: number, t: number): number {
  const along = speed * t;
  return SOUND / (SOUND + (speed * along) / Math.hypot(along, LATERAL));
}

/** Revs against the car's usual: climbing, with a change up. */
export function revs(car: PassingCar, t: number): number {
  const climb = 1 + 0.025 * t;
  if (car.shift === null) return car.tune * climb;
  return car.tune * (climb + (t < car.shift ? 0.06 : -0.07 * ramp(1 - (t - car.shift) / 1.5)));
}

/** How short the crest of a car is against that of one at 70 m/s: a fast one is by sooner, more so than by speed alone. */
export const quickness = (speed: number) => (speed / 70) ** 2;

/** Loudness, 0 to 1: a sharp crest at the pass on a longer swell; silent at both ends. */
export function loudness(t: number, quick = 1): number {
  const near = 0.76 * bell(t, 0.33 / quick) ** 1.3;
  const far = 0.24 * Math.exp(-Math.abs(t) / (t < 0 ? 1.5 : 1.8));
  return (near + far) * ramp((t + LEAD) / 0.6) * ramp((TAIL - t) / 1);
}

/** Cutoff (Hz) of what the air lets through: it opens as the car comes near. */
export const brightness = (t: number) => 1000 + 5000 * bell(t, 0.6);
/** Tyres and wind, heard close by only. */
export const rush = (t: number, quick = 1) => bell(t, 0.28 / quick) * ramp((t + LEAD) / 0.6) * ramp((TAIL - t) / 1);

/** For the stereo: 1 far up the straight, -1 far down it (see `straightPan`), and how level it is. */
export function place(speed: number, t: number): { along: number; abeam: number } {
  const along = speed * t;
  const distance = Math.hypot(along, LATERAL);
  return { along: -along / distance, abeam: LATERAL / distance };
}
