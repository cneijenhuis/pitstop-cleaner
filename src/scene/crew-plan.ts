import { WHEEL_DOWN, WHEEL_FREE, WHEEL_SEATED } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import { CHANNELS, HAND, HIP, LEAN, LOOK, SIDE, STEP, TWIST } from './crew-body.ts';
import { CORNERS, facing } from './wheels.ts';
import { TRACK } from '../sides.ts';

/*
 * What each crew member does when: a list of keys per figure, made from the timetable of the stop. Between two
 * keys everything moves softly from the one to the other. Pure.
 */

type V3 = readonly [number, number, number];

/** A pose in the figure's own frame; feet stand flat unless a tilt onto the toes is given. */
function pose(hip: V3, lean: number, look: [number, number], left: V3, right: V3, feet: [V3, V3], tilt: [number, number] = [0, 0], twist = 0, side = 0): Float64Array {
  const p = new Float64Array(CHANNELS);
  p.set(hip, HIP);
  p[LEAN] = lean;
  p[TWIST] = twist;
  p[SIDE] = side;
  p.set(look, LOOK);
  p.set(left, HAND);
  p.set(right, HAND + 3);
  p.set([...feet[0], tilt[0]], STEP);
  p.set([...feet[1], tilt[1]], STEP + 4);
  return p;
}

const STAND: [V3, V3] = [[0.13, 0.09, 0.02], [-0.13, 0.09, -0.03]];
const KNEEL: [V3, V3] = [[0.17, 0.09, 0.34], [-0.13, 0.17, -0.38]];
const TOES: [number, number] = [0, 0.95];

export const POSES = {
  /** Upright, both hands in front of the belly. */
  stand: pose([0, 0.93, 0], 0.06, [0, 0.1], [0.12, 1.02, 0.3], [-0.14, 1.0, 0.24], STAND),
  /** On one knee in front of the wheel, leaning in. */
  kneel: pose([0, 0.5, 0.08], 0.68, [0, 0.55], [0.26, 0.62, 0.5], [-0.16, 0.45, 0.6], KNEEL, TOES),
  /** The same, a little back, looking at the brake: one arm on the knee, the other hand near the disc. */
  brake: pose([0, 0.5, 0.05], 0.6, [-0.1, 0.5], [0.19, 0.58, 0.42], [-0.08, 0.5, 0.66], KNEEL, TOES, 0.12),
  /** The same, bent down to the right, where the gun stands. */
  drop: pose([-0.05, 0.49, 0.03], 0.95, [-0.75, 0.65], [0.2, 0.55, 0.42], [-0.34, 0.12, 0.0], KNEEL, TOES, 0, -1.15),
  /** The same, close to the hub with a hand on the caliper, and with the left hand on the rim of the new wheel. */
  check: pose([0, 0.5, 0.1], 0.82, [0.1, 0.35], [0.2, 0.58, 0.44], [-0.16, 0.42, 0.72], KNEEL, TOES, 0.2),
  polish: pose([0, 0.5, 0.06], 0.66, [0.05, 0.5], [0.13, 0.48, 0.68], [0.06, 0.62, 0.4], KNEEL, TOES, -0.15),
  /** The same, sitting back on the heel, both arms on the knee. */
  rest: pose([0, 0.5, -0.02], 0.34, [0.05, 0.3], [0.2, 0.6, 0.42], [0.06, 0.62, 0.4], KNEEL, TOES),
  /** Bent deep over a wheel on the ground. */
  low: pose([0, 0.5, -0.1], 1.12, [0, 0.75], [0.3, 0.25, 0.6], [-0.3, 0.25, 0.6], [[0.2, 0.09, 0.12], [-0.2, 0.1, -0.12]], [0, 0.25]),
  /** Upright with the left arm in the air: the car is ready. */
  signal: pose([0, 0.94, 0], -0.03, [0, 0.05], [0.3, 1.98, 0.08], [-0.17, 0.98, 0.24], STAND),
  /** At the fuel port, both hands on the nozzle. */
  fuel: pose([0, 0.91, 0.02], 0.2, [0.1, 0.35], [0.1, 1.05, 0.4], [-0.1, 1.0, 0.3], [[0.16, 0.09, 0.2], [-0.15, 0.09, -0.16]]),
  /** Bent over the car, the left hand on it: hurry up. */
  pat: pose([0, 0.9, 0.05], 0.88, [0.25, 0.45], [0.2, 0.95, 0.6], [-0.2, 0.95, 0.2], [[0.15, 0.09, 0.0], [-0.15, 0.09, -0.24]], [0, 0], -0.25),
  /** At the pit wall with a clipboard, and waiting with folded hands. */
  watch: pose([0, 0.94, 0], 0.02, [0, 0.12], [0.1, 1.16, 0.3], [-0.12, 1.12, 0.27], STAND),
  wait: pose([0.02, 0.94, 0], 0.03, [0, 0.05], [0.06, 0.92, 0.2], [-0.04, 0.9, 0.22], STAND),
} as const;
export type PoseName = keyof typeof POSES;

