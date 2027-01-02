/*
 * Where the replay's cameras stand, what each looks at and when it may be chosen. Places are in the pit box (+x
 * towards the garages, the car points along -z); they are data, checked against the real scene in angles.test.ts.
 * Pure.
 */
import { onShape } from '../cars/current.ts';
import { fitOf, wider } from '../cars/fit.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { STEP } from '../engine/loop.ts';
import { ARRIVE_TIME, LEAVE_TIME, RUN_ON } from '../round/phase.ts';
import type { RoundMoment } from '../round/phase.ts';
import { LIFT } from '../round/stop-plan.ts';
import { newFigure, settle } from '../scene/cleaner-moves.ts';
import { newSurface, surfaceAt } from '../scene/glass-surface.ts';
import type { CleanerMoves } from '../scene/cleaner-moves.ts';
import { KNEEL, STAND } from '../scene/cleaner-track.ts';
import { BODY_BONES, CHEST, HEAD, PALM, poseBody } from '../scene/crew-body.ts';
import { carrierKeys, gunnerKeys, isRear, GUNNERS } from '../scene/crew-plan.ts';
import { carPlace, newPlace } from '../scene/drive.ts';
import { CORNERS } from '../scene/wheels.ts';
import { GARAGE } from '../sides.ts';
import type { Angle, ShotKind, Subject } from './cut.ts';
import type { Summary } from './summary.ts';

type V3 = readonly [number, number, number];

/**
 * What a camera looks at. `cleaner`: the whole of him, gently followed; `work`: helmet and the spot he works on,
 * still; `spot`: that alone, under the cloth or where he sprays; `front`, `rear`: the wheel a pair is at; `hand`: the pair's gun mechanic.
 */
export type Look = 'car' | 'cleaner' | 'work' | 'spot' | 'front' | 'rear' | 'hand' | V3;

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
  /**
   * The cleaner must be on the hood; `work`: and have a hand at the glass, with the cloth or the bottle. Wiping alone
   * would not do: between pumps and strokes a player's cloth is seldom on the glass for as long as a shot.
   */
  needs?: 'hood' | 'work';
  /** Only until somebody steps up to the car, shortly before the crew is done. */
  early?: boolean;
  /** It shows this pair of mechanics only. */
  pair?: 0 | 1;
  preferred?: boolean;
  /** Two of the crew work beside it: not while one of the front pair stands before it, nor when he comes there. */
  beside?: boolean;
  /** It sits in the car, and goes up and down with it on the jacks; given for the car raised. */
  inside?: boolean;
}

const ON_CAR: readonly ShotKind[] = ['clean', 'overrun'];
/** On his way: the camera goes with him. */
const ON_WAY: readonly ShotKind[] = ['jump', 'hopOff'];
const ALL: readonly ShotKind[] = ['stumble', 'jump', 'clean', 'wait', 'overrun', 'hopOff'];
const AT_WHEELS: readonly ShotKind[] = ['tyres'];

