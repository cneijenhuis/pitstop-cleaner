import { WHEEL_DOWN, WHEEL_FREE, WHEEL_SEATED } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import { CHANNELS, CLOSED, CURL, FLARE, GRASP, HAND, HIP, LEAN, LOOK, SIDE, SPREAD, STEP, STEP_SIZE, TWIST } from './crew-body.ts';
import type { Person } from './crew-shape.ts';
import { CORNERS, facing } from './wheels.ts';
import { GARAGE, TRACK } from '../sides.ts';

/*
 * What each crew member does when: a list of keys per figure, made from the timetable of the stop. Between two
 * keys everything moves softly from the one to the other. Pure.
 */

type V3 = readonly [number, number, number];

/** Where a foot stands: aside, ahead, how far it is up on its toes, and turned outwards. */
type Foot = readonly [x: number, z: number, tilt?: number, turn?: number];
interface Legs {
  hip: V3;
  feet: readonly [Foot, Foot];
  spread: readonly [number, number];
}
interface Shape {
  legs: Legs;
  lean: number;
  curl?: number;
  twist?: number;
  side?: number;
  look?: readonly [number, number];
  left: V3;
  right: V3;
  flare?: readonly [number, number];
  /** Where fingers point and where the palm looks, left and right. */
  grasp?: readonly [readonly [V3, V3] | null, readonly [V3, V3] | null];
  closed?: readonly [number, number];
}

function pose({ legs, lean, curl = lean * 0.5, twist = 0, side = 0, look = [0, 0.1], left, right, flare = [0, 0], grasp = [null, null], closed = [0.45, 0.45] }: Shape): Float64Array {
  const p = new Float64Array(CHANNELS);
  p.set(legs.hip, HIP);
  p[LEAN] = lean;
  p[CURL] = curl;
  p[TWIST] = twist;
  p[SIDE] = side;
  p.set(look, LOOK);
  p.set(left, HAND);
  p.set(right, HAND + 3);
  p.set(flare, FLARE);
  p.set(legs.spread, SPREAD);
  legs.feet.forEach(([x, z, tilt = 0, turn = 0.2], k) => p.set([x, 0, z, tilt, turn], STEP + k * STEP_SIZE));
  grasp.forEach((g, k) => g && p.set([...unit(g[0]), ...unit(g[1])], GRASP + k * 6));
  p.set(closed, CLOSED);
  return p;
}
const unit = ([x, y, z]: V3): V3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

/** On the right knee, the left foot flat in front: the hip at height `y`, so that the pad of the knee is on the ground. */
function kneeling(y: number, z: number, ahead: number, apart = 0.19, toes = 1.2): Legs {
  const pad = 0.103;
  const knee = z + Math.sqrt(0.45 ** 2 - (y - pad) ** 2 - 0.03 ** 2);
  const ankle = 0.025 + 0.065 * Math.cos(toes) + 0.125 * Math.sin(toes);
  const back = Math.sqrt(0.42 ** 2 - (ankle - pad) ** 2) + 0.125 - 0.125 * Math.cos(toes) + 0.065 * Math.sin(toes);
  return { hip: [0, y, z], feet: [[apart, ahead, 0, 0.22], [-0.135, knee - back, toes, 0.05]], spread: [0.3, 0.09] };
}

