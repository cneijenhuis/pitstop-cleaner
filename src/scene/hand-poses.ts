import { RAD } from './hand-mesh.ts';
import type { Frame, V3 } from './hand-mesh.ts';
import { mixPose } from './hand-skeleton.ts';
import type { HandPose } from './hand-skeleton.ts';

/**
 * Left hand round the bottle neck. The angles and the place of the bottle were found by minimising the
 * gaps between the digits and the bottle (contact is checked in hand-grip.test.ts).
 */
export const GRIP_POSE: HandPose = {
  fingers: [
    { flex: [34.1, 34.9, 26.2], splay: 1.7 },
    { flex: [60.2, 77.5, 39.4], splay: -6.5 },
    { flex: [50.7, 78.1, 35.3], splay: -8.6 },
    { flex: [45.2, 56.1, 30], splay: -16.9 },
  ],
  thumb: { out: 22.8, palmar: 46, roll: 111.5, flex: [16.2, 42.7] },
  cup: -1.2,
  web: 18,
};

const PULLED: HandPose = {
  ...GRIP_POSE,
  fingers: [{ flex: [36.3, 58.3, 39.5], splay: 1.7 }, GRIP_POSE.fingers[1], GRIP_POSE.fingers[2], GRIP_POSE.fingers[3]],
};

/** Grip with the trigger pulled by 0..1: only the index finger moves, with the trigger. */
export const gripPose = (pull: number): HandPose => mixPose(GRIP_POSE, PULLED, pull);

/** The bottle's frame (origin at the middle of its base) in the left hand's coordinates, mm. */
export const BOTTLE_IN_HAND: Frame = {
  o: [-177.68, 40.05, -55.86],
  x: [-0.1386, 0.8905, -0.4334],
  y: [0.9707, 0.2089, 0.1187],
  z: [0.1962, -0.4042, -0.8934],
};

/** Right hand lying flat on the cloth. */
export const WIPE_POSE: HandPose = {
  fingers: [
    { flex: [10.5, 14.8, 7], splay: 4 },
    { flex: [6.8, 23.4, 8], splay: 1.5 },
    { flex: [7.9, 17.3, 9], splay: -1.5 },
    { flex: [6.7, 11.9, 8], splay: -10 },
  ],
  thumb: { out: 36, palmar: 3.6, roll: 38, flex: [6, 12.2] },
  cup: 3,
};

/** Right hand closed round the bunched cloth: the grip on the neck, with the index finger closed like the others. */
export const HOLD_POSE: HandPose = {
  fingers: [{ flex: [56, 76, 42], splay: -3 }, GRIP_POSE.fingers[1], GRIP_POSE.fingers[2], GRIP_POSE.fingers[3]],
  thumb: GRIP_POSE.thumb,
  cup: GRIP_POSE.cup,
  web: 10,
};

/** The right hand from the closed grip (0) to lying flat (1). */
export const openPose = (t: number): HandPose => mixPose(HOLD_POSE, WIPE_POSE, t);

/** How the forearm leaves each hand (degrees, see hand-glove.ts). */
export const GRIP_WRIST = { side: -14, back: 0 };
export const HOLD_WRIST = { side: -10, back: 6 };
export const WIPE_WRIST = { side: -14, back: -18 };

/** Height on the bottle that sits in the left placement point: the middle of the fist. */
export const GRIP_HEIGHT = 195;
/** The point of the right hand (mm along the hand) that sits in the right placement point. */
export const WIPE_CENTRE = 105;
/** Turn of the bottle and of the fist with the cloth in camera space: Euler angles in radians, order ZXY. */
export const GRIP_TURN: V3 = [12 * RAD, 42 * RAD, 9 * RAD];
export const HOLD_TURN: V3 = [-6 * RAD, 62 * RAD, 44 * RAD];
