/*
 * Where the replay's cameras stand, what each looks at and when it may be chosen. Places are in the pit box (+x
 * towards the garages, the car points along -z); they are data, checked against the real scene in angles.test.ts.
 * Pure.
 */
import { STAND_POSITION } from '../camera/pose.ts';
import { ARRIVE_TIME, LEAVE_TIME, RUN_ON } from '../round/phase.ts';
import type { RoundMoment } from '../round/phase.ts';
import { LIFT, stopPlan } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import { JUMP_DURATION } from '../camera/jump.ts';
import { carPlace, newPlace } from '../scene/drive.ts';
import { CORNERS } from '../scene/wheels.ts';
import { GARAGE } from '../sides.ts';
import type { Angle, ShotKind, Subject } from './cut.ts';
import type { Summary } from './summary.ts';

type V3 = readonly [number, number, number];

/** What a camera looks at. */
export type Look = 'car' | 'cleaner' | 'hands' | 'front' | 'rear' | V3;

export interface Camera {
  id: string;
  subject: Subject;
  kinds: readonly ShotKind[];
  /** Where it stands at the beginning and at the end of a shot; `+x` is the garages' side. */
  from: V3;
  to: V3;
  look: Look;
  /** How much it takes in at what it looks at, across and upwards (m): the lens for either format follows. */
  frame: readonly [wide: number, tall: number];
  /** The cleaner must be on the hood, or must be beside the car. */
  needs?: 'hood' | 'ground';
  preferred?: boolean;
  /** It sits in the car, and goes up and down with it on the jacks; given for the car raised. */
  inside?: boolean;
}

const ON_FOOT: readonly ShotKind[] = ['stumble', 'jump', 'wait', 'hopOff'];
const ON_CAR: readonly ShotKind[] = ['jump', 'clean', 'overrun', 'hopOff'];
const ALL: readonly ShotKind[] = ['stumble', 'jump', 'clean', 'wait', 'overrun', 'hopOff'];

export const CAMERAS: readonly Camera[] = [
  // The car.
  { id: 'low', subject: 'car', kinds: ['arrival'], from: [2.3, 0.95, -6.3], to: [2.2, 1.0, -5.9], look: 'car', frame: [5, 2.6] },
  { id: 'long', subject: 'car', kinds: ['arrival', 'departure'], from: [1.2, 1.5, -19], to: [1.2, 1.55, -18], look: 'car', frame: [3.6, 2.6] },
  { id: 'high', subject: 'car', kinds: ['arrival'], from: [3.6, 2.7, 6.5], to: [3.3, 2.75, 5.9], look: 'car', frame: [6, 3.4] },
  // By the pit wall, after the car as it drives off down the lane.
  { id: 'wall', subject: 'car', kinds: ['departure'], from: [-9.6, 1.7, 8], to: [-9.6, 1.75, 7.4], look: 'car', frame: [6, 3.4] },
  // The cleaner.
  { id: 'side', subject: 'cleaner', kinds: ['jump', 'clean', 'overrun'], from: [-3.2, 1.55, -2.4], to: [-3.05, 1.6, -1.7], look: 'cleaner', frame: [2.2, 2] },
  { id: 'near', subject: 'cleaner', kinds: ALL, from: [2.9, 1.85, -2.5], to: [2.75, 1.9, -1.9], look: 'cleaner', frame: [2.2, 2] },
  { id: 'quarter', subject: 'cleaner', kinds: ALL, from: [-1.4, 2.2, -4.1], to: [-1.1, 2.25, -4.15], look: 'cleaner', frame: [2.3, 2.1] },
  { id: 'gantry', subject: 'cleaner', kinds: ON_CAR, from: [0.45, 2.95, -2.9], to: [-0.35, 3, -2.8], look: 'hands', frame: [2, 2] },
  { id: 'shoulder', subject: 'cleaner', kinds: ['clean', 'overrun'], from: [0.62, 2.05, -2.65], to: [0.45, 2.1, -2.55], look: 'hands', frame: [1.3, 1.1], needs: 'hood' },
  { id: 'hands', subject: 'cleaner', kinds: ['clean', 'overrun'], from: [-1.05, 1.75, -1.0], to: [-0.95, 1.75, -1.15], look: 'hands', frame: [1.05, 0.85], needs: 'hood' },
  { id: 'screen', subject: 'cleaner', kinds: ['clean'], from: [0.2, 0.74, -0.47], to: [0.18, 0.75, -0.51], look: [0, 0.98, -1.2], frame: [0.95, 0.8], needs: 'hood', preferred: true, inside: true },
  { id: 'ahead', subject: 'cleaner', kinds: ON_FOOT, from: [2.6, 1.5, -6.1], to: [2.4, 1.55, -5.8], look: 'cleaner', frame: [2.4, 2.2], needs: 'ground' },
  // The crew at the wheels.
  { id: 'front', subject: 'crew', kinds: ['tyres'], from: [2.7, 1.35, -3.2], to: [2.6, 1.45, -2.9], look: 'front', frame: [2, 1.7] },
  { id: 'rear', subject: 'crew', kinds: ['tyres'], from: [2.7, 1.35, 3.2], to: [2.6, 1.45, 2.9], look: 'rear', frame: [2, 1.7] },
  { id: 'over-box', subject: 'crew', kinds: ['tyres'], from: [3.1, 2.85, -3.6], to: [3.1, 2.85, -2.4], look: [0, 0.6, 0], frame: [4.6, 3] },
];