const KNEE = kneeling(0.52, 0, 0.36);
/** Jobs at the wheel, which all share a stance; what the hands do is the same for everybody. */
function jobs(legs: Legs, lean: number, turn: number, own: Partial<Record<'kneel' | 'brake' | 'check' | 'polish' | 'rest', Partial<Shape>>> = {}) {
  const at = (o: Omit<Shape, 'legs' | 'lean'> & { more?: number }): Float64Array => pose({ legs, curl: 0.42, ...o, lean: lean + (o.more ?? 0), twist: turn + (o.twist ?? 0) });
  return {
    /** Leaning in, both hands at the wheel or at the gun. */
    kneel: at({ look: [0, 0.42], left: [0.26, 0.62, 0.5], right: [-0.16, 0.45, 0.6], flare: [0.15, 0.25], ...own.kneel }),
    /** Looking at the brake: one arm on the knee, the other hand near the disc. */
    brake: at({ more: -0.05, look: [-0.1, 0.42], left: [0.17, 0.62, 0.36], right: [-0.08, 0.5, 0.66], twist: 0.16, closed: [0.3, 0.35], grasp: [[[-0.2, -0.45, 0.8], [0, -1, -0.2]], null], ...own.brake }),
    /** Bent down to the right, where the gun stands. */
    drop: at({ more: 0.2, side: -1.05, look: [-0.7, 0.6], left: [0.2, 0.55, 0.42], right: [-0.34, 0.12, 0], curl: 0.5 }),
    /** Close to the hub with a hand on the caliper. */
    check: at({ more: 0.16, look: [0.1, 0.3], left: [0.2, 0.6, 0.42], right: [-0.16, 0.42, 0.72], twist: 0.22, flare: [0, 0.4], closed: [0.3, 0.6], grasp: [[[-0.2, -0.45, 0.8], [0, -1, -0.2]], null], ...own.check }),
    polish: at({ look: [0.05, 0.4], left: [0.15, 0.52, 0.68], right: [0.05, 0.64, 0.44], flare: [0.3, 0], twist: -0.16, closed: [0.2, 0.4], ...own.polish }),
    /** Sitting back, one arm on the knee. */
    rest: at({ more: -0.28, look: [0.05, 0.2], left: [0.17, 0.64, 0.38], right: [-0.16, 0.6, 0.34], closed: [0.35, 0.5], grasp: [[[-0.2, -0.45, 0.8], [0, -1, -0.2]], null], ...own.rest }),
  };
}

const BENT: Legs = { hip: [0, 0.76, -0.24], feet: [[0.27, 0.0, 0, 0.35], [-0.22, -0.16, 0.12, 0.3]], spread: [0.45, 0.4] };
const DEEP: Legs = { hip: [0.02, 0.62, -0.2], feet: [[0.24, 0.12, 0, 0.35], [-0.2, -0.42, 0.75, 0.15]], spread: [0.5, 0.15] };
/** Bent over a wheel on the ground, with the backside high or low. */
const low = (legs: Legs, lean: number) => pose({ legs, lean, curl: 0.62, look: [0, 0.62], left: [0.3, 0.25, 0.6], right: [-0.3, 0.25, 0.6], flare: [0.2, 0.2] });

/** Someone who stands and waits, his weight on one leg. The arm goes up from the same stance. */
function standing(o: Omit<Shape, 'lean'> & { lean?: number }, raised: V3 = [0.32, 1.98, 0.1]) {
  const stand = pose({ lean: 0.1, curl: 0.1, flare: [0.35, 0.35], ...o });
  return { stand, signal: pose({ ...o, lean: -0.02, curl: 0.05, look: [0, 0.02], left: raised, right: [-0.24, 0.92, 0.1], flare: [0.25, 0], grasp: [[[0.1, 1, 0.05], [0, 0, 1]], null], closed: [0.08, 0.4] }) };
}
const onLeft = (wide: number, z = 0.05): Legs => ({ hip: [0.065, 0.925, 0], feet: [[0.15, -0.02, 0, 0.2], [-wide - 0.035, z + 0.05, 0.3, 0.45]], spread: [0.08, 0.4] });
const onRight = (wide: number, z = 0.05): Legs => ({ hip: [-0.065, 0.925, 0], feet: [[wide + 0.035, z + 0.05, 0.3, 0.45], [-0.15, -0.02, 0, 0.2]], spread: [0.4, 0.08] });

const FOLDED: readonly [readonly [V3, V3], readonly [V3, V3]] = [[[-1, 0.12, -0.1], [0, 0, -1]], [[1, 0.12, -0.1], [0, 0, -1]]];

