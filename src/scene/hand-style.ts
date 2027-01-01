/*
 * Prototype: how much of the arm is drawn while a hand works. `?hands=a`: the hand alone, with a closed cuff; `?hands=b`:
 * with a short piece of sleeve that fades out. Without it today's arm.
 */
export type HandStyle = 'arm' | 'a' | 'b';
const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('hands');
export const HAND_STYLE: HandStyle = asked === 'a' || asked === 'b' ? asked : 'arm';
/** Seconds in which the arm goes as the hand leaves its place at rest, and comes back. */
export const ARM_FADE = 0.15;
/** Where the sleeve of `b` begins to fade and where it is gone (mm below the wrist). */
export const SLEEVE_FADE: [number, number] = [85, 215];
/** Where the glove of `a` ends under its closed cuff. */
export const CUFF_CUT = 21;
