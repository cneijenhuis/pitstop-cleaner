/*
 * What car and crew are heard doing in a stop, from the same timetable as the picture: single sounds at a
 * time and sounds that last over a stretch. Times in seconds from the moment the car stands still. Pure.
 */
import { carShape, onShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { WHEEL_FREE, WHEEL_WIGGLE, touchdown } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import { GARAGE } from '../sides.ts';

export type Shot = 'clunk' | 'thud' | 'knock' | 'starter' | 'swish';
/** slip: a gun that rattles on the nut without catching. */
export type Lasting = 'liftUp' | 'liftDown' | 'gun' | 'slip' | 'fuel';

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

/**
 * Front left, front right, rear left, rear right as seen by the driver, who looks towards -z. Where the wheels, the
 * fuel hose and the fuel man's hand are on the car of the class there is.
 */
export const WHEEL_PLACES: readonly Place[] = [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }];
/** The four guns are not quite alike. */
export const GUN_RATES = [1, 1.09, 0.91, 1.17];

const MIDDLE: Place = { x: 0, z: 0 };
const FUEL_AT: Place = { x: 0, z: 0 };

/** The sleeve of the fuel man's arm as it waves the player off, soft; when, only the round knows (see `lastPat`). */
export const PAT_CUE: ShotCue = { at: 0, sound: 'swish', level: 1, place: { x: 0, z: 0 }, rate: 1 };

onShape((shape) => {
  const { wide } = fitOf(shape);
  WHEEL_PLACES.forEach((place, i) => {
    const front = i < 2;
    place.x = (i % 2 ? 1 : -1) * (0.85 + wide);
    place.z = front ? -1.5 + (shape.front.z - LMP2.front.z) : 1.5 + (shape.rear.z - LMP2.rear.z);
  });
  FUEL_AT.x = GARAGE * (0.9 + (shape.port.at.x - LMP2.port.at.x));
  FUEL_AT.z = 0.6 + (shape.port.at.z - LMP2.port.at.z);
  PAT_CUE.place.x = GARAGE * (0.4 + (shape.pat.x - LMP2.pat.x));
  PAT_CUE.place.z = -0.5 + (shape.pat.z - LMP2.pat.z);
});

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
    // Pulled off the hub, set down beside it, the new one on, and the old one laid down at the garage.
    shot(wheel.free, 'knock', 0.6, place, rate * 1.15);
    shot(wheel.off.to, 'knock', 0.8, place, rate * 0.8);
    shot(wheel.seated, 'knock', 0.9, place, rate);
    last(wheel.tighten, 'gun', place, rate);
    for (const slip of [wheel.slips.loosen, wheel.slips.tighten]) if (slip) last(slip, 'slip', place, rate);
    // An old wheel that sticks knocks on the hub as it is rocked, and a new one that will not go on hits it twice.
    if (wheel.free - wheel.off.from > WHEEL_FREE + 0.01) for (let at = wheel.off.from + 0.47; at < wheel.free - 0.1; at += 0.33) shot(at, 'knock', 0.45, place, rate * 0.62);
    const askew = wheel.seated - wheel.on.from;
    if (askew > WHEEL_WIGGLE + 0.01) for (const k of [0.17, 0.66]) shot(wheel.on.from + k * askew, 'knock', 0.65, place, rate * 0.62);
    shot(wheel.laid, 'knock', 0.7, { x: GARAGE * (2.7 + fitOf(carShape()).wide), z: place.z }, rate * 0.75);
  });
  last(plan.fuel, 'fuel', FUEL_AT);
  shot(plan.ignition, 'starter', 1, MIDDLE);
  return { shots: shots.sort((a, b) => a.at - b.at), lasting };
}
