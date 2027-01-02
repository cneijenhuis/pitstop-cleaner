import { onShape } from '../cars/current.ts';
import { fitOf, wider } from '../cars/fit.ts';
import { LMP2 } from '../cars/lmp2.ts';
import type { Fit } from '../cars/fit.ts';
import type { Span, StopPlan } from '../round/stop-plan.ts';
import { CHANNELS, CLOSED, CURL, FLARE, GRASP, HAND, HIP, LEAN, LOOK, SIDE, SPREAD, STEP, STEP_SIZE, TWIST } from './crew-body.ts';
import type { Person } from './crew-shape.ts';
import { near, planWalk } from './crew-walk.ts';
import type { Spot, Walk } from './crew-walk.ts';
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
function jobs(legs: Legs, lean: number, turn: number) {
  const at = (o: Omit<Shape, 'legs' | 'lean'> & { more?: number }): Float64Array => pose({ legs, curl: 0.42, ...o, lean: lean + (o.more ?? 0), twist: turn + (o.twist ?? 0) });
  return {
    /** Leaning in, both hands at the wheel or at the gun. */
    kneel: at({ look: [0, 0.42], left: [0.26, 0.62, 0.5], right: [-0.16, 0.45, 0.6], flare: [0.15, 0.25] }),
    /** Thrown back from the nut, with a look at the gun. */
    puzzled: at({ more: -0.42, look: [-0.1, 0.72], side: -0.28, left: [0.26, 0.62, 0.5], right: [-0.16, 0.45, 0.6], flare: [0.15, 0.25] }),
    /** Sitting back, one arm on the knee. */
    rest: at({ more: -0.28, look: [0.05, 0.2], left: [0.17, 0.64, 0.38], right: [-0.16, 0.6, 0.34], closed: [0.35, 0.5], grasp: [[[-0.2, -0.45, 0.8], [0, -1, -0.2]], null] }),
  };
}

const BENT: Legs = { hip: [0, 0.74, -0.12], feet: [[0.27, 0.0, 0, 0.35], [-0.22, -0.16, 0.12, 0.3]], spread: [0.45, 0.4] };
const DEEP: Legs = { hip: [0.02, 0.64, -0.07], feet: [[0.24, 0.12, 0, 0.35], [-0.2, -0.42, 0.75, 0.15]], spread: [0.5, 0.15] };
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

const AKIMBO: readonly [readonly [V3, V3], null] = [[[-0.7, -0.5, 0.2], [-0.6, 0, -0.8]], null];
/** The other way in which somebody waits, his weight on the other leg. */
const ease = (o: Omit<Shape, 'lean'> & { lean?: number }) => pose({ lean: 0.07, curl: 0.12, look: [0, 0.06], ...o });

/** Stances for walking, and for handling wheels; feet and hips of the walks come from `crew-walk.ts`. */
const UPRIGHT: Legs = { hip: [0, 0.93, 0], feet: [[0.11, 0.06, 0, 0.12], [-0.11, -0.05, 0, 0.12]], spread: [0.1, 0.1] };
const WAYS = {
  /** With the gun in the right hand, or with nothing. */
  stroll: pose({ legs: UPRIGHT, lean: 0.1, curl: 0.06, look: [0, 0.12], left: [0.25, 0.84, 0.08], right: [-0.25, 0.84, 0.08], flare: [0.1, 0.1], closed: [0.4, 0.4] }),
  /** At a jog, forearms up. */
  jog: pose({ legs: UPRIGHT, lean: 0.12, curl: 0.06, look: [0, 0.1], left: [0.24, 1.06, 0.2], right: [-0.24, 1.06, 0.2], flare: [0.25, 0.25], closed: [0.7, 0.7] }),
  /** With a wheel against the belly: leaning back against its weight, elbows bent. */
  haul: pose({ legs: { ...UPRIGHT, hip: [0, 0.905, 0.03], spread: [0.28, 0.28] }, lean: -0.1, curl: -0.04, look: [0, 0.24], left: [0.3, 0.9, 0.36], right: [-0.3, 0.9, 0.36], flare: [0.42, 0.42] }),
  /** Bent over a wheel that stands before him, both hands on top of it. */
  lean: pose({ legs: { hip: [0.02, 0.86, -0.14], feet: [[0.2, 0.16, 0, 0.25], [-0.19, -0.2, 0.15, 0.3]], spread: [0.25, 0.25] }, lean: 0.72, curl: 0.5, look: [0.1, -0.05], left: [0.14, 0.72, 0.5], right: [-0.14, 0.72, 0.5], flare: [0.3, 0.3] }),
  /** Low over both feet with a wheel before the hub. */
  mount: pose({ legs: { hip: [0, 0.6, -0.16], feet: [[0.24, 0.2, 0, 0.3], [-0.2, -0.26, 0.55, 0.2]], spread: [0.5, 0.3] }, lean: 0.78, curl: 0.5, look: [0, 0.35], left: [0.3, 0.45, 0.6], right: [-0.3, 0.45, 0.6], flare: [0.2, 0.2] }),
  /** Crouching beside a wheel with a hand on top of it. */
  crouch: pose({ legs: { hip: [0, 0.64, -0.12], feet: [[0.22, 0.16, 0, 0.3], [-0.2, -0.14, 0.45, 0.25]], spread: [0.42, 0.4] }, lean: 0.62, curl: 0.45, look: [0.05, 0.3], left: [0.12, 0.7, 0.56], right: [-0.34, 0.5, 0.2], flare: [0.2, 0.3] }),
};

