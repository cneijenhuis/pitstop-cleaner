/*
 * How much of the arm is drawn while a hand works, to be tried on the phone: `?hands=a` is the hand alone, its glove closed
 * at the cuff; `?hands=b` keeps a short piece of sleeve that fades out. Without it the whole arm.
 */
export type HandStyle = 'arm' | 'a' | 'b';

export function parseHands(search: string): HandStyle {
  const asked = new URLSearchParams(search).get('hands');
  return asked === 'a' || asked === 'b' ? asked : 'arm';
}

export const HAND_STYLE: HandStyle = parseHands(typeof location === 'undefined' ? '' : location.search);
/** Seconds in which the arm goes as the hand leaves its place at rest, and comes back. */
export const ARM_FADE = 0.15;
/** Where the glove of `a` ends under its closed cuff (mm below the wrist). */
const CUFF_CUT = 21;
type Span = readonly [from: number, to: number];
/** Where the arm of each hand at work begins to fade and is gone (mm below the wrist); that with the bottle sooner, as it is nearer. */
export const FADE: { left: Span; right: Span } = HAND_STYLE === 'a'
  ? { left: [CUFF_CUT, CUFF_CUT + 0.5], right: [CUFF_CUT, CUFF_CUT + 0.5] }
  : { left: [52, 120], right: [85, 215] };