/** What every figure does in his own way: four mechanics, the one who refuels, the car controller, the extinguisher, two at the garage. */
const mechanic = (own: ReturnType<typeof standing>, work: ReturnType<typeof jobs>, bent: Float64Array) => ({ ...FUEL, ...own, ...work, low: bent });
const FUEL_LEGS: Legs = { hip: [0.0, 0.8, -0.1], feet: [[0.15, 0.24, 0, 0.12], [-0.17, -0.66, 0.55, 0.3]], spread: [0.15, 0.1] };
const FUEL = {
  /** A long lunge with both hands on the nozzle, one elbow out. */
  fuel: pose({ legs: FUEL_LEGS, lean: 0.57, curl: 0.42, twist: -0.18, look: [0.05, 0.4], left: [0.1, 1.05, 0.4], right: [-0.1, 1.0, 0.3], flare: [0.15, 0.85] }),
  /** Bent over the car, the left hand flat on it: hurry up. */
  pat: pose({
    legs: { hip: [0, 0.89, 0.03], feet: [[0.15, -0.03, 0, 0.1], [-0.14, -0.44, 0.5, 0.25]], spread: [0.1, 0.1] },
    lean: 0.9, curl: 0.5, twist: -0.3, look: [0.25, 0.4], left: [0.2, 0.95, 0.6], right: [-0.2, 0.95, 0.2], flare: [0.15, 1], closed: [0.04, 0.8], grasp: [[[-0.1, -0.12, 1], [0, -1, -0.1]], null],
  }),
};
const idle = (own: ReturnType<typeof standing>) => mechanic(own, jobs(KNEE, 0.6, 0), low(BENT, 1.2));

export const POSES = [
  mechanic(standing({ legs: onLeft(0.2), lean: 0.14, left: [0.12, 1.02, 0.3], right: [-0.14, 1, 0.24], look: [0, 0.1] }), jobs(KNEE, 0.9, 0.24), low(BENT, 1.22)),
  mechanic(
    standing({ legs: onRight(0.24, 0.1), lean: 0.06, curl: 0.16, left: [0.29, 1.0, -0.02], right: [-0.24, 0.8, 0.1], flare: [0.7, 0], closed: [0.7, 0.8], grasp: [[[-0.7, -0.5, 0.2], [-0.6, 0, -0.8]], null] }, [0.36, 1.92, 0.16]),
    jobs(kneeling(0.51, 0.02, 0.42, 0.24, 1.05), 0.88, 0.12), low(DEEP, 1.0),
  ),
  mechanic(standing({ legs: onRight(0.2, -0.08), lean: 0.2, left: [0.12, 1.02, 0.3], right: [-0.14, 1, 0.24], twist: 0.15 }, [0.27, 2.0, 0.05]), jobs(deepAtWork(), 0.9, 0.05), low(DEEP, 1.05)),
  mechanic(
    standing({ legs: onLeft(0.26, 0.16), lean: 0.08, curl: 0.2, left: [0.25, 0.78, 0.1], right: [-0.24, 0.8, 0.1], twist: -0.18, closed: [0.4, 0.8] }, [0.38, 1.94, 0.02]),
    jobs(kneeling(0.49, -0.02, 0.38, 0.22), 0.7, 0.12), low(BENT, 1.3),
  ),
  idle(standing({ legs: { hip: [0.03, 0.92, 0.02], feet: [[0.17, 0.16, 0, 0.15], [-0.18, -0.18, 0.3, 0.35]], spread: [0.15, 0.2] }, lean: 0.16, left: [0.12, 1.02, 0.3], right: [-0.14, 1, 0.24] })),
  idle(standing({ legs: { hip: [0, 0.92, 0], feet: [[0.2, 0.14, 0, 0.3], [-0.19, -0.14, 0.2, 0.4]], spread: [0.2, 0.25] }, lean: 0.12, left: [0.1, 1.2, 0.3], right: [-0.1, 1, 0.24] })),
  idle(standing({ legs: { hip: [-0.02, 0.925, -0.01], feet: [[0.25, 0.1, 0, 0.35], [-0.24, -0.08, 0.15, 0.35]], spread: [0.3, 0.3] }, lean: 0.16, curl: 0.2, twist: 0.2, left: [0.06, 1.1, 0.3], right: [-0.16, 0.98, 0.36], closed: [0.85, 0.85] })),
  idle(standing({ legs: onRight(0.23, 0.08), lean: 0.05, curl: 0.12, look: [-0.75, 0.1], twist: -0.15, flare: [0.45, 0.45], left: [0.1, 1.12, 0.27], right: [-0.05, 1.225, 0.3], closed: [0.3, 0.85], grasp: [[[-0.5, 0, 0.85], [0, 1, -0.1]], [[0.75, -0.35, 0.55], [0.3, -0.8, 0]]] })),
  idle(standing({ legs: onLeft(0.27, 0.12), lean: 0.03, curl: 0.15, twist: 0.1, left: [-0.13, 1.2, 0.235], right: [0.13, 1.17, 0.27], flare: [0.12, 0.12], closed: [0.3, 0.3], grasp: FOLDED })),
] as const;
export type PoseName = keyof (typeof POSES)[0];

