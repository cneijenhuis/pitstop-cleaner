/* What happened in a recorded stop, and when, in seconds from the moment the car begins to drive in. Pure. */
import { STEP } from '../engine/loop.ts';
import { ARRIVE_TIME, LEAVE_TIME, RUN_ON } from '../round/phase.ts';
import { Round } from '../round/round.ts';
import { stopPlan } from '../round/stop-plan.ts';
import type { Span, StopPlan } from '../round/stop-plan.ts';
import { HOP_OFF, JUMP } from './recording.ts';
import type { Recording } from './recording.ts';
import { stepsOf } from './player.ts';

export interface Summary {
  /** The end of the replay: the car has driven on. */
  duration: number;
  /** When the car stands, when the crew is done by the plan, and when it is released. */
  arrived: number;
  done: number;
  release: number;
  /** When the player stumbled, or null. */
  stumble: number | null;
  /** When each jump onto the car began, and each jump off it. */
  jumps: number[];
  hops: number[];
  /** On the hood, from landing to jumping off. */
  hood: Span[];
  /** The crew's work on the wheels. */
  wheels: Span[];
  /** How much the player did with the tools between two times: squirts, and metres wiped. */
  activity(from: number, to: number): number;
}

const NOTHING = { coverage: 0, quality: 1, zoneCoverage: 0, restCoverage: 0 };

export const wheelWork = (plan: StopPlan, arrived: number): Span[] => plan.wheels.flatMap((w) => [
  { from: arrived + w.loosen.from, to: arrived + w.off.to },
  { from: arrived + w.on.from, to: arrived + w.tighten.to },
]);

export function summarize(recording: Recording): Summary {
  const { settings } = recording;
  const round = new Round(settings, () => NOTHING);
  round.start();
  const jumps: number[] = [];
  const hops: number[] = [];
  const hood: Span[] = [];
  let stumble: number | null = null;
  let release = ARRIVE_TIME + settings.stop;
  let at = 'standing';
  let landed: number | null = null;
  const sum = new Float64Array(recording.steps + 1);
  const [here, last] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  let wiped = false;
  for (let i = 0; i < recording.steps; i++) {
    const time = i * STEP;
    const events = recording.events(i);
    if (events & JUMP) {
      if (stumble === null && round.phase === 'arriving') stumble = time;
      round.jump();
    }
    if (events & HOP_OFF) round.hopOff();
    const phase = round.phase;
    round.step(STEP);
    if (phase !== 'leaving' && round.phase === 'leaving') release = time;
    const stance = round.stance;
    const now = stance.at === 'jumping' ? `to ${stance.to}` : stance.at;
    if (now !== at) {
      if (now === 'to hood') jumps.push(time);
      if (now === 'to standing') hops.push(time);
      if (now === 'hood') landed = time;
      else if (landed !== null) {
        hood.push({ from: landed, to: time });
        landed = null;
      }
      at = now;
    }
    const action = recording.action(i);
    let done = 0;
    if (action === 'spray' && (i === 0 || recording.action(i - 1) !== 'spray')) done = 1;
    const wiping = action === 'wipe' && recording.aim(i, here);
    if (wiping) {
      if (wiped) done += Math.hypot(here.x - last.x, here.y - last.y) / 1000;
      last.x = here.x;
      last.y = here.y;
    }
    wiped = wiping;
    sum[i + 1] = sum[i]! + done;
  }
  if (landed !== null) hood.push({ from: landed, to: release });
  const index = (t: number) => Math.min(recording.steps, Math.max(0, Math.round(t / STEP)));
  return {
    duration: Math.max(stepsOf(recording) * STEP, release + LEAVE_TIME + RUN_ON),
    arrived: ARRIVE_TIME,
    done: ARRIVE_TIME + settings.stop,
    release,
    stumble,
    jumps,
    hops,
    hood,
    wheels: wheelWork(stopPlan(settings.stop), ARRIVE_TIME),
    activity: (from, to) => sum[index(to)]! - sum[index(from)]!,
  };
}