/** What every figure does in his own way: four mechanics, the one who refuels, the car controller, the extinguisher, two at the garage. */
const mechanic = (own: ReturnType<typeof standing>, work: ReturnType<typeof jobs>, bent: Float64Array, ease = own.stand) => ({ ...FUEL, ...WAYS, ...own, ...work, low: bent, ease });
const FUEL_LEGS: Legs = { hip: [0.0, 0.8, -0.1], feet: [[0.15, 0.24, 0, 0.12], [-0.17, -0.66, 0.55, 0.3]], spread: [0.15, 0.1] };
const FUEL = {
  /** A long lunge with both hands on the nozzle, one elbow out. */
  fuel: pose({ legs: FUEL_LEGS, lean: 0.57, curl: 0.42, twist: -0.18, look: [0.05, 0.4], left: [0.1, 1.05, 0.4], right: [-0.1, 1.0, 0.3], flare: [0.15, 0.85] }),
  /** Bent over the car, the left hand out over it: off you get. */
  pat: pose({
    legs: { hip: [0, 0.89, 0.03], feet: [[0.15, -0.03, 0, 0.1], [-0.14, -0.44, 0.5, 0.25]], spread: [0.1, 0.1] },
    lean: 0.9, curl: 0.5, twist: -0.3, look: [0.25, 0.4], left: [0.2, 0.95, 0.6], right: [-0.2, 0.95, 0.2], flare: [0.15, 1], closed: [0.04, 0.8], grasp: [[[-0.1, -0.12, 1], [0, -1, -0.1]], null],
  }),
};
const idle = (own: ReturnType<typeof standing>) => mechanic(own, jobs(KNEE, 0.6, 0), low(BENT, 1.2));

