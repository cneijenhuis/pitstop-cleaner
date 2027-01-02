import { onShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';
import { aimBottle, bottleFrame, clothFrames, handOnBottle, handOnCloth, kneel, newBottle, newHand, newTrunk, setHand, setLook } from './cleaner-pose.ts';
import type { HandGoal } from './cleaner-pose.ts';
import { STAND, WAY, newNow } from './cleaner-track.ts';
import type { CleanerTrack, Now } from './cleaner-track.ts';
import { carrierKeys, gunnerKeys } from './crew-plan.ts';
import type { Key } from './crew-plan.ts';
import { CHANNELS, CURL, GRASP, HAND, HIP, JOINT, LEAN, PALM, SIDE, SPREAD, STEP, STEP_SIZE, TWIST } from './crew-body.ts';
import { planWalk, walkBody, walkRoot } from './crew-walk.ts';
import type { Spot, Walk } from './crew-walk.ts';
import { carPlace, newPlace } from './drive.ts';
import { newSurface, surfaceAt } from './glass-surface.ts';
import { STAND_POSITION } from '../camera/pose.ts';
import { STEP as DT } from '../engine/loop.ts';
import { ARRIVE_TIME } from '../round/phase.ts';
import type { RoundMoment } from '../round/phase.ts';
import { STUMBLE_TIME } from '../round/round.ts';
import { boardFree, carLift, stopPlan } from '../round/stop-plan.ts';

/*
 * The cleaner at any moment of a recorded stop, as a pose for `poseBody`: waiting beside the way of the car, the jump
 * onto the hood in two steps and a leap, his work there, the way back down, a stumble, and a step back when the car
 * leaves. Places are in the world, the height of the car on its jacks comes on top. Pure; nothing is allocated.
 */

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Beside the car, facing the way onto the hood. */
export const PLACE: Spot = { x: 0, z: 0, yaw: -0.4 };
/** Where he goes when the car leaves, looking after it. */
const BACK: Spot = { x: 0, z: 0, yaw: -1.55 };
const BACK_TIME = 1.7;
const BACK_AFTER = 0.3;
/** On his way he draws his arms in when somebody of the front pair is nearer than this, and fully at the second (m). */
const NEAR = [1.15, 0.7] as const;
/** And leans this far out of the way while he is in the air (m). */
const ASIDE = 0.12;

/** Feet as he waits, in his own frame: x, z, tilt, heading outwards. */
const FEET = [[0.13, -0.04, 0, 0.2], [-0.15, 0.08, 0, 0.3]] as const;

/** On the way, at the places of `WAY`: height of the hip, lean, curl, twist, heading; on the hood the live ones count. */
const BODY = [
  [0.925, 0.1, 0.1, 0, PLACE.yaw],
  [0.88, 0.3, 0.16, 0, -0.42],
  [0.82, 0.44, 0.2, 0.12, -0.5],
  [0.97, 0.42, 0.18, -0.05, -0.62],
  [1.1, 0.5, 0.25, -0.1, -0.5],
  [1.14, 0.8, 0.38, 0.1, -0.2],
  [1.07, 1.05, 0.485, 0.4, 0],
] as const;
/** time, x, y, z, lean, curl, twist, yaw */
let KEYS: readonly (readonly number[])[];
/** How much further back the foot of the glass is than the LMP2's. */
let glassBack = 0;
/**
 * The higher hood of the GT3: the foot swings a little less over it on the hop, so that it is not quicker than a person;
 * and the right elbow is held further out while the hand goes to the cloth, which there passes close under the shoulder
 * and would turn the elbow over in one step.
 */
let [swing, elbowOut] = [0.31, 0];
const COLUMNS = 7;

/** Where a foot is set down on the way: from `down` until `off` of it, on the ground (x, z, heading). */
interface Plant {
  down: number;
  off: number;
  x: number;
  z: number;
  yaw: number;
  /** How far it has rolled onto its toes when it leaves. */
  peel: number;
}
/** Left and right; the last place, on the hood, is the one of `kneel`. */
let PLANTS: readonly (readonly Plant[])[];
/**
 * The board of the car controller is held before the nose, right where the shortest way onto the hood leads: both feet
 * swing round its end (m towards the side of the garage, and towards the glass). The body keeps out as well, but only
 * once the board goes up: before that the hoses are close on the other side.
 */
const AROUND = { feet: [[0.1, 0.12], [0.27, 0.24]], body: [0.12, 0.07] } as const;
/** How far along the way the hip is as high as the hood has it, for the places of `WAY`. */
const ON_HOOD = [0, 0, 0, 0, 0.5, 1, 1] as const;
onShape((shape) => {
  const { wide, long, glassY, glassZ } = fitOf(shape);
  glassBack = glassZ;
  [swing, elbowOut] = shape.cleanerPose === 'kneel' ? [0.29, 0.6] : [0.31, 0];
  Object.assign(PLACE, { x: STAND_POSITION.x, z: STAND_POSITION.z });
  Object.assign(BACK, { x: 2.15 + wide, z: -3.35 - long });
  KEYS = WAY.map(([t, x, z], i) => [t, x, BODY[i]![0] + ON_HOOD[i]! * glassY, z, ...BODY[i]!.slice(1)]);
  PLANTS = [
    [{ down: -9, off: 0.13, x: 0, z: 0, yaw: 0, peel: 0.6 }, { down: 0.36, off: 0.55, x: 1.22 + wide, z: -2.78 - long, yaw: -0.6, peel: 0.8 }, { down: 0.93, off: 9, x: 0, z: 0, yaw: 0, peel: 0 }],
    [{ down: -9, off: 0.07, x: 0, z: 0, yaw: 0, peel: 0.6 }, { down: 0.25, off: 0.39, x: 1.4 + wide, z: -3.22 - long, yaw: -0.5, peel: 0.8 }, { down: 0.84, off: 9, x: 0, z: 0, yaw: 0, peel: 0 }],
  ];
});

export interface Figure {
  /** Pose, and where its root is. */
  channels: Float64Array;
  x: number;
  z: number;
  yaw: number;
  /** Height that its ground lies above that of the box, and what the car on its jacks adds: for all bones. */
  floor: number;
  lift: number;
  /** Frame of the bottle (origin, then its axes x, y, z), how far its lever is pulled, and the nine of the cloth. */
  bottle: Float64Array;
  pull: number;
  cloth: Float64Array;
  /** Where the middles of both palms should be. */
  palms: readonly [HandGoal, HandGoal];
  /** Seconds since a squirt began, the nozzle, and the place it wets. */
  squirt: number;
  nozzle: { x: number; y: number; z: number };
  wet: { x: number; y: number };
  now: Now;
}

export const newFigure = (): Figure => ({
  channels: new Float64Array(CHANNELS), x: 0, z: 0, yaw: 0, floor: 0, lift: 0, bottle: new Float64Array(12), pull: 0, cloth: new Float64Array(108),
  palms: [newHand(), newHand()],
  squirt: 99, nozzle: { x: 0, y: 0, z: 0 }, wet: { x: 0, y: 0 }, now: newNow(),
});

/** Shows moments of one stop: `poseAt(step, out)` with the steps played, whole or between two. */
export function cleanerMoves(track: CleanerTrack) {
  const plan = stopPlan(track.stop, track.seed);
  const walk: Walk = planWalk(PLACE, BACK, [], BACK_TIME, [feetAt(PLACE), feetAt(BACK)], true);
  const kneeling = new Float64Array(CHANNELS);
  const trunk = newTrunk();
  const bottle = newBottle();
  const aimed = newBottle();
  const flat = newHand();
  let [left, right] = [newHand(), newHand()];
  const root: Spot = { ...PLACE };
  const moment: RoundMoment = { phase: 'arriving', t: 0, stop: track.stop, seed: track.seed };
  const place = newPlace();
  const look = newSurface();
  const line = new Float64Array(COLUMNS);
  const at = { x: 0, y: 0 };
  const front = [gunnerKeys(0, plan), carrierKeys(0, plan)];
  const other: Spot = { ...PLACE };
  /** How close somebody is (0 to 1) at `t` s of the stop to him at `x`, `z`, and in `aside` the way away. */
  const aside = { x: 0, z: 0 };
  function crowd(t: number, x: number, z: number): number {
    let most = 0;
    aside.x = aside.z = 0;
    for (let i = 0; i < front.length; i++) {
      placeAt(front[i]!, t, other);
      const d = Math.hypot(x - other.x, z - other.z);
      const k = smooth(0, 1, (NEAR[0] - d) / (NEAR[0] - NEAR[1]));
      if (k <= 0) continue;
      aside.x += (k * (x - other.x)) / (d || 1);
      aside.z += (k * (z - other.z)) / (d || 1);
      most = Math.max(most, k);
    }
    return most;
  }

  /** Seconds a stumble may take before he jumps after all. */
  const room = track.stumbled < 0 ? 1 : clamp((track.leapt - track.stumbled) * DT, 0.5, STUMBLE_TIME);

  /** The line through the keys at `way`, its last point being the live pose on the hood. */
  function keys(way: number): void {
    const last = KEYS.length - 1;
    let k = 0;
    while (k < last - 1 && way > KEYS[k + 1]![0]!) k++;
    const live = (i: number, c: number) => (i < last ? KEYS[i]![c + 1]! : c === 0 ? kneeling[HIP]! : c === 1 ? kneeling[HIP + 1]! : c === 2 ? kneeling[HIP + 2]! : c === 3 ? kneeling[LEAN]! : c === 4 ? kneeling[CURL]! : c === 5 ? kneeling[TWIST]! : 0);
    const [t0, t1] = [KEYS[k]![0]!, KEYS[k + 1]![0]!];
    const h = t1 - t0;
    const u = clamp((way - t0) / h, 0, 1);
    for (let c = 0; c < COLUMNS; c++) {
      const [a, b] = [live(k, c), live(k + 1, c)];
      const slope = (i: number) => (i <= 0 || i >= last ? 0 : (live(i + 1, c) - live(i - 1, c)) / (KEYS[i + 1]![0]! - KEYS[i - 1]![0]!));
      const [m0, m1] = [slope(k) * h, slope(k + 1) * h];
      const [u2, u3] = [u * u, u * u * u];
      line[c] = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b + (u3 - u2) * m1;
    }
  }

  /** Whether the board goes up, or is up (0 to 1). */
  const lifted = (): number => (moment.phase === 'stopped' ? smooth(-0.1, 0.15, moment.t - boardFree(plan)) : 1);

  /** A foot on its way, in the world: it peels off, swings over and is set down. */
  function foot(p: Float64Array, s: 0 | 1, way: number): void {
    const list = PLANTS[s]!;
    const f = STEP + s * STEP_SIZE;
    let k = 0;
    while (k < list.length - 1 && way >= list[k + 1]!.down) k++;
    const from = list[k]!;
    const to = list[k + 1];
    const end = (q: Plant, c: 0 | 1 | 2 | 3): number => {
      if (q.down < -1) {
        const [x, z, , out] = FEET[s];
        const [sy, cy] = [Math.sin(PLACE.yaw), Math.cos(PLACE.yaw)];
        return c === 0 ? PLACE.x + x * cy + z * sy : c === 1 ? 0 : c === 2 ? PLACE.z - x * sy + z * cy : PLACE.yaw + (s ? -out : out);
      }
      if (q.off > 1) return c < 3 ? kneeling[f + c]! : 0;
      return c === 0 ? q.x : c === 1 ? 0 : c === 2 ? q.z : q.yaw;
    };
    const u = to ? clamp((way - from.off) / (to.down - from.off), 0, 1) : 0;
    const go = u * u * (3 - 2 * u);
    const onto = to !== undefined && to.off > 1;
    // Up first, then across.
    const rise = onto ? smooth(0, 0.8, u) : go;
    const target = to ?? from;
    p[f] = mix(end(from, 0), end(target, 0), go);
    p[f + 1] = mix(end(from, 1), end(target, 1), rise) + (onto ? swing : 0.09) * Math.sin(Math.PI * u) ** 2;
    p[f + 2] = mix(end(from, 2), end(target, 2), go);
    if (onto) {
      const round = Math.sin(Math.PI * u) ** 2;
      p[f] = p[f]! + AROUND.feet[s][0] * round;
      p[f + 2] = p[f + 2]! + AROUND.feet[s][1] * round;
    }
    p[f + 4] = mix(end(from, 3), end(target, 3), go);
    // A flat sole needs a little more room on the bent hood than toes do.
    if (s) p[f + 1] = p[f + 1]! + 0.035 * smooth(0.65, 0.75, way) * (1 - smooth(0.85, 0.98, way));
    const kneels = kneeling[f + 3]!;
    // The foot that lands first stands flat until the knee goes down, the other one comes with its toes ahead.
    const landed = s ? kneels * smooth(0.8, 0.98, way) : kneels;
    const peel = u > 0 ? from.peel * (1 - smooth(0.25, 0.8, u)) : from.peel * smooth(from.off - 0.07, from.off, way);
    p[f + 3] = from.off > 1 ? landed : peel + (onto ? landed * smooth(0.5, 1, u) : 0);
  }

  /** From the world into the frame of a root that is turned by `yaw`. */
  function turnBack(p: Float64Array, yaw: number): void {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    for (const i of [HIP, STEP, STEP + STEP_SIZE]) {
      const [x, z] = [p[i]! - out.x, p[i + 2]! - out.z];
      p[i] = x * c - z * s;
      p[i + 2] = x * s + z * c;
    }
    p[STEP + 4] = p[STEP + 4]! - yaw;
    p[STEP + STEP_SIZE + 4] = yaw - p[STEP + STEP_SIZE + 4]!;
  }
  let out: Figure;

  /** Hand goals are in the world. */
  function hands(p: Float64Array, h: HandGoal): void {
    const [s, c] = [Math.sin(out.yaw), Math.cos(out.yaw)];
    const turn = (x: number, z: number, i: number) => {
      p[i] = x * c - z * s;
      p[i + 2] = x * s + z * c;
    };
    const side = h === left ? 0 : 1;
    turn(h.x - out.x, h.z - out.z, HAND + side * 3);
    turn(h.dx, h.dz, GRASP + side * 6);
    turn(h.mx, h.mz, GRASP + side * 6 + 3);
  }

  function poseAt(step: number, figure: Figure): Figure {
    out = figure;
    [left, right] = figure.palms;
    const p = figure.channels;
    const now = track.at(step, figure.now);
    track.moment(step, moment);
    const { way } = now;
    /** 0 beside the car, 1 on the hood. */
    const up = smooth(0.61, 0.93, way);
    figure.lift = carLift(moment, plan) * smooth(0.55, 0.75, way);
    const time = step * DT;
    const left0 = (step - 1 - track.left) * DT;

    // How he kneels, or would.
    trunk.x = mix(now.x, now.x * 0.4, now.idle);
    trunk.z = mix(now.z, glassBack - 1.47, now.idle) + 0.004 * Math.sin(time * 1.9);
    trunk.twist = mix(now.twist, 0.15, now.idle);
    trunk.knees[0]!.x = now.kneeL;
    trunk.knees[0]!.lift = now.liftL;
    trunk.knees[1]!.x = now.kneeR;
    trunk.knees[1]!.lift = now.liftR;
    const hood = kneel(kneeling, trunk);
    kneeling[HIP + 1] = kneeling[HIP + 1]! + hood;
    for (const f of [STEP, STEP + STEP_SIZE]) kneeling[f + 1] = kneeling[f + 1]! + hood;

    p.fill(0);
    const waits = way <= STAND + 1e-4;
    let idleSway = 0;
    figure.floor = 0;
    if (waits && left0 > BACK_AFTER) {
      // A step back, his eyes on the car.
      const t = Math.min(BACK_TIME, left0 - BACK_AFTER);
      walkRoot(walk, t, root);
      figure.x = root.x;
      figure.z = root.z;
      figure.yaw = root.yaw;
      stand(p, 1);
      walkBody(walk, t, root, 1, p, 0);
    } else if (waits) {
      figure.x = PLACE.x;
      figure.z = PLACE.z;
      figure.yaw = PLACE.yaw;
      idleSway = 1;
      stand(p, 1);
    } else {
      keys(way);
      figure.x = figure.z = 0;
      const turned = now.off * smooth(STAND, 0.36, way) * (1 - smooth(0.7, 0.97, way));
      figure.yaw = line[6]! + 0.95 * turned;
      figure.floor = hood * smooth(0.56, 0.91, way);
      const clear = smooth(0.36, 0.56, way) * (1 - smooth(0.66, 1, way)) * lifted();
      p[HIP] = line[0]! + AROUND.body[0] * clear;
      p[HIP + 1] = line[1]!;
      p[HIP + 2] = line[2]! + AROUND.body[1] * clear;
      p[LEAN] = line[3]!;
      p[CURL] = line[4]!;
      p[TWIST] = line[5]!;
      p[SIDE] = kneeling[SIDE]! * up;
      foot(p, 0, way);
      foot(p, 1, way);
      for (const s of [0, 1]) p[SPREAD + s] = mix(0.12, kneeling[SPREAD + s]!, smooth(0.7, 0.95, way));
      reachable(p, figure.yaw);
      turnBack(p, figure.yaw);
      p[HIP + 1] = p[HIP + 1]! - figure.floor;
      for (const f of [STEP, STEP + STEP_SIZE]) p[f + 1] = p[f + 1]! - figure.floor;
    }
    const fall = stumble(p, step);
    // On the way somebody may be going round the nose: he makes himself small.
    const onWay = smooth(STAND, STAND + 0.12, way) * (1 - smooth(0.82, 0.97, way));
    let tuck = 0;
    if (onWay > 0 && moment.phase === 'stopped') {
      const [sa, ca] = [Math.sin(figure.yaw), Math.cos(figure.yaw)];
      tuck = onWay * crowd(moment.t, figure.x + p[HIP]! * ca + p[HIP + 2]! * sa, figure.z - p[HIP]! * sa + p[HIP + 2]! * ca);
      figure.x += ASIDE * onWay * aside.x;
      figure.z += ASIDE * onWay * aside.z;
    }

    // Hands at rest: before the hip, a little higher in the air.
    const [sy, cy] = [Math.sin(figure.yaw), Math.cos(figure.yaw)];
    const hx = figure.x + p[HIP]! * cy + p[HIP + 2]! * sy;
    const hz = figure.z - p[HIP]! * sy + p[HIP + 2]! * cy;
    const hy = p[HIP + 1]! + figure.floor;
    const air = Math.sin(Math.PI * clamp((way - STAND) / (0.93 - STAND), 0, 1)) ** 2;
    const breath = 0.004 * Math.sin(time * 1.9) + idleSway * 0.006 * Math.sin(time * 0.83 + 1);
    const lean = p[LEAN]!;
    const put = (x: number, y: number, z: number, o: { tx: number; ty: number; tz: number }) => {
      const [wide, ahead] = [x * (1 - 0.4 * tuck), z * (1 - 0.3 * tuck)];
      o.tx = hx + wide * cy + ahead * sy;
      o.ty = hy + y + breath;
      o.tz = hz - wide * sy + ahead * cy;
    };
    put(mix(0.27, 0.31, up) + 0.16 * fall, mix(0.14, -0.03, up) + 0.16 * air + 0.24 * fall, mix(0.4, 0.44, up) + 0.12 * fall, bottle);
    const [ax, ay, az] = [mix(-0.12, -0.1, up), mix(-0.3, -0.25, up) + 0.3 * fall, 1];
    bottle.ax = ax * cy + az * sy;
    bottle.ay = ay;
    bottle.az = -ax * sy + az * cy;
    put(mix(-0.28, -0.3, up) - 0.22 * fall, mix(0.0, -0.1, up) + 0.14 * air + 0.3 * fall, mix(0.24, 0.36, up) + 0.1 * air + 0.2 * fall, spare);
    right.x = spare.tx;
    right.y = spare.ty;
    right.z = spare.tz;
    const set = (x: number, y: number, z: number, n: 'd' | 'm') => {
      const l = Math.hypot(x, y, z);
      const [wx, wz] = [(x * cy + z * sy) / l, (-x * sy + z * cy) / l];
      if (n === 'd') [right.dx, right.dy, right.dz] = [wx, y / l, wz];
      else [right.mx, right.my, right.mz] = [wx, y / l, wz];
    };
    set(0.12, -0.42 - 0.2 * lean, 0.85, 'd');
    set(0.45, -0.85, -0.2, 'm');
    right.closed = 0.62;

    // At work: to the glass and off it again, first straight up.
    const wiping = now.cloth;
    at.x = now.clothX;
    at.y = now.clothY;
    const lift = now.hover + 0.16 * (1 - smooth(0.55, 1, wiping));
    if (wiping > 0) {
      handOnCloth(at, lift, flat);
      const k = smooth(0, 0.9, wiping);
      for (const c of HAND_PARTS) right[c] = mix(right[c], flat[c], k);
    }
    clothFrames(at, lift, 1 - smooth(0.45, 0.85, wiping), right, figure.cloth);
    const spraying = smooth(0, 1, now.bottle);
    if (spraying > 0) {
      at.x = now.bottleX;
      at.y = now.bottleY;
      aimBottle(at, aimed);
      const l = Math.hypot(aimed.ax, aimed.ay, aimed.az);
      for (const c of BOTTLE_PARTS) bottle[c] = mix(bottle[c], c[0] === 'a' ? aimed[c] / l : aimed[c], spraying);
    }
    bottleFrame(bottle, figure.bottle);
    handOnBottle(figure.bottle, left);
    const wide = mix(0.15, 0.2, up);
    setHand(p, 0, left, figure.floor, mix(mix(wide, 0.85, spraying) + 0.5 * fall, -0.15, tuck));
    setHand(p, 1, right, figure.floor, mix(wide + 0.6 * fall, -0.15, tuck) + elbowOut * Math.sin(Math.PI * clamp(wiping, 0, 1)));
    hands(p, left);
    hands(p, right);
    figure.pull = now.pull;
    figure.squirt = now.squirt;
    figure.nozzle.x = bottle.tx;
    figure.nozzle.y = bottle.ty;
    figure.nozzle.z = bottle.tz;
    figure.wet.x = now.wetX;
    figure.wet.y = now.wetY;

    // Eyes: on the car as it comes and goes, on the way ahead, on the glass where he works.
    carPlace(moment, plan, place);
    const coming = moment.phase === 'arriving' ? 1 - smooth(ARRIVE_TIME - 0.9, ARRIVE_TIME, moment.t) : moment.phase === 'leaving' ? 1 : moment.phase === 'over' ? 1 - smooth(1, 2, moment.t) : 0;
    const eye = { x: mix(0.1, place.x, coming), z: mix(glassBack - 1.3, place.z + (moment.phase === 'arriving' ? -2 : 1), coming) };
    let yaw = Math.atan2(eye.x - hx, eye.z - hz) - figure.yaw;
    yaw = clamp(yaw - Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI, -1.25, 1.25);
    surfaceAt(now.lookX, now.lookY, 0, look);
    const [headX, headZ] = [hx + 0.5 * Math.sin(lean) * Math.sin(p[SIDE]! + figure.yaw), hz + 0.5 * Math.sin(lean) * Math.cos(p[SIDE]! + figure.yaw)];
    const onGlass = clamp(Math.atan2(look.px - headX, look.pz + 0.25 - headZ), -0.8, 0.8);
    const landing = 0.9 * now.off * smooth(STAND, 0.36, way) * (1 - smooth(0.85, 0.99, way));
    setLook(p, mix(yaw, onGlass, up) * (1 - landing) + landing, mix(mix(mix(0.22, 0.5, air), 0.8, up), 0.45, up * now.idle) + 0.35 * fall);
    return figure;
  }
  const spare = { tx: 0, ty: 0, tz: 0 };

  /** Waiting, in his own frame. */
  function stand(p: Float64Array, k: number): void {
    p[HIP] = -0.02;
    p[HIP + 1] = 0.925;
    p[LEAN] = 0.1 * k;
    p[CURL] = 0.1;
    for (const s of [0, 1] as const) {
      const f = STEP + s * STEP_SIZE;
      p[f] = FEET[s][0];
      p[f + 2] = FEET[s][1];
      p[f + 3] = FEET[s][2];
      p[f + 4] = FEET[s][3];
      p[SPREAD + s] = 0.12;
    }
  }

  /** A foot in the air trails after the hip instead of pulling it down. */
  function reachable(p: Float64Array, yaw: number): void {
    for (const s of [0, 1] as const) {
      const f = STEP + s * STEP_SIZE;
      const o = s ? -JOINT.hipX : JOINT.hipX;
      const [x, y, z] = [p[HIP]! + o * Math.cos(yaw), p[HIP + 1]!, p[HIP + 2]! - o * Math.sin(yaw)];
      const ankle = p[f + 1]! + JOINT.ankle + 0.1 * Math.sin(p[f + 3]!);
      const far = Math.hypot(p[f]! - x, ankle - y, p[f + 2]! - z);
      const k = Math.min(1, 0.84 / far);
      p[f] = x + (p[f]! - x) * k;
      p[f + 1] = p[f + 1]! + (1 - k) * (y - ankle);
      p[f + 2] = z + (p[f + 2]! - z) * k;
    }
  }

  /** He wants to go, the car is not there yet: a step into nothing, arms out, and back. Returns how far he is off balance. */
  function stumble(p: Float64Array, step: number): number {
    if (track.stumbled < 0) return 0;
    const t = ((step - 1 - track.stumbled) * DT) / room;
    if (t <= 0 || t >= 1) return 0;
    const deep = smooth(0, 0.32, t) * (1 - smooth(0.4, 1, t));
    const forth = smooth(0.02, 0.25, t) * (1 - smooth(0.6, 0.9, t));
    p[HIP + 2] = p[HIP + 2]! + 0.34 * deep;
    p[HIP + 1] = p[HIP + 1]! - 0.17 * deep;
    p[LEAN] = p[LEAN]! + 0.72 * deep;
    p[SIDE] = p[SIDE]! + 0.35 * deep;
    p[TWIST] = p[TWIST]! + 0.3 * deep;
    // The right foot catches him, and goes back; the left heel comes up.
    const r = STEP + STEP_SIZE;
    p[r + 2] = p[r + 2]! + 0.5 * forth;
    p[r + 1] = 0.1 * (Math.sin(Math.PI * clamp((t - 0.02) / 0.23, 0, 1)) + 0.6 * Math.sin(Math.PI * clamp((t - 0.6) / 0.3, 0, 1)));
    p[STEP + 3] = p[STEP + 3]! + 0.75 * deep;
    return deep;
  }

  return { poseAt, track };
}
/** What he holds stays in his hands where an arm turns out too short for a stroke that no arm could follow. */
export function settle(figure: Figure, bones: ArrayLike<ArrayLike<number>>): void {
  for (const s of [0, 1] as const) {
    const w = bones[PALM + s]!;
    const goal = figure.palms[s];
    const held = s ? figure.cloth : figure.bottle;
    let [dx, dy, dz] = [w[12]! - w[4]! * GRIP - goal.x, w[13]! + figure.floor - w[5]! * GRIP - goal.y, w[14]! - w[6]! * GRIP - goal.z];
    if (s && figure.now.cloth > 0.9) {
      // Along the glass, not into it.
      const [nx, ny, nz] = [held[54]!, held[55]!, held[56]!];
      const into = Math.min(0, dx * nx + dy * ny + dz * nz);
      dx -= into * nx;
      dy -= into * ny;
      dz -= into * nz;
    }
    for (let i = 0; i < held.length; i += 12) {
      held[i] = held[i]! + dx;
      held[i + 1] = held[i + 1]! + dy;
      held[i + 2] = held[i + 2]! + dz;
    }
  }
}
/** From the wrist to the middle of the palm. */
const GRIP = JOINT.wrist - JOINT.palm;
const HAND_PARTS = ['x', 'y', 'z', 'dx', 'dy', 'dz', 'mx', 'my', 'mz', 'closed'] as const;
const BOTTLE_PARTS = ['tx', 'ty', 'tz', 'ax', 'ay', 'az'] as const;

/** Where somebody of the crew is at `t` s of the stop, into `out`. */
function placeAt(keys: readonly Key[], t: number, out: Spot): void {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1]!.t <= t) i++;
  const [a, b] = [keys[i]!, keys[i + 1]!];
  if (b.walk) return walkRoot(b.walk, clamp(t - a.t, 0, b.walk.time), out);
  const k = smooth(0, 1, (t - a.t) / (b.t - a.t || 1));
  out.x = mix(a.x, b.x, k);
  out.z = mix(a.z, b.z, k);
  out.yaw = mix(a.yaw, b.yaw, k);
}

function feetAt({ x, z, yaw }: Spot): readonly [Spot, Spot] {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const foot = (k: 0 | 1): Spot => ({ x: x + FEET[k][0] * c + FEET[k][1] * s, z: z - FEET[k][0] * s + FEET[k][1] * c, yaw: yaw + (k ? -FEET[k][3] : FEET[k][3]) });
  return [foot(0), foot(1)];
}
export type CleanerMoves = ReturnType<typeof cleanerMoves>;