const PLANNED: readonly Camera[] = [
  // The car.
  { id: 'low', subject: 'car', kinds: ['arrival'], from: [-4.2, 0.8, -4.6], to: [-4, 0.85, -4.3], look: 'car', frame: [5, 2.6] },
  { id: 'long', subject: 'car', kinds: ['arrival', 'departure'], from: [1.2, 1.5, -19], to: [1.2, 1.55, -18], look: 'car', frame: [3.6, 2.6] },
  { id: 'high', subject: 'car', kinds: ['arrival'], from: [3.6, 2.7, 6.5], to: [3.3, 2.75, 5.9], look: 'car', frame: [4.8, 3.2] },
  // By the pit wall, after the car as it drives off down the lane.
  { id: 'wall', subject: 'car', kinds: ['arrival', 'departure'], from: [-9.6, 3.6, -6], to: [-9.6, 3.6, -6.6], look: 'car', frame: [4.8, 3] },
  // From the garages' side, in the sun: it drives past and away.
  { id: 'exit', subject: 'car', kinds: ['departure'], from: [2, 1.6, -9], to: [1.9, 1.65, -9.3], look: 'car', frame: [4.8, 2.8] },
  // The cleaner.
  { id: 'side', subject: 'cleaner', kinds: ON_CAR, from: [-2.7, 2.45, -0.9], to: [-2.6, 2.5, -0.5], look: 'work', frame: [1.7, 1.6], beside: true },
  { id: 'near', subject: 'cleaner', kinds: ON_CAR, from: [2.7, 2.35, -0.7], to: [2.6, 2.4, -0.3], look: 'cleaner', frame: [1.8, 1.8], beside: true },
  { id: 'quarter', subject: 'cleaner', kinds: ALL, from: [-1.9, 2.1, 0.1], to: [-1.6, 2.15, 0.3], look: 'cleaner', frame: [1.8, 1.5] },
  { id: 'gantry', subject: 'cleaner', kinds: ON_CAR, from: [1, 2.8, -0.2], to: [0.3, 2.85, -0.15], look: 'work', frame: [1.7, 1.7] },
  { id: 'side-way', subject: 'cleaner', kinds: ['stumble', 'jump', 'wait', 'hopOff'], from: [-2.7, 2.45, -0.9], to: [-2.6, 2.5, -0.6], look: 'cleaner', frame: [2, 2] },
  { id: 'gantry-way', subject: 'cleaner', kinds: ON_WAY, from: [0.6, 2.8, -0.2], to: [0.3, 2.85, -0.1], look: 'cleaner', frame: [2, 2] },
  { id: 'shoulder', subject: 'cleaner', kinds: ['clean'], from: [1.3, 2.3, -1.7], to: [1.2, 2.35, -1.6], look: 'spot', frame: [1.3, 1.2], needs: 'work', early: true },
  { id: 'hands', subject: 'cleaner', kinds: ['clean'], from: [1.15, 2.05, -0.3], to: [1.05, 2.05, -0.4], look: 'spot', frame: [1, 0.9], needs: 'work', early: true },
  { id: 'screen', subject: 'cleaner', kinds: ['clean'], from: [0.17, 0.73, -0.66], to: [0.17, 0.725, -0.685], look: 'work', frame: [0.95, 1.1], needs: 'work', preferred: true, inside: true, early: true },
  // The crew waits for him: from the front, the fuel man who waves him off on the left and the cleaner on the right.
  { id: 'waved-off', subject: 'cleaner', kinds: ['overrun'], from: [0.9, 2.2, -4.2], to: [0.8, 2.25, -4], look: [0.38, 1.12, -0.8], frame: [2.2, 2.1], needs: 'hood', preferred: true },
  // His way to the car, the jump and the way back.
  { id: 'walk', subject: 'cleaner', kinds: ['stumble', 'jump', 'wait', 'hopOff'], from: [-0.9, 2.2, -2.3], to: [-0.7, 2.25, -2.2], look: 'cleaner', frame: [2.2, 2.1] },
  // The crew at the wheels.
  { id: 'front', subject: 'crew', pair: 0, kinds: AT_WHEELS, from: [2.7, 1.35, -3.2], to: [2.6, 1.45, -2.9], look: 'front', frame: [2, 1.7] },
  { id: 'rear', subject: 'crew', pair: 1, kinds: AT_WHEELS, from: [2.2, 2, 4.6], to: [2.1, 2.05, 4.4], look: 'rear', frame: [2, 1.7] },
  { id: 'over-box', subject: 'crew', kinds: AT_WHEELS, from: [3.1, 2.75, -3.8], to: [3.1, 2.75, -3.2], look: [0, 0.6, 0], frame: [4.6, 3] },
  // A gun mechanic's hand in the air. Its place is given from where he stands and faces: ahead, up, to his left.
  { id: 'hand-front', subject: 'crew', pair: 0, kinds: ['signal'], from: [2.2, 2.3, 0.7], to: [2, 2.3, 0.6], look: 'hand', frame: [1.5, 1.8] },
  { id: 'hand-rear', subject: 'crew', pair: 1, kinds: ['signal'], from: [2.2, 1.85, -0.7], to: [2, 1.9, -0.6], look: 'hand', frame: [1.5, 1.8] },
];

