/* What the round tells the scene, the sounds and the display. */

/**
 * ready: the pit box is empty and waits for a tap. arriving: the car drives in. stopped: it stands at its mark,
 * until the crew is done and the player is off. leaving: it drives away. over: the box is empty again.
 */
export type RoundPhase = 'ready' | 'arriving' | 'stopped' | 'leaving' | 'over';

/** Seconds the car takes to drive in and stand still, and to drive out of sight. */
export const ARRIVE_TIME = 4;
/** When the driver starts to brake (s into the arrival), seen and heard. */
export const BRAKE_AT = 1.9;
export const LEAVE_TIME = 3;
/** Seconds the car is still seen driving on when the round is over, and heard fading. */
export const RUN_ON = 2;

export interface RoundMoment {
  phase: RoundPhase;
  /** Seconds since the phase began. */
  t: number;
  /** Seconds the crew works, from the moment the car stands still: they are done when `t` of 'stopped' reaches it. */
  stop: number;
  /** Seed of the stop: what goes wrong for the crew comes from it (see `stopPlan`). 0 where not said. */
  seed?: number;
  /** When the player began to hop off for the last time (s of 'stopped'), once they have. */
  off?: number;
  /** The player is on the car, or on the way onto it. */
  aboard?: boolean;
}