/** Not on the knee, but low over both feet, one far behind. */
function deepAtWork(): Legs {
  return { hip: [0.02, 0.56, -0.12], feet: [[0.2, 0.34, 0, 0.25], [-0.19, -0.4, 0.95, 0.12]], spread: [0.35, 0.12] };
}

/** Size, build, clothes and helmet of each, in the same order. */
export const PEOPLE: readonly Person[] = [
  { kit: 0, large: 1, broad: 1.02, helmet: 'peak', shell: 1 },
  { kit: 0, large: 1.035, broad: 0.97, helmet: 'full', shell: 0 },
  { kit: 0, large: 0.965, broad: 1.07, helmet: 'full', shell: 0, tint: 0xb8d0d4 },
  { kit: 0, large: 1.02, broad: 1, helmet: 'peak', shell: 1, tint: 0xa8b4b8 },
  { kit: 0, large: 1.01, broad: 1.03, helmet: 'full', shell: 0, vest: true },
  { kit: 1, large: 1.0, broad: 1, helmet: 'full', shell: 0 },
  { kit: 2, large: 0.98, broad: 1.06, helmet: 'full', shell: 0 },
  { kit: 3, large: 0.975, broad: 0.98, helmet: 'headset', shell: 0 },
  { kit: 3, large: 1.04, broad: 1.06, helmet: 'headset', shell: 0 },
];

/** Where a tool or wheel can be. */
export type GunAt = 'carry' | 'near' | 'nut' | 'ground';
export type WheelAt = 'car' | 'held' | 'flat';
export type NozzleAt = 'carry' | 'near' | 'port';
/** The board of the car controller: upright, or down before the nose of the car. */
export type BoardAt = 'up' | 'stop';
/** What a hand holds; `pose`: nothing, it is where the pose says. */
export type Grip = 'pose' | 'gun' | 'old' | 'new' | 'nozzle' | 'board';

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
  board: BoardAt;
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
 * Along the car, against the wheel's place: while they wait, and at work. In the order: front and
 * rear on the side of the garages, then on the side of the lane.
 */
const WAIT_Z = [0.1, -0.05, 0.72, 0.25];
const WORK_Z = [0.03, -0.04, 0.1, 0.05];
/** When the hand lets go of the gun on the ground, and when it has it again, from the beginning of the change. */
export const GUN_FREE = 0.36;
export const GUN_TAKEN = 0.62;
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
const STEP_BACK = 0.7;

/**
 * Where the two at the front stand with a hand up: clear of the car, but where even an upright phone shows them to the
 * player who does not turn. `wait`: seconds they stay at the wheel with it before. The others go back to where they waited.
 */
const BACK: readonly ({ x: number; z: number; wait: number } | undefined)[] = [{ x: -2.3, z: 0.15, wait: 0.1 }, { x: 1.8, z: -0.95, wait: 0.1 }];

