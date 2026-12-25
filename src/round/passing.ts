/*
 * Who is in the way when the player gets onto the car or off it: the front pair goes round the nose. How long the
 * player takes follows from the timetable alone, so that the same settings and inputs give the same round on any screen.
 */
import { carShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';
import { JUMP_HURRY, JUMP_TIME, JUMP_WAIT, jumpPose, jumpProgress } from '../camera/jump.ts';
import type { JumpTo } from '../camera/jump.ts';
import { STAND_POSITION, standingPose } from '../camera/pose.ts';
import type { Pose } from '../camera/pose.ts';
import { carrierKeys, gunnerKeys } from '../scene/crew-plan.ts';
import type { Key } from '../scene/crew-plan.ts';
import { walkRoot } from '../scene/crew-walk.ts';
import type { Spot } from '../scene/crew-walk.ts';
import type { StopPlan } from './stop-plan.ts';

/** Between the player and the middle of somebody else, or of a wheel he carries, on the ground (m). */
const ROOM = 0.68;
/** The middle of a carried wheel is this far before him (m). */
const CARRIED = 0.45;
const TICK = 0.04;
/** Tried in this order: as usual, then what differs least. */
const EXTRA = [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, 0.5, 0.6];

/** Both ends of the way on a narrow and on a wide screen (see `standingPose`, `hoodPoseFor`). */
export function ways(): readonly (readonly [Pose, Pose])[] {
  const { glassY, glassZ } = fitOf(carShape());
  return [
    [standingPose(0.46), { position: { x: 0, y: 1.3 + glassY, z: -1.41 + glassZ }, yaw: 0, pitch: 0 }],
    [{ ...standingPose(1), position: STAND_POSITION }, { position: { x: 0, y: 1.16 + glassY, z: -1.26 + glassZ }, yaw: 0, pitch: 0 }],
  ];
}

/** Where somebody is at `t`, into `out`. */
function placeAt(keys: readonly Key[], t: number, out: Spot): void {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1]!.t <= t) i++;
  const [a, b] = [keys[i]!, keys[i + 1]!];
  if (b.walk) return walkRoot(b.walk, Math.min(b.walk.time, Math.max(0, t - a.t)), out);
  const u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1)));
  const k = u * u * (3 - 2 * u);
  out.x = a.x + (b.x - a.x) * k;
  out.z = a.z + (b.z - a.z) * k;
  out.yaw = a.yaw + (b.yaw - a.yaw) * k;
}

/** Tells how long a jump takes that begins at `t` (s of 'stopped'), so that nobody is run into. */
export function passing(plan: StopPlan): (to: JumpTo, t: number) => number {
  const people = [gunnerKeys(0, plan), carrierKeys(0, plan)];
  const spot: Spot = { x: 0, z: 0, yaw: 0 };
  const both = ways();
  return (to, t) => {
    const longest = JUMP_TIME[to] + JUMP_WAIT;
    // Their places first: x and z, of both and of the wheel.
    const others: number[] = [];
    for (let s = 0; s <= longest + TICK; s += TICK) for (const keys of people) {
      placeAt(keys, t + s, spot);
      others.push(spot.x, spot.z);
      if (keys === people[1]) others.push(spot.x + CARRIED * Math.sin(spot.yaw), spot.z + CARRIED * Math.cos(spot.yaw));
    }
    let [best, most] = [JUMP_TIME[to], -1];
    for (const extra of EXTRA) {
      const duration = JUMP_TIME[to] + extra;
      if (duration < JUMP_HURRY[to] - 1e-9) continue;
      let room = Infinity;
      for (const [ground, hood] of both) for (let n = 0; n * TICK <= duration; n++) {
        const p = jumpProgress(to, n * TICK, duration);
        const { x, z } = (to === 'hood' ? jumpPose(ground, hood, p) : jumpPose(hood, ground, p)).position;
        for (let k = 0; k < 6; k += 2) room = Math.min(room, Math.hypot(others[n * 6 + k]! - x, others[n * 6 + k + 1]! - z));
      }
      if (room >= ROOM) return duration;
      if (room > most) [best, most] = [duration, room];
    }
    return best;
  };
}
