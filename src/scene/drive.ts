import { ARRIVE_TIME, LEAVE_TIME } from '../round/phase.ts';
import type { RoundMoment } from '../round/phase.ts';
import { carLift } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';

/* Where the car is at a moment of the round: it runs along x = 0 towards -z. Pure. */

/** Speed in the pit lane (m/s), and when the driver starts to brake. */
const LANE_SPEED = 16;
const BRAKE_AT = 1.9;
const BRAKE_TIME = ARRIVE_TIME - BRAKE_AT;
/** Shape of the braking: hard at first, soft at the end. */
const FADE = 1.4;
const BRAKE_WAY = (LANE_SPEED * BRAKE_TIME) / (FADE + 1);

/** The car appears this far behind its mark, and is gone this far ahead of it. */
export const ARRIVE_WAY = LANE_SPEED * BRAKE_AT + BRAKE_WAY;
export const LEAVE_WAY = 37;

/** Turn of the body about its middle (rad): nose down under braking, up when it pulls away. */
const DIVE = -0.009;
const SQUAT = 0.007;

export interface CarPlace {
  /** Out of sight before it arrives and after it has left. */
  visible: boolean;
  z: number;
  pitch: number;
  /** Height of the body on its jacks (m). */
  lift: number;
}

const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Writes into `out`, so that nothing is allocated per frame. */
export function carPlace(moment: RoundMoment, plan: StopPlan, out: CarPlace): CarPlace {
  const { phase, t } = moment;
  out.visible = phase !== 'ready' && phase !== 'over';
  out.z = 0;
  out.pitch = 0;
  out.lift = carLift(moment, plan);
  if (phase === 'arriving') {
    // Exactly 0 at the end, so that it stands at its mark to the last digit.
    const left = Math.min(1, Math.max(0, (ARRIVE_TIME - t) / BRAKE_TIME));
    out.z = BRAKE_WAY * left ** (FADE + 1) + LANE_SPEED * Math.min(BRAKE_AT, Math.max(0, BRAKE_AT - t));
    out.pitch = DIVE * smooth(0, 0.15, 1 - left) * smooth(0, 0.35, left);
  } else if (phase === 'leaving') {
    out.z = 0 - LEAVE_WAY * Math.min(1, t / LEAVE_TIME) ** 2;
    out.pitch = SQUAT * smooth(0, 0.3, t) * (1 - 0.6 * smooth(1, 3, t));
  }
  return out;
}