/** The cameras as they stand for the car there is: planned round the LMP2, and moved as the car differs from it. */
export const CAMERAS: readonly Camera[] = PLANNED.map((camera) => ({ ...camera }));
onShape((shape) => {
  const { wide, long, high } = fitOf(shape);
  const eye = shape.eye;
  CAMERAS.forEach((camera, i) => {
    const planned = PLANNED[i]!;
    const moved = ([x, y, z]: V3): V3 => {
      // Inside the car it keeps its place by the driver's eye.
      if (planned.inside) return [x + (eye.x - LMP2.eye.x), y + (eye.y - LMP2.eye.y), z + (eye.z - LMP2.eye.z)];
      // A pair's gun mechanic: its place is given from him.
      if (planned.look === 'hand') return [x, y, z];
      // Those on the cleaner stay where they are: he moves by a few centimetres, and the crew who raise their hands there
      // not at all. A pair is by an end of the car.
      if (planned.pair !== undefined) return [wider(x, wide), y, z + (planned.pair === 0 ? -long : long)];
      // Over the whole box: a higher car hides less of those behind it from higher up.
      if (planned.subject === 'crew') return [x, y + 2 * high, z];
      return [x, y, z];
    };
    Object.assign(camera, { from: moved(planned.from), to: moved(planned.to) });
  });
});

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

/** The cleaner as he is at a moment: helmet, chest, both palms and the middle of the cloth. */
export interface Cleaner {
  head: [number, number, number];
  chest: [number, number, number];
  left: [number, number, number];
  right: [number, number, number];
  cloth: [number, number, number];
  /** The spot on the glass he works on: under the cloth, or where the squirt goes. */
  spot: [number, number, number];
}

/** From the middle of the cloth among the nine frames of it. */
const CLOTH_MIDDLE = 4 * 12;
/** The helmet's middle above the head's bone (m). */
const HELMET = 0.12;