export const POSES = [
  mechanic(standing({ legs: onLeft(0.2), lean: 0.14, left: [0.12, 1.02, 0.3], right: [-0.14, 1, 0.24], look: [0, 0.1] }), jobs(KNEE, 0.9, 0.24), low(BENT, 1.22), ease({ legs: onRight(0.26, 0.12), side: 0.05, left: [0.29, 1.0, -0.02], right: [-0.2, 0.92, 0.14], flare: [0.7, 0.2], closed: [0.7, 0.8], grasp: AKIMBO })),
  mechanic(
    standing({ legs: onRight(0.24, 0.1), lean: 0.06, curl: 0.16, left: [0.29, 1.0, -0.02], right: [-0.24, 0.8, 0.1], flare: [0.7, 0], closed: [0.7, 0.8], grasp: [[[-0.7, -0.5, 0.2], [-0.6, 0, -0.8]], null] }, [0.36, 1.92, 0.16]),
    jobs(kneeling(0.51, 0.02, 0.42, 0.24, 1.05), 0.88, 0.12), low(DEEP, 1.12),
    ease({ legs: onLeft(0.22, 0.1), curl: 0.18, left: [-0.12, 1.19, 0.25], right: [0.12, 1.16, 0.28], flare: [0.12, 0.12], closed: [0.3, 0.3], grasp: FOLDED }),
  ),
  mechanic(standing({ legs: onRight(0.2, -0.08), lean: 0.2, left: [0.12, 1.02, 0.3], right: [-0.14, 1, 0.24], twist: 0.15 }, [0.27, 2.0, 0.05]), jobs(deepAtWork(), 0.9, 0.05), low(DEEP, 1.05), ease({ legs: onLeft(0.24, 0.14), lean: 0.04, left: [0.25, 0.8, 0.08], right: [-0.2, 0.92, 0.14], flare: [0.2, 0.2], closed: [0.35, 0.8] })),
  mechanic(
    standing({ legs: onLeft(0.26, 0.16), lean: 0.08, curl: 0.2, left: [0.25, 0.78, 0.1], right: [-0.24, 0.8, 0.1], twist: -0.18, closed: [0.4, 0.8] }, [0.38, 1.94, 0.02]),
    jobs(kneeling(0.49, -0.02, 0.38, 0.22), 0.7, 0.12), low(BENT, 1.3),
    ease({ legs: onRight(0.2, 0.06), left: [0.29, 1.0, -0.02], right: [-0.29, 1.0, -0.02], flare: [0.7, 0.7], closed: [0.7, 0.7], grasp: [AKIMBO[0], [[0.7, -0.5, 0.2], [0.6, 0, -0.8]]] }),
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

/** Where a tool can be; `back`: taken off the nut to look at it. */
export type GunAt = 'carry' | 'side' | 'back' | 'near' | 'nut';
/**
 * Where the wheel is that somebody has to do with: on the car, just before the hub, pulled off it onto the ground,
 * against the belly, or on the ground where the plan has a place for it, standing or lying.
 */
export type WheelAt = 'car' | 'hub' | 'out' | 'belly' | 'stood' | 'flat';
export type NozzleAt = 'carry' | 'near' | 'port';
/** The board of the car controller: down before the nose of the car, upright and high, or swung away from there. */
export type BoardAt = 'stop' | 'high' | 'up';
/** What a hand holds; `tyre`: the sides of a wheel, `top`: its tread, from above; `rim`: its spokes; `pose`: nothing, it is where the pose says. */
export type Grip = 'pose' | 'gun' | 'tyre' | 'top' | 'rim' | 'nozzle' | 'board';

export interface Key extends Spot {
  t: number;
  pose: PoseName;
  left: Grip;
  right: Grip;
  gun: GunAt;
  /** The wheel in hand, 0 to 3 the old ones, 4 to 7 the new ones, or -1; and where it is. */
  tyre: number;
  at: WheelAt;
  nozzle: NozzleAt;
  board: BoardAt;
  /** How he gets here from the key before, if that is more than a step, and his stance on the way. */
  walk: Walk | null;
  gait: PoseName;
}
const IDLE: Omit<Key, 'x' | 'z' | 'yaw'> = { t: 0, pose: 'stand', left: 'pose', right: 'pose', gun: 'carry', tyre: -1, at: 'car', nozzle: 'carry', board: 'stop', walk: null, gait: 'stroll' };

type Change = Partial<Omit<Key, 't' | 'walk'>>;
type Via = readonly (readonly [number, number])[];

/** Both feet of a figure in a pose at a place. */
function feetOf(figure: number, name: PoseName, { x, z, yaw }: Spot): readonly [Spot, Spot] {
  const p = POSES[figure]![name];
  const { large } = PEOPLE[figure]!;
  const foot = (side: 0 | 1): Spot => {
    const f = STEP + side * STEP_SIZE;
    const [dx, dz] = [large * p[f]!, large * p[f + 2]!];
    return { x: x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z: z - dx * Math.sin(yaw) + dz * Math.cos(yaw), yaw: yaw + (side ? -1 : 1) * p[f + 4]! };
  };
  return [foot(0), foot(1)];
}

/** Collects keys, each of which only names what is new against the one before. */
function track(figure: number, first: Partial<Key> & Spot) {
  const keys: Key[] = [{ ...IDLE, ...first }];
  const add = (t: number, change: Change = {}, walk: Walk | null = null) => {
    const last = keys.at(-1)!;
    const next = { ...last, ...change, t, walk };
    // Turning goes the short way round.
    next.yaw = near(next.yaw, last.yaw);
    keys.push(next);
  };
  /** Goes there from where he is, through some points; `sideways`: without turning away from what he faces; `long`: at a jog, with such steps. */
  const go = (t: number, change: Change & Spot, via: Via = [], sideways = false, long = 0) => {
    const last = keys.at(-1)!;
    add(t, change, planWalk(last, change, via, t - last.t, [feetOf(figure, last.pose, last), feetOf(figure, change.pose ?? last.pose, change)], sideways, long));
  };
  return { keys, add, go };
}

/*
 * How the car there differs from the LMP2, for which the places below were found: so much is each of them further out,
 * further towards an end or higher (see `cars/fit.ts`). The axles are taken from the car itself.
 */
let fit: Fit;
/**
 * The GT3 is 0.4 m shorter between its axles, so that the rear pair and the fuel man come into each other's way. Its
 * crew has places of its own (m), all zero for the other classes: how far the rear pair keeps back with the wheels on
 * the ground (`stood`, `fourth` for the second wheel it puts there, `laid`, `flat`), out to the side (`side`) and on its
 * ways past the fuel man (`past`, `home`, `fetch`); how far out its gun mechanic kneels (`kneel`) and waits beside a
 * rolled wheel (`beside`); and where the fuel man stands and how far he turns (`fuel`). The paths of the rear pair and
 * the fuel man were found together, by counting every wheel in a body and every limb in another over several lengths of
 * stop and seeds (the lists in `play.test.ts`): change one and count them all again.
 */
const NONE = {
  stood: 0, fourth: 0, laid: 0, flat: 0, side: 0, past: 0, home: 0, fetch: 0, kneel: 0, beside: 0.74, fuel: { x: 0, z: 0, yaw: 0 },
  /** Where the new wheels stand at the rear, how early its carrier lifts the first one and where he stands for it. */
  spare: { x: 0, z: 0 }, lift: 1.1, reach: 0.66, mount: { x: 0, z: 0 },
  /** His way to the hub with the second one: its first two turns, moved. */
  turns: { x: 0, z: 0, then: 0 },
  /** The front carrier: how much further out he goes back with the old wheel, and his steps with the new one (m). */
  wide: 0, step: 0.8,
};
const GT3_PLACES: typeof NONE = {
  stood: 0, fourth: 0.15, laid: 0, flat: 0.5, side: -0.35, past: 0.7, home: -0.05, fetch: -0.45, kneel: 0.02, beside: 1.17, fuel: { x: 0.5, z: -0.22, yaw: 0.49 },
  spare: { x: -0.15, z: -0.15 }, lift: 1.14, reach: 1.06, mount: { x: -0.16, z: -0.5 },
  turns: { x: 0.5, z: 0.1, then: -0.75 },
  wide: 0.3, step: 0.65,
};
/** The Hypercar's rear old wheel is stood a little further along, out of the way of its gun mechanic's raised arm. */
const HYPER_PLACES: typeof NONE = { ...NONE, stood: -0.07 };
let own = NONE;
/** A place beside the car. */
const out = (x: number) => wider(x, fit.wide);
/** Distance of somebody at work from the middle of the car. */
let WORK_X: number;
/** Wheels are this far in front of whoever puts them on the ground or picks them up. */
export const REACH = 0.7;
/** Seconds a crew member takes to step up to the car. */
const STEP_UP = 0.8;
/** The nose of the car, or its tail, and the middle of the way round it. */
let END: number;
let ROUND: number;

/*
 * The pairs. Both are planned as if they worked at the front of the car: the rear one is the same turned over, back to
 * front and left to right. `z0`: the axle.
 */
export const GUNNERS = [0, 2] as const;
export const isRear = (figure: number): boolean => figure === 2 || figure === 3;
/** The axle of a corner along the car, as if it was at the front. */
export const axleZ = (corner: number): number => -Math.abs(CORNERS[corner]!.axle.z);

/** Places of a wheel on the ground: standing and lying, with the heading of whoever is before it. */
export interface Places {
  stood: Spot;
  flat: Spot;
}
export function places(tyre: number): Places {
  const corner = tyre % 4;
  const { side } = CORNERS[corner]!;
  const z0 = axleZ(corner);
  const base = facing(side);
  const garage = side === GARAGE;
  const rear = corner >= 2;
  const [stood, laid, flat, out2] = rear ? [corner === 3 ? own.fourth : own.stood, own.laid, own.flat, own.side] : [0, 0, 0, 0];
  const none = { x: 0, z: 0, yaw: 0 };
  if (tyre < 4) {
    // Rolled towards the middle of the car, out of the way round it; later on laid down with the back to the car.
    return { stood: { x: out(side * (1.4 + out2)), z: z0 + 0.78 - stood, yaw: base }, flat: { x: out(GARAGE * 2.88), z: z0 + (garage ? 0.28 : -0.45) - laid, yaw: -facing(GARAGE) } };
  }
  return garage ? { stood: { x: out(GARAGE * 2.64) + (rear ? GARAGE * own.spare.x : 0), z: z0 + 0.2 + (rear ? own.spare.z : 0), yaw: base }, flat: none } : { stood: none, flat: { x: out(GARAGE * 2.88), z: z0 - 0.45 - flat, yaw: -facing(GARAGE) } };
}
/** Where one stands to handle a wheel on the ground. */
const before = ({ x, z, yaw }: Spot, reach = REACH): Spot => ({ x: x - Math.sin(yaw) * reach, z: z - Math.cos(yaw) * reach, yaw });

/** Where the gun mechanics stand with a hand up: clear of the car, the first one where even an upright phone shows him. */
const RAISED: [{ x: number; z: number }, { x: number; z: number }] = [{ x: 0, z: 0.1 }, { x: 0, z: -1.75 }];

/**
 * The air hoses hang from the booms, far enough beside the car that the front one is at the edge of what the player sees,
 * and lie on the ground close to the car where the gun mechanic has gone round it.
 */
export const AIR_TOP = { x: 0, y: 2.78, z: -0.75 };
/**
 * The front one hangs this much further out and back: it came down into the way onto the hood, past the player's
 * face. (Neither of the two alone: further back only, a camera of the replay is in it.)
 */
export const AIR_OUT = 0.3;
export const AIR_BACK = 0.3;
/** On the side of the garages, along the car past the hub; and round to the other side, and past the hub there. */
export const airWays = (z0: number): readonly [Via, Via] => [
  [[out(1.13), END + 0.03], [out(1.07), z0 - 0.35], [out(1.06), z0 + 0.1], [out(1.14), z0 + 0.5]],
  [[out(1.13), END + 0.03], [out(1.05), END - 0.12], [out(-1.05), END - 0.12], [out(-1.24), END + 0.08], [out(-1.16), z0 - 0.4], [out(-1.06), z0 - 0.1], [out(-1.06), z0 + 0.1], [out(-1.14), z0 + 0.5]],
];

/** Somebody waits between two moments, and stands as in the beginning at the end: his weight goes from one leg to the other now and then, and his arms with it. */
function wait(figure: number, add: (t: number, change?: Change) => void, from: number, to: number): void {
  let t = from;
  for (let k = 0; ; k++) {
    // Never as long as the time before, nor as anybody else.
    const hold = 3.4 + 1.5 * Math.sin(2.3 * k + 1.9 * figure);
    if (t + hold + 1.8 > to) break;
    add(t + hold);
    add(t += hold + 0.8, { pose: k % 2 ? 'stand' : 'ease' });
  }
  if (t === from) return;
  add(to - 0.8);
  add(to, { pose: 'stand' });
}

export function gunnerKeys(which: 0 | 1, plan: StopPlan): Key[] {
  const pair = plan.pairs[which];
  const figure = GUNNERS[which];
  const z0 = axleZ(pair.first);
  const { keys, add, go } = track(figure, { x: out(GARAGE * 1.98), z: z0 - 0.88, yaw: facing(GARAGE) + 0.15, right: 'gun' });

  const wheel = (corner: number) => {
    const { side } = CORNERS[corner]!;
    const w = plan.wheels[corner]!;
    const work: Spot = { x: side * (WORK_X + (which === 1 ? own.kneel : 0)), z: z0 + 0.03, yaw: facing(side) };
    const beside: Spot = before(places(corner).stood, which === 1 ? own.beside : 0.74);
    /** The gun on the nut; if it does not catch he takes it well back, shakes it with a look at it, and rams it on again. */
    const burst = (slip: Span | null, { from, to }: Span) => {
      if (slip) {
        add(slip.from, { gun: 'nut' });
        add(slip.to);
        const wait = from - slip.to;
        add(slip.to + Math.min(0.24, 0.5 * wait), { gun: 'back', pose: 'puzzled' });
        if (wait > 0.45) add(from - 0.18);
      }
      add(from, { gun: 'nut', pose: 'kneel' });
      add(to);
    };
    burst(w.slips.loosen, w.loosen);
    // The gun goes to his side, the free hand onto the wheel; it comes off and is rolled aside.
    add(w.off.from + 0.34, { gun: 'side', left: 'rim', tyre: corner, at: 'car' });
    add(w.free);
    add(w.off.to, { ...work, x: side * (WORK_X + 0.23), at: 'out', pose: 'crouch', left: 'top' });
    go(w.aside, { ...beside, at: 'stood', gait: 'crouch' }, [], true);
    const nut = (w.slips.tighten ?? w.tighten).from;
    add(nut - 0.64);
    go(nut - 0.08, { ...work, pose: 'kneel', left: 'gun', gun: 'near', tyre: -1, gait: 'crouch' }, [], true);
    burst(w.slips.tighten, w.tighten);
  };

  const first = plan.wheels[pair.first]!;
  const lane = plan.wheels[pair.second]!;
  const begin = (first.slips.loosen ?? first.loosen).from - 0.12;
  add(Math.max(0.05, begin - STEP_UP));
  add(begin, { x: GARAGE * WORK_X, z: z0 + 0.03, yaw: facing(GARAGE), pose: 'kneel', left: 'gun', gun: 'near' });
  wheel(pair.first);
  // Up at once, and round the car with the gun, to the other side. If the second new wheel comes late he stays at his
  // first one until shortly before, rather than stand about over there.
  const stays = pair.round.from - 0.6;
  if (stays > plan.wheels[pair.first]!.tighten.to + 1) add(stays);
  add(pair.round.from, { gun: 'side', left: 'pose', pose: 'rest' });
  go(pair.round.to, { x: TRACK * WORK_X, z: z0 + 0.03, yaw: facing(TRACK), pose: 'kneel', left: 'gun', gun: 'near', gait: 'jog' }, [[out(1.84), z0 - 0.62], [out(1.7), END - 0.18], [out(0.75), ROUND], [out(-0.7), ROUND], [out(-1.35), END - 0.3], [out(-1.62), z0 - 0.6]], false, 0.95);
  wheel(pair.second);
  // Up from the knee with a hand in the air, the gun in the other one; then back, once the carrier has passed behind him.
  add(pair.hand.from, { gun: 'near' });
  add(pair.hand.to, { gun: 'carry', left: 'pose', pose: 'signal' });
  const free = Math.max(pair.hand.to + 0.1, lane.lifted.to + 1.35);
  add(free);
  go(free + 1.2, { ...RAISED[which], yaw: facing(TRACK), gait: 'signal' }, [], true);
  if (pair.rest) {
    const { lower, raise } = pair.rest;
    add(Math.max(lower.from, free + 1.25));
    add(lower.to, { pose: 'stand' });
    wait(figure, add, lower.to, raise.from);
    add(raise.from);
    add(raise.to, { pose: 'signal' });
  }
  add(plan.done + 1e4);
  return keys;
}

export function carrierKeys(which: 0 | 1, plan: StopPlan): Key[] {
  const pair = plan.pairs[which];
  const z0 = axleZ(pair.first);
  const [garage, lane] = [plan.wheels[pair.first]!, plan.wheels[pair.second]!];
  const ready = places(pair.first + 4).stood;
  const [past, home, fetch] = which === 1 ? [own.past, own.home, own.fetch] : [0, 0, 0];
  const rear = which === 1 ? own : NONE;
  const front = which === 0 ? own : NONE;
  const { keys, add, go } = track(GUNNERS[which] + 1, { ...before(ready, 0.52), pose: 'lean', left: 'top', right: 'top', tyre: pair.first + 4, at: 'stood' });
  const both = { left: 'tyre', right: 'tyre' } as const;
  const none = { left: 'pose', right: 'pose' } as const;

  /** The wheel in his hands goes onto the hub, and he goes round behind the gun mechanic for the old one. */
  const mount = (corner: number, via: Via, long = 0) => {
    const { side } = CORNERS[corner]!;
    const w = plan.wheels[corner]!;
    go(w.on.from, { x: side * (WORK_X - 0.1 + rear.mount.x), z: z0 + rear.mount.z, yaw: facing(side), pose: 'mount', at: 'hub', gait: 'haul' }, via, false, long);
    add(w.seated, { at: 'car' });
    add(w.seated + 0.24, { ...none, pose: 'mount' });
    go(w.lifted.from, { ...before(places(corner).stood, rear.reach), pose: 'low', ...both, tyre: corner, at: 'stood', gait: 'jog' }, [[out(side * 2.1), z0 - 0.42], [out(side * 2.65), z0 - 0.3], [out(side * 2.85), z0 + 0.25 - past], [out(side * 2.65), z0 + 0.8 - past]], true, 0.55);
    add(w.lifted.to, { pose: 'haul', at: 'belly' });
  };

  add(garage.on.from - 1.95);
  add(garage.on.from - rear.lift, { ...both, pose: 'haul', at: 'belly' });
  // Past the arm of the gun mechanic, who still has a hand on the old one.
  mount(pair.first, [[out(GARAGE * 2.35), z0 - 0.3 + fetch]]);
  // He turns round with it on the side away from the gun mechanic.
  const old = before(places(pair.first).flat);
  go(garage.laid - 0.4, { ...old, yaw: old.yaw - 0.05, pose: 'haul', gait: 'haul' }, [], true);
  add(garage.laid, { pose: 'low', at: 'flat' });
  add(garage.laid + 0.1, { ...none });
  const next = places(pair.second + 4).flat;
  const spot = before(next);
  const { pick, back } = pair;
  // With the second wheel to come late he waits, and at the front goes to fetch it further out, past the gun mechanic,
  // who is still at the first one; at the rear there is no time for the longer way, and no need.
  const waits = pair.bring.from - pick.to > 0.05;
  const wide = waits && which === 0;
  go(pick.from, { ...spot, pose: 'low' }, [[out(GARAGE * (wide ? 2.6 : 2.32)), z0 - (wide ? 0.4 : 0.08)]], true);
  Object.assign(keys.at(-1)!, both, { tyre: pair.second + 4, at: 'flat' });
  add(pick.to, { pose: 'haul', at: 'belly' });
  // Ready beside the box until it is time, a step back from the gun mechanic, and in again once that one has gone.
  if (waits) {
    go(pick.to + 1, { x: spot.x + GARAGE * 0.6, z: spot.z - 0.3, yaw: spot.yaw, pose: 'haul', gait: 'haul' }, [], true);
    add(pair.bring.from - 1);
    go(pair.bring.from, { ...spot, pose: 'haul', gait: 'haul' }, [], true);
  }
  mount(pair.second, [[out(1.85) + rear.turns.x, z0 - 1.05 + rear.turns.z], [out(1.55) + rear.turns.then, END - 0.3], [out(0.7), ROUND], [out(-0.7), ROUND], [out(-1.5), END - 0.36], [out(-1.95), z0 - 0.5]], front.step);
  go(back.to, { ...before(places(pair.second).flat), pose: 'haul', gait: 'haul' }, [[out(TRACK * (2.62 + front.wide)), z0 + 0.72 - home], [out(TRACK * 2.78), z0 + 0.2 - home], [out(TRACK * 2.6), z0 - 0.35], [out(-1.5), END - 0.36], [out(-0.7), ROUND], [out(0.7), ROUND], [out(1.5), END - 0.33]], false, 0.8);
  add(lane.laid, { pose: 'low', at: 'flat' });
  add(lane.laid + 0.12, { ...none });
  // And turns round to the car, and waits.
  const last = keys.at(-1)!;
  const stands = lane.laid + 0.9;
  go(stands, { x: last.x, z: last.z + 0.1, yaw: facing(GARAGE) + 0.3, pose: 'stand' }, [], true);
  wait(GUNNERS[which] + 1, add, stands, plan.done);
  add(plan.done + 1e4);
  return keys;
}

/*
 * The fuel man, beside the door of the car. Written as if the garages were on the left of the car (-x); `crew.ts`
 * turns him over if they are not. What he does once all is done follows from the round.
 */
export const FUEL_WAIT = { x: 0, z: 0, yaw: Math.PI / 2 };
const FUEL_WORK = { x: 0, z: 0, yaw: Math.PI / 2 + 0.05 };
/**
 * How he waves the player off: he stands beside the windscreen and reaches over the edge of the roof, in the air, so
 * that hand and forearm come into the picture from the side. `PAT_POINT` is where the hand is flicked back to,
 * towards himself, and `PAT_IN` how far from there it reaches out over the car.
 */
export const FUEL_PAT = { x: 0, z: 0, yaw: Math.PI / 2 };
export const PAT_POINT = { x: 0, y: 0, z: 0 };
/** The same on a screen that is wider than high, which sees less above the car and more beside it. */
export const PAT_WIDE = { x: 0, y: 0, z: 0 };
export const PAT_IN = { x: 0, y: 0, z: 0 };
/** How much higher the hand beckons once he is frantic, where its fast turns would else take it into the car (m). */
export const PAT_HIGH = { y: 0, wide: 0 };

export function fuelKeys(plan: StopPlan): Key[] {
  const { fuel, done } = plan;
  const { keys, add } = track(4, { ...FUEL_WAIT, left: 'nozzle', right: 'nozzle' });
  const arrive = fuel.from - 0.3;
  add(arrive - 0.9);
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
 * The car controller, before the car on the side of the lane, where the player sees him. He points down at the ground
 * before its nose from the moment the car comes. Whenever one of the front pair goes round the nose he steps back with
 * his board, to let them pass. When it goes up, only the round knows; then he steps away, clear of the way out.
 */
/** Where the car controller holds the board while the car comes in and the player looks after it, and closer to its nose once it stands. */
const CONTROL_WAIT = { x: TRACK * 0.78, z: 0, yaw: TRACK * -0.78 };
export const CONTROL_STOP = { x: 0, z: 0, yaw: TRACK * -0.78 };
const MAKES_ROOM = { x: 0, z: 0, yaw: TRACK * -0.78 };
/** Seconds of the step back, and of the one forward. */
const AWAY = 0.55;
export const CONTROL_OUT = { x: 0, z: 0, yaw: TRACK * -0.45 };
export function controlKeys({ done, pairs: [{ round, bring, back }] }: StopPlan): Key[] {
  const { keys, add } = track(5, { ...CONTROL_WAIT, left: 'board', right: 'board' });
  add(0.1);
  add(0.9, CONTROL_STOP);
  const room = (from: number, to: number) => {
    const last = keys.at(-1)!;
    if (from - last.t > 0.05) {
      add(from);
      add(from + AWAY, MAKES_ROOM);
    } else keys.pop();
    add(to);
    add(to + AWAY, CONTROL_STOP);
  };
  room(round.from, round.from + 0.52 * (round.to - round.from));
  room(bring.from + 0.35, bring.from + 0.57 * (bring.to - bring.from));
  room(back.from + 0.4, back.from + 0.68 * (back.to - back.from));
  add(done);
  return keys;
}

/** Those who keep their place: with the extinguisher, with a clipboard, and with folded arms. */
export const WATCHERS = [
  { x: GARAGE * 3.65, z: -0.32, yaw: GARAGE * -1.45 },
  { x: GARAGE * 4.1, z: -1.1, yaw: GARAGE * -0.6 },
  { x: GARAGE * 4.25, z: -1.95, yaw: GARAGE * -1.15 },
] as const;

onShape((shape) => {
  fit = fitOf(shape);
  own = shape.id === 'gt3' ? GT3_PLACES : NONE;
  if (shape.id === 'hypercar') own = HYPER_PLACES;
  const { long } = fit;
  /** How much further back the fuel filler is. */
  const port = shape.port.at.z - LMP2.port.at.z;
  WORK_X = 1.7 + fit.wide;
  END = -2.39 - long;
  ROUND = END - 0.46;
  // Well clear of any car, and near enough the middle for an upright picture.
  RAISED[0].x = TRACK * 2.1;
  RAISED[1].x = TRACK * 2.7;
  // With the GT3 the first one steps back a little further in, clear of the rear carrier who lifts a wheel behind him.
  RAISED[0].z = 0.1;
  if (shape.id === 'gt3') Object.assign(RAISED[0], { x: TRACK * 1.92, z: -0.07 });
  AIR_TOP.x = out(GARAGE * 1.4);
  Object.assign(FUEL_WAIT, { x: out(-1.86), z: 0.05 });
  // As far from the filler, and from where he pats, as his arms were found to reach.
  Object.assign(FUEL_WORK, { x: -1.445 - (shape.port.at.x - LMP2.port.at.x) + own.fuel.x, z: 0.06 + port + own.fuel.z, yaw: Math.PI / 2 + 0.05 + own.fuel.yaw });
  Object.assign(PAT_POINT, { x: -shape.pat.x, y: shape.pat.y, z: shape.pat.z });
  Object.assign(PAT_WIDE, { x: -shape.patWide.x, y: shape.patWide.y, z: shape.patWide.z });
  Object.assign(PAT_IN, { x: shape.id === 'gt3' ? 0.14 : 0.12, y: 0.07, z: 0 });
  Object.assign(PAT_HIGH, shape.id === 'gt3' ? { y: 0.07, wide: 0.042 } : { y: 0, wide: 0 });
  Object.assign(FUEL_PAT, { x: -1.215 - (shape.cleanerPose === 'kneel' ? 1.3 : 0.6) * fit.wide, z: -0.36 + (shape.pat.z - LMP2.pat.z) + (shape.id === 'gt3' ? 0.14 : 0) });
  CONTROL_WAIT.z = -3.68 - long;
  // Before the nose, which is narrow on any car: they go forward with it, not out, where an upright picture ends.
  Object.assign(CONTROL_STOP, { x: TRACK * (1.17 - fit.wide - fit.long / 4), z: -3.41 - long });
  Object.assign(MAKES_ROOM, { x: TRACK * 1.3, z: -4.4 - long });
  Object.assign(CONTROL_OUT, { x: TRACK * 2.55, z: -3.9 - long });
});