/** Where a tool or wheel can be. */
export type GunAt = 'carry' | 'near' | 'nut' | 'ground';
export type WheelAt = 'car' | 'held' | 'flat';
export type NozzleAt = 'carry' | 'near' | 'port';
/** What a hand holds; `pose`: nothing, it is where the pose says. */
export type Grip = 'pose' | 'gun' | 'old' | 'new' | 'nozzle';

export interface Key {
  t: number;
  x: number;
  z: number;
  yaw: number;
  pose: PoseName;
  left: Grip;
  right: Grip;
  gun: GunAt;
  old: WheelAt;
  new: WheelAt;
  nozzle: NozzleAt;
  /** A free hand wipes in small circles: 1 the right one, -1 the left one. */
  rub: number;
}

/** Distances of the mechanics from the middle of the car: waiting, and at the wheel. */
const WAIT_X = 2.75;
const WORK_X = 1.7;
/** Turn from the car towards the wheels lying on either side, and how far the figure steps back for it. */
const TURN = 1.35;
const ASIDE = 0.12;
/** Wheels lie on the ground this far in front of the one who puts them there. */
export const REACH = 0.62;
/**
 * Along the car, against the wheel's place: while they wait, and at work. The one on the player's side keeps to
 * the rear, so that the nose and the windscreen can be seen past him. In the order: front and rear on the far
 * side, then on the player's.
 */
const WAIT_Z = [0.1, -0.05, 0.72, 0.25];
const WORK_Z = [0.03, -0.04, 0.1, 0.05];
const seat = (corner: number) => (corner >> 1) + (CORNERS[corner]!.side === TRACK ? 2 : 0);

/** Where a figure stands that turns to a wheel on the ground; `end`: 1 towards the rear of the car. */
export const besideWheel = (corner: number, end: 1 | -1) => {
  const { axle, side } = CORNERS[corner]!;
  return { x: side * (WORK_X + ASIDE), z: axle.z + end * 0.14, yaw: facing(side) + side * end * TURN };
};

/** The new wheel waits towards the rear of the car, the old one goes to the other side. */
export const NEW_END = 1;
export const OLD_END = -1;

type Change = Partial<Omit<Key, 't'>>;

/** Collects keys, each of which only names what is new against the one before. */
function track(first: Key) {
  const keys = [first];
  const add = (t: number, change: Change = {}) => keys.push({ ...keys.at(-1)!, ...change, t });
  return { keys, add };
}

/** Seconds a crew member takes to step up to the car, and back. */
const STEP_UP = 0.9;
const STEP_BACK = 0.75;
/** The step back and the arm in the air end a little later for one than for the next. */
const RAISE = [0.1, 0.24, 0.05, 0.17, 0.02];