/** What the cameras need to know of one recorded stop. */
export function createAngles(summary: Summary, moves: CleanerMoves) {
  const { plan } = summary;
  const place = newPlace();
  const stop = summary.done - summary.arrived;
  const moment: RoundMoment = { phase: 'arriving', t: 0, stop };
  const figure = newFigure();
  const bones = Array.from({ length: BODY_BONES }, () => new Array<number>(16).fill(0));
  const now = figure.now;
  const who: Cleaner = { head: [0, 0, 0], chest: [0, 0, 0], left: [0, 0, 0], right: [0, 0, 0], cloth: [0, 0, 0], spot: [0, 0, 0] };
  const sprayed = newSurface();
  const keys = [gunnerKeys(0, plan), gunnerKeys(1, plan)] as const;

  /** Where the car is `time` seconds after it began to drive in. */
  function carAt(time: number) {
    const gone = time - summary.release;
    moment.phase = time < ARRIVE_TIME ? 'arriving' : gone < 0 ? 'stopped' : gone < LEAVE_TIME ? 'leaving' : 'over';
    moment.t = time < ARRIVE_TIME ? time : gone < 0 ? time - ARRIVE_TIME : gone < LEAVE_TIME ? gone : gone - LEAVE_TIME;
    return carPlace(moment, plan, place);
  }

  /** The cleaner `time` seconds into the replay. Gives the same object each time. */
  function cleanerAt(time: number): Cleaner {
    moves.poseAt(time / STEP, figure);
    poseBody(bones, 0, figure.channels, figure.x, figure.z, figure.yaw, 1);
    settle(figure, bones);
    const up = figure.floor + figure.lift;
    const put = (to: [number, number, number], bone: number, along = 0) => {
      const m = bones[bone]!;
      to[0] = m[12]! + m[4]! * along;
      to[1] = m[13]! + m[5]! * along + up;
      to[2] = m[14]! + m[6]! * along;
    };
    put(who.head, HEAD, HELMET);
    put(who.chest, CHEST);
    put(who.left, PALM, -0.06);
    put(who.right, PALM + 1, -0.06);
    who.cloth[0] = figure.cloth[CLOTH_MIDDLE]!;
    who.cloth[1] = figure.cloth[CLOTH_MIDDLE + 1]! + figure.lift;
    who.cloth[2] = figure.cloth[CLOTH_MIDDLE + 2]!;
    // From one to the other as the cloth comes and goes, so that no camera jumps.
    surfaceAt(figure.now.bottleX, figure.now.bottleY, 0, sprayed);
    const wipes = Math.min(1, Math.max(0, figure.now.cloth));
    for (const [i, at] of [sprayed.px, sprayed.py + figure.lift, sprayed.pz].entries()) who.spot[i] = at + (who.cloth[i]! - at) * wipes;
    return who;
  }

  const onHood = (time: number) => moves.track.at(time / STEP, now).way >= KNEEL - 0.01;
  const touches = (time: number) => onHood(time) && ((now.cloth > 0.9 && now.hover < 0.5) || now.bottle > 0.9);
  /** Moments before and after within which a hand is at the glass, for a pause to count as part of the work (s). */
  const PAUSE = [0, 0.25, 0.5, 0.75];
  const atGlass = (time: number) => onHood(time) && PAUSE.some((s) => touches(time - s)) && PAUSE.some((s) => touches(time + s));

  /** The wheel of a pair that is being worked on, or null. */
  function working(pair: 0 | 1, time: number): number | null {
    const since = time - summary.arrived;
    const { first, second } = plan.pairs[pair];
    for (const corner of [first, second]) {
      const w = plan.wheels[corner]!;
      // A moment before he is there and after he is done: walking up, and standing by it.
      if (since >= w.loosen.from - 3.3 && since <= w.tighten.to + 3.5) return corner;
    }
    return null;
  }

  /** Nearer than this to the camera, across the ground, a man or his raised hand would fill the picture (m). */
  const ROOM = 1.3;
  const frontPair = [keys[0], carrierKeys(0, plan)] as const;
  /** Whether the front pair leaves the view of `camera` free. */
  function free(camera: Camera, time: number): boolean {
    const since = time - summary.arrived;
    return frontPair.every((list) => {
      let i = 0;
      while (i < list.length - 2 && list[i + 1]!.t <= since) i++;
      const [a, b] = [list[i]!, list[i + 1]!];
      const k = Math.min(1, Math.max(0, (since - a.t) / Math.max(1e-6, b.t - a.t)));
      return Math.hypot(a.x + (b.x - a.x) * k - camera.from[0], a.z + (b.z - a.z) * k - camera.from[2]) > ROOM;
    });
  }

  const gunner = { x: 0, z: 0, faceX: 0, faceZ: 1 };
  /** Where a pair's gun mechanic is and which way he faces (the rear one is planned as the front one and turned over, front to back). */
  function gunnerAt(pair: 0 | 1, time: number) {
    const since = time - summary.arrived;
    const list = keys[pair];
    let i = 0;
    while (i < list.length - 2 && list[i + 1]!.t <= since) i++;
    const [a, b] = [list[i]!, list[i + 1]!];
    const k = Math.min(1, Math.max(0, (since - a.t) / Math.max(1e-6, b.t - a.t)));
    const turn = isRear(GUNNERS[pair]) ? -1 : 1;
    gunner.x = a.x + (b.x - a.x) * k;
    gunner.z = turn * (a.z + (b.z - a.z) * k);
    gunner.faceX = Math.sin(b.yaw);
    gunner.faceZ = turn * Math.cos(b.yaw);
    return gunner;
  }

  function usable(camera: Camera, time: number): boolean {
    if (camera.subject === 'car') {
      const car = carAt(time);
      if (!car.visible) return false;
      // Far enough to be whole, near enough to be seen.
      const far = Math.hypot(car.x - camera.from[0], car.z - camera.from[2]);
      return camera.id === 'long' ? far > 9 && far < 35 : camera.id === 'high' ? far < 22 : camera.id === 'wall' ? far < 60 && (time > ARRIVE_TIME || time <= 2.2) : camera.id === 'exit' ? far < 40 : far > 3 && far < 16;
    }
    if (camera.subject === 'crew') {
      const since = time - summary.arrived;
      if (camera.look === 'hand') return summary.moments.some((m) => m.kind === 'signal' && m.pair === camera.pair && time >= m.from && time <= m.to);
      if (camera.pair !== undefined) return working(camera.pair, time) !== null;
      return since >= 0 && (working(0, time) !== null || working(1, time) !== null);
    }
    // Once the car is down somebody steps up to its side.
    if (camera.early && time >= summary.done - 1.3) return false;
    if (camera.beside && !free(camera, time)) return false;
    if (camera.needs === 'work') return time < summary.release && atGlass(time);
    if (camera.needs === 'hood') return time < summary.release && onHood(time);
    // On his way, and not on his knees.
    if (camera.id === 'walk') return moves.track.at(time / STEP, now).way < 0.95 && time < summary.release;
    return time < summary.release || moves.track.at(time / STEP, now).way <= STAND + 0.01;
  }

  const target: [number, number, number] = [0, 0, 0];
  const sum = (p: readonly [number, number, number], share: number) => {
    for (let i = 0; i < 3; i++) target[i] = target[i]! + p[i]! * share;
  };
  /** Looks at the cleaner: the mean over some moments of what `look` asks for. */
  function atCleaner(look: 'cleaner' | 'work' | 'spot', times: readonly number[]): void {
    target.fill(0);
    const share = 1 / times.length;
    for (const time of times) {
      const c = cleanerAt(time);
      if (look === 'spot') sum(c.spot, share);
      else if (look === 'work') {
        sum(c.head, share * 0.55);
        sum(c.spot, share * 0.45);
      } else {
        sum(c.head, share * 0.4);
        sum(c.chest, share * 0.45);
        sum(c.cloth, share * 0.15);
      }
    }
  }

  /** The still looks of the shot in hand, worked out once: whose, and where it looks. */
  let kept = '';
  const held: [number, number, number] = [0, 0, 0];

  /** Writes what `camera` shows into `out`: `time` of the shot from `from` to `to`, `progress` 0 to 1 through it. */
  function view(camera: Camera, from: number, to: number, time: number, progress: number, aspect: number, out: View): View {
    const k = progress * progress * (3 - 2 * progress);
    out.x = camera.from[0] + (camera.to[0] - camera.from[0]) * k;
    out.y = camera.from[1] + (camera.to[1] - camera.from[1]) * k;
    out.z = camera.from[2] + (camera.to[2] - camera.from[2]) * k;
    const { look } = camera;
    if (look === 'car') {
      const car = carAt(time);
      target[0] = car.x;
      target[1] = car.y + 0.55;
      target[2] = car.z;
    } else if (look === 'cleaner') atCleaner(look, [time - 0.35, time, time + 0.35]);
    // From inside the view goes between him and his cloth, and with them.
    else if (camera.inside) atCleaner('work', [time - 0.3, time, time + 0.3]);
    else if (look === 'work' || look === 'spot') {
      const shot = `${camera.id} ${from} ${to}`;
      if (shot !== kept) {
        kept = shot;
        atCleaner(look, [0.1, 0.3, 0.5, 0.7, 0.9].map((share) => from + (to - from) * share));
        [held[0], held[1], held[2]] = target;
      }
      [target[0], target[1], target[2]] = held;
    } else if (look === 'front' || look === 'rear') {
      // The side that is being worked on when the shot begins stays for all of it.
      const pair = look === 'front' ? 0 : 1;
      const corner = working(pair, from + 0.5) ?? working(pair, from + 1.5) ?? plan.pairs[pair].first;
      const { axle, side } = CORNERS[corner]!;
      out.x *= side * GARAGE;
      target[0] = side * 1.2;
      target[1] = 0.6;
      target[2] = axle.z;
    } else if (look === 'hand') {
      // Goes with him, should he be on his way.
      const g = gunnerAt(camera.pair!, time);
      target[0] = g.x;
      target[1] = 1.45;
      target[2] = g.z;
      // Given from where he stands: so far in front of him, so high above the ground, so far to his left.
      const [ahead, up, left] = [out.x, out.y, out.z];
      out.x = g.x + g.faceX * ahead + g.faceZ * left;
      out.y = up;
      out.z = g.z + g.faceZ * ahead - g.faceX * left;
    } else for (let i = 0; i < 3; i++) target[i] = look[i]!;
    [out.tx, out.ty, out.tz] = target;
    if (camera.inside) {
      // The camera rides with the car on its jacks; what it looks at is where it is.
      out.y += carAt(time).lift - LIFT;
    }
    const far = Math.hypot(out.x - out.tx, out.y - out.ty, out.z - out.tz);
    const tall = Math.max(camera.frame[1], camera.frame[0] / aspect);
    out.fov = Math.min(80, Math.max(7, (2 * Math.atan(tall / (2 * far)) * 180) / Math.PI));
    return out;
  }

  const angles: Angle[] = CAMERAS.map((c) => ({ id: c.id, subject: c.subject, pair: c.pair, kinds: c.kinds, preferred: c.preferred, usable: (time) => usable(c, time) }));
  return { angles, view, carAt, cleanerAt, duration: Math.max(summary.duration, summary.release + LEAVE_TIME + RUN_ON) };
}
export type Angles = ReturnType<typeof createAngles>;