/** The camera's place, what it looks at, and its vertical field of view (degrees). */
export interface View {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  fov: number;
}
export const newView = (): View => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 60 });

/** The cleaner on the hood: the middle of the body, and where the cloth is on the glass. */
const HOOD: V3 = [0, 1.2, -1.6];
const GLASS: V3 = [0, 0.85, -1.05];
const BESIDE: V3 = [STAND_POSITION.x, 1.05, STAND_POSITION.z];

/** What the cameras need to know of one recorded stop. */
export function createAngles(summary: Summary) {
  const plan: StopPlan = stopPlan(summary.done - summary.arrived);
  const place = newPlace();
  const moment: RoundMoment = { phase: 'arriving', t: 0, stop: summary.done - summary.arrived };

  /** Where the car is `time` seconds after it began to drive in. */
  function carAt(time: number) {
    const gone = time - summary.release;
    moment.phase = time < ARRIVE_TIME ? 'arriving' : gone < 0 ? 'stopped' : gone < LEAVE_TIME ? 'leaving' : 'over';
    moment.t = time < ARRIVE_TIME ? time : gone < 0 ? time - ARRIVE_TIME : gone < LEAVE_TIME ? gone : gone - LEAVE_TIME;
    return carPlace(moment, plan, place);
  }

  /** How far the cleaner is on the car: 0 beside it, 1 on the hood. */
  function boarding(time: number): number {
    let on = 0;
    let at = -Infinity;
    for (const [times, to] of [[summary.jumps, 1], [summary.hops, 0]] as const) {
      for (const t of times) {
        if (t > time || t <= at) continue;
        at = t;
        const k = Math.min(1, (time - t) / JUMP_DURATION);
        on = to ? k : 1 - k;
      }
    }
    return on;
  }

  /** The wheel of a pair that is being worked on, or null. */
  function working(pair: 0 | 1, time: number): number | null {
    const since = time - summary.arrived;
    const { first, second } = plan.pairs[pair];
    for (const corner of [first, second]) {
      const w = plan.wheels[corner]!;
      if (since >= w.loosen.from - 3.3 && since <= w.tighten.to + 3.5) return corner;
    }
    return null;
  }

  function usable(camera: Camera, time: number): boolean {
    if (camera.subject === 'car') {
      const car = carAt(time);
      if (!car.visible) return false;
      // Far enough to be whole, near enough to be seen.
      const far = Math.hypot(car.x - camera.from[0], car.z - camera.from[2]);
      return camera.id === 'long' ? far > 9 && far < 46 : camera.id === 'high' ? far < 22 : camera.id === 'wall' ? far < 60 : far > 3 && far < 16;
    }
    if (camera.subject === 'crew') {
      if (camera.look === 'front' || camera.look === 'rear') return working(camera.look === 'front' ? 0 : 1, time) !== null;
      return working(0, time) !== null || working(1, time) !== null;
    }
    const on = boarding(time);
    // Once the car is down somebody steps up to its side.
    if (camera.inside && time >= summary.done - 1.3) return false;
    return camera.needs === 'hood' ? on === 1 && time < summary.release : camera.needs === 'ground' ? on === 0 : true;
  }

  const target: [number, number, number] = [0, 0, 0];
  /** Writes what `camera` shows into `out`: `time` of the shot that began at `from`, `progress` 0 to 1 through it. */
  function view(camera: Camera, from: number, time: number, progress: number, aspect: number, out: View): View {
    const k = progress * progress * (3 - 2 * progress);
    out.x = camera.from[0] + (camera.to[0] - camera.from[0]) * k;
    out.y = camera.from[1] + (camera.to[1] - camera.from[1]) * k;
    out.z = camera.from[2] + (camera.to[2] - camera.from[2]) * k;
    const { look } = camera;
    if (look === 'car') {
      const car = carAt(time);
      target[0] = car.x;
      target[1] = 0.55;
      target[2] = car.z;
    } else if (look === 'cleaner' || look === 'hands') {
      const on = boarding(time);
      const there = look === 'hands' ? GLASS : HOOD;
      for (let i = 0; i < 3; i++) target[i] = BESIDE[i]! + (there[i]! - BESIDE[i]!) * on;
    } else if (look === 'front' || look === 'rear') {
      // The side that is being worked on when the shot begins stays for all of it.
      const pair = look === 'front' ? 0 : 1;
      const corner = working(pair, from) ?? working(pair, from + 1) ?? plan.pairs[pair].first;
      const { axle, side } = CORNERS[corner]!;
      out.x *= side * GARAGE;
      target[0] = side * 1.15;
      target[1] = 0.55;
      target[2] = axle.z;
    } else for (let i = 0; i < 3; i++) target[i] = look[i]!;
    [out.tx, out.ty, out.tz] = target;
    if (camera.inside) {
      const down = carAt(time).lift - LIFT;
      out.y += down;
      out.ty += down;
    }
    const far = Math.hypot(out.x - out.tx, out.y - out.ty, out.z - out.tz);
    const tall = Math.max(camera.frame[1], camera.frame[0] / aspect);
    out.fov = Math.min(80, Math.max(7, (2 * Math.atan(tall / (2 * far)) * 180) / Math.PI));
    return out;
  }

  const angles: Angle[] = CAMERAS.map((c) => ({ id: c.id, subject: c.subject, kinds: c.kinds, preferred: c.preferred, usable: (time) => usable(c, time) }));
  return { angles, view, carAt, boarding, duration: Math.max(summary.duration, summary.release + LEAVE_TIME + RUN_ON) };
}
export type Angles = ReturnType<typeof createAngles>;
