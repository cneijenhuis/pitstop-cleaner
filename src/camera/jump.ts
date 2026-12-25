import type { Vec3 } from './math.ts';
import type { Pose } from './pose.ts';
import { clamp, lerp, smoothstep } from './math.ts';
import { GARAGE } from '../sides.ts';
import { onShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';

/*
 * The way onto the hood and back: two steps between the standing place and the front corner of the car, and a low hop
 * between there and the hood. Both ways are the same one, seen from either end.
 */

export type JumpTo = 'hood' | 'standing';

/** Seconds it takes with nobody in the way, and if one hurries to be past before somebody comes. */
export const JUMP_TIME: Readonly<Record<JumpTo, number>> = { hood: 1.1, standing: 0.9 };
export const JUMP_HURRY: Readonly<Record<JumpTo, number>> = { hood: 0.8, standing: 0.7 };
/** The longest the player lets somebody pass (s). */
export const JUMP_WAIT = 0.6;
/** Where along the way that time is spent: before the car, a short step; on the hood, before going down (progress). */
const SLOW: Readonly<Record<JumpTo, readonly [number, number]>> = { hood: [0.05, 0.33], standing: [0, 0.22] };

/** Where the eyes are when the feet leave the ground, and the point the hop is bent towards: outside the board that is held before the nose. */
const TAKE_OFF = { x: 0, y: 1.6, z: 0 };
const BEND = { x: 0, z: 0 };
onShape((shape) => {
  const { wide, long } = fitOf(shape);
  Object.assign(TAKE_OFF, { x: GARAGE * (1.22 + wide), z: -2.62 - long });
  Object.assign(BEND, { x: GARAGE * (0.78 + wide), z: -1.85 - long });
});
/** Share of the length of the way that is walked, and of its time spent on getting going and on stopping. */
const WALKED = 0.42;
const RAMP = 0.16;
/** The hop: how far the eyes rise above the line between its ends (m). The steps: how far they sink with each. */
const HOP = 0.3;
const TREAD = 0.025;

/**
 * The eyes turn sideways only from this share of the time on (seen on the way up): until then the glass moves away to
 * the right, and turning to the front would push it out of an upright picture. They nod all the way.
 */
const TURNS = 0.38;
const TURN_RAMP = 0.18;

/** Even speed with a soft start and end. */
function evenly(t: number, ramp = RAMP): number {
  const c = 1 - ramp;
  if (t < ramp) return (t * t) / (2 * ramp * c);
  if (t > 1 - ramp) return 1 - ((1 - t) * (1 - t)) / (2 * ramp * c);
  return (t - ramp / 2) / c;
}

/**
 * Progress 0 to 1 of a jump that takes `duration` in all, `elapsed` seconds into it. What it takes longer than usual is
 * spent before the way of the others is crossed; the hop is never slower.
 */
export function jumpProgress(to: JumpTo, elapsed: number, duration = JUMP_TIME[to]): number {
  if (elapsed <= 0) return 0;
  if (elapsed >= duration) return 1;
  const usual = JUMP_TIME[to];
  const extra = duration - usual;
  if (extra <= 0) return elapsed / duration;
  const [from, until] = SLOW[to];
  let [low, high] = [0, 1];
  for (let i = 0; i < 30; i++) {
    const p = (low + high) / 2;
    if (usual * p + extra * smoothstep((p - from) / (until - from)) < elapsed) low = p;
    else high = p;
  }
  return high;
}

/** Share of the length of the way between the standing place (0) and the hood (1), whichever way it is gone. */
export function wayAlong(to: JumpTo, progress: number): number {
  const way = evenly(clamp(progress, 0, 1));
  return to === 'hood' ? way : 1 - way;
}

/** How much of the way is behind the feet's leaving the ground, seen from beside the car: 0 on the ground, 1 on the hood. */
export const onCar = (to: JumpTo, progress: number): number => smoothstep((wayAlong(to, progress) - WALKED) / (1 - WALKED));

/** Pose along the jump for progress 0 to 1. `calm`: without the nod of the steps. */
export function jumpPose(from: Pose, to: Pose, progress: number, calm = false): Pose {
  const t = clamp(progress, 0, 1);
  // The hood is nearer to the middle of the car than anywhere beside it.
  const up = to.position.z > from.position.z;
  const [ground, hood] = up ? [from.position, to.position] : [to.position, from.position];
  const way = up ? evenly(t) : 1 - evenly(t);
  const [low, high] = up ? [from, to] : [to, from];
  const k = up ? t : 1 - t;
  const turned = evenly(clamp((k - TURNS) / (1 - TURNS), 0, 1), TURN_RAMP);
  return {
    position: along(ground, hood, way, calm),
    yaw: lerp(low.yaw, high.yaw, turned),
    pitch: lerp(low.pitch, high.pitch, evenly(k, TURN_RAMP)),
  };
}

function along(ground: Vec3, hood: Vec3, way: number, calm: boolean): Vec3 {
  if (way <= WALKED) {
    const k = way / WALKED;
    // Down into the knees before the hop.
    const y = lerp(ground.y, TAKE_OFF.y, smoothstep((k - 0.45) / 0.55));
    return { x: lerp(ground.x, TAKE_OFF.x, k), y: y - (calm ? 0 : TREAD * Math.sin(2 * Math.PI * k) ** 2), z: lerp(ground.z, TAKE_OFF.z, k) };
  }
  const k = (way - WALKED) / (1 - WALKED);
  const bent = (a: number, b: number, c: number) => (1 - k) * (1 - k) * a + 2 * k * (1 - k) * b + k * k * c;
  return {
    x: bent(TAKE_OFF.x, BEND.x, hood.x),
    y: lerp(TAKE_OFF.y, hood.y, smoothstep(k)) + HOP * (4 * k * (1 - k)) ** 1.5,
    z: bent(TAKE_OFF.z, BEND.z, hood.z),
  };
}
