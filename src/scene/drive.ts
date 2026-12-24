import { ARRIVE_TIME, BRAKE_AT, LEAVE_TIME, RUN_ON } from '../round/phase.ts';
import type { RoundMoment } from '../round/phase.ts';
import { carLift } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import { goneAfter, wayAt, wayPoint } from '../round/way.ts';
import type { WayPoint } from '../round/way.ts';

/* Where the car is at a moment of the round, how it is turned and how its wheels stand. Pure. */

/** Speed in the pit lane (m/s). */
const LANE_SPEED = 16;
const BRAKE_TIME = ARRIVE_TIME - BRAKE_AT;
/** Shape of the braking: hard at first, soft at the end. */
const FADE = 1.4;
const BRAKE_WAY = (LANE_SPEED * BRAKE_TIME) / (FADE + 1);

/** Turn of the body about its middle (rad): nose down under braking, up when it pulls away. */
const DIVE = -0.009;
const SQUAT = 0.007;

export interface CarPlace extends WayPoint {
  /** Out of sight before it arrives and after it has left. */
  visible: boolean;
  pitch: number;
  /** Height of the body on its jacks (m). */
  lift: number;
}

export const newPlace = (): CarPlace => ({ ...wayPoint(), visible: false, pitch: 0, lift: 0 });

const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Writes into `out`, so that nothing is allocated per frame. */
export function carPlace(moment: RoundMoment, plan: StopPlan, out: CarPlace): CarPlace {
  const { phase, t } = moment;
  out.visible = phase !== 'ready' && (phase !== 'over' || t < RUN_ON);
  let way = 0;
  out.pitch = 0;
  out.lift = carLift(moment, plan);
  if (phase === 'arriving') {
    // Exactly 0 at the end, so that it stands at its mark to the last digit.
    const left = Math.min(1, Math.max(0, (ARRIVE_TIME - t) / BRAKE_TIME));
    way = BRAKE_WAY * left ** (FADE + 1) + LANE_SPEED * Math.min(BRAKE_AT, Math.max(0, BRAKE_AT - t));
    out.pitch = DIVE * smooth(0, 0.15, 1 - left) * smooth(0, 0.35, left);
  } else if (phase === 'leaving' || phase === 'over') {
    // It does not vanish in the open: it drives on while the round is already over.
    const gone = phase === 'leaving' ? t : LEAVE_TIME + t;
    way = 0 - goneAfter(gone);
    out.pitch = SQUAT * smooth(0, 0.3, gone) * (1 - 0.6 * smooth(1, 3, gone));
  }
  wayAt(way, out);
  return out;
}