export function mechanicKeys(corner: number, plan: StopPlan): Key[] {
  const { axle, side } = CORNERS[corner]!;
  const w = plan.wheels[corner]!;
  const base = facing(side);
  const waiting = { x: side * WAIT_X, z: axle.z + WAIT_Z[seat(corner)]!, yaw: base };
  const aim = side * Math.atan2(-WORK_Z[seat(corner)]!, WORK_X - axle.x);
  const working = { x: side * WORK_X, z: axle.z + WORK_Z[seat(corner)]!, yaw: base + aim };
  const { keys, add } = track({ t: 0, ...waiting, pose: 'stand', left: 'gun', right: 'gun', gun: 'carry', old: 'car', new: 'flat', nozzle: 'carry', rub: 0 });

  /** One small job after the other from one time to another, each at a pace of his own. */
  const work = (from: number, to: number, jobs: Change[]) => {
    const count = Math.floor((to - from) / (2.7 + 0.35 * corner));
    for (let k = 1; k < count; k++) {
      const at = from + ((to - from) * k) / count;
      add(at);
      add(at + 0.95, jobs[(k - 1) % jobs.length]!);
    }
  };

  const arrive = w.loosen.from - 0.18;
  add(arrive - STEP_UP);
  add(arrive, { ...working, pose: 'kneel', left: 'old', gun: 'near' });
  add(w.loosen.from, { gun: 'nut' });
  add(w.loosen.to);
  // He bends down to stand the gun on the ground, then both hands take the wheel and pull it off.
  add(w.off.from + 0.32, { gun: 'ground', pose: 'drop' });
  add(w.off.from + WHEEL_FREE, { right: 'old', pose: 'kneel' });
  add(w.off.to, { old: 'held' });
  add(w.off.to + 0.42, { ...besideWheel(corner, OLD_END), pose: 'low' });
  add(w.off.to + WHEEL_DOWN, { old: 'flat' });
  const fetch = w.on.from - 1.15;
  const free = Math.min(w.off.to + 1.25, fetch);
  const wipe: Change = { ...working, pose: 'brake', left: 'pose', right: 'pose', rub: 1 };
  add(free, wipe);
  // Until the new wheel is due he sees to the hub, and to the wheel that waits.
  work(free, fetch, [
    { ...working, pose: 'check', left: 'pose', right: 'pose', rub: 0 },
    { ...besideWheel(corner, NEW_END), pose: 'low', left: 'new', right: 'new', rub: 0 },
    wipe,
  ]);
  // The new wheel is in the hands when its time begins.
  add(fetch, { rub: 0 });
  add(fetch + 0.54, { ...besideWheel(corner, NEW_END), pose: 'low', left: 'new', right: 'new' });
  add(fetch + 0.6);
  add(w.on.from, { ...working, pose: 'kneel', new: 'held' });
  add(w.on.from + WHEEL_SEATED, { new: 'car' });
  // One hand holds it while the other one gets the gun.
  add(w.on.from + 0.7, { right: 'gun', pose: 'drop' });
  add(w.on.to, { gun: 'near', pose: 'kneel' });
  add(w.tighten.from, { gun: 'nut' });
  add(w.tighten.to);
  add(w.tighten.to + 0.22, { gun: 'near' });
  const fitted = w.tighten.to + 0.7;
  add(fitted, { gun: 'carry', left: 'pose', pose: 'rest' });
  work(fitted, plan.down.to - 0.5, [{ pose: 'polish', rub: -1 }, { pose: 'rest', rub: 0 }]);
  // Off the knee as the car touches the ground, then back.
  add(plan.down.to - 0.1, { pose: 'rest', rub: 0 });
  add(plan.done, { pose: 'stand' });
  add(plan.done + STEP_BACK + RAISE[corner]!, { ...waiting, pose: 'signal' });
  return keys;
}

/*
 * The fuel man, beside the door of the car. Written as if the garages were on the left of the car (-x); `crew.ts`
 * turns him over if they are not. What he does once all is done follows from the round.
 */
export const FUEL_WAIT = { x: -1.75, z: 0.05, yaw: Math.PI / 2 };
const FUEL_WORK = { x: -1.2, z: 0.01, yaw: Math.PI / 2 - 0.25 };
/** Where he pats the car: he stands beside the windscreen, and his palm meets the edge of the roof. */
export const FUEL_PAT = { x: -1.16, z: -0.36, yaw: Math.PI / 2 };
export const PAT_POINT = { x: -0.34, y: 0.82, z: -0.58 };

export function fuelKeys(plan: StopPlan): Key[] {
  const { fuel, done } = plan;
  const { keys, add } = track({ t: 0, ...FUEL_WAIT, pose: 'stand', left: 'nozzle', right: 'nozzle', gun: 'carry', old: 'car', new: 'flat', nozzle: 'carry', rub: 0 });
  const arrive = fuel.from - 0.3;
  add(arrive - STEP_UP);
  add(arrive, { ...FUEL_WORK, pose: 'fuel', nozzle: 'near' });
  add(fuel.from, { nozzle: 'port' });
  add(fuel.to);
  add(fuel.to + 0.3, { nozzle: 'near' });
  add(fuel.to + 0.45);
  add(fuel.to + 1.55, { ...FUEL_WAIT, pose: 'stand', nozzle: 'carry' });
  add(done);
  return keys;
}