export function mechanicKeys(corner: number, plan: StopPlan): Key[] {
  const { axle, side } = CORNERS[corner]!;
  const w = plan.wheels[corner]!;
  const base = facing(side);
  const waiting = { x: side * WAIT_X, z: axle.z + WAIT_Z[seat(corner)]!, yaw: base };
  const aim = side * Math.atan2(-WORK_Z[seat(corner)]!, WORK_X - axle.x);
  const working = { x: side * WORK_X, z: axle.z + WORK_Z[seat(corner)]!, yaw: base + aim };
  const { keys, add } = track({ t: 0, ...waiting, pose: 'stand', left: corner % 2 ? 'pose' : 'gun', right: 'gun', gun: 'carry', old: 'car', new: 'flat', nozzle: 'carry', board: 'up', rub: 0 });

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
  add(w.off.from + GUN_FREE, { gun: 'ground', pose: 'drop' });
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
  add(w.on.from + GUN_TAKEN, { right: 'gun', pose: 'drop' });
  add(w.on.to, { gun: 'near', pose: 'kneel' });
  add(w.tighten.from, { gun: 'nut' });
  add(w.tighten.to);
  add(w.tighten.to + 0.22, { gun: 'near' });
  const ready = plan.hands[corner]!;
  if (ready.from - w.tighten.to > 0.75) {
    const fitted = w.tighten.to + 0.7;
    add(fitted, { gun: 'carry', left: 'pose', pose: 'rest' });
    work(fitted, ready.from, [{ pose: 'polish', rub: -1 }, { pose: 'rest', rub: 0 }]);
  }
  // Up from the knee with a hand in the air, the gun in the other one; then back, out of the way of the car.
  add(ready.from, { rub: 0 });
  add(ready.to, { gun: 'carry', left: 'pose', pose: 'signal' });
  const back = BACK[corner] ?? { ...waiting, wait: 0 };
  add(ready.to + back.wait);
  add(ready.to + back.wait + STEP_BACK * Math.max(1, Math.hypot(back.x - working.x, back.z - working.z) / 1.05), { x: back.x, z: back.z });
  add(plan.done + 1);
  return keys;
}

/*
 * The fuel man, beside the door of the car. Written as if the garages were on the left of the car (-x); `crew.ts`
 * turns him over if they are not. What he does once all is done follows from the round.
 */
export const FUEL_WAIT = { x: -1.86, z: 0.05, yaw: Math.PI / 2 };
const FUEL_WORK = { x: -1.445, z: 0.06, yaw: Math.PI / 2 + 0.05 };
/** Where he pats the car: he stands beside the windscreen, and his palm meets the edge of the roof. */
export const FUEL_PAT = { x: -1.215, z: -0.36, yaw: Math.PI / 2 };
export const PAT_POINT = { x: -0.34, y: 0.82, z: -0.58 };

export function fuelKeys(plan: StopPlan): Key[] {
  const { fuel, done } = plan;
  const { keys, add } = track({ t: 0, ...FUEL_WAIT, pose: 'stand', left: 'nozzle', right: 'nozzle', gun: 'carry', old: 'car', new: 'flat', nozzle: 'carry', board: 'up', rub: 0 });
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

/**
 * The car controller, before the car on the side of the lane, where the player sees him. His board is down before the
 * nose while the car stands. When it goes up, only the round knows; then he steps back, clear of the way out.
 */
const CONTROL_WAIT = { x: TRACK * 2.05, z: -3.2, yaw: TRACK * -0.75 };
const CONTROL_STOP = { x: TRACK * 1.45, z: -3.05, yaw: TRACK * -1.15 };
export const CONTROL_OUT = { x: TRACK * 2.75, z: -3.3, yaw: TRACK * -1.1 };
export function controlKeys({ done }: StopPlan): Key[] {
  const { keys, add } = track({ t: 0, ...CONTROL_WAIT, pose: 'stand', left: 'board', right: 'board', gun: 'carry', old: 'car', new: 'flat', nozzle: 'carry', board: 'up', rub: 0 });
  add(0.15);
  add(0.85, { ...CONTROL_STOP });
  add(1.35, { board: 'stop' });
  add(done);
  return keys;
}

/** Those who keep their place: with the extinguisher, with a clipboard, and with folded arms. */
export const WATCHERS = [
  { x: GARAGE * 3.3, z: -0.55, yaw: GARAGE * -1.3 },
  { x: GARAGE * 4.1, z: -1.1, yaw: GARAGE * -0.6 },
  { x: GARAGE * 4.25, z: -1.95, yaw: GARAGE * -1.15 },
] as const;
