import { lightingFor, towardsSun } from '../../time-of-day.ts';
import type { LightingParams, Rgb } from '../../time-of-day.ts';

/*
 * The five lights of a race at Loosail, from a white afternoon into the night. They are further apart than those of a real
 * evening: what counts is that each looks different from the others. The sun stands over the wall and sinks there.
 */

type Change = Partial<Omit<LightingParams, 'paint'>> & { paint?: Partial<LightingParams['paint']> };
/** A light like that of all tracks at the hour `like`, but for what is said. */
function light(time: number, like: number, { paint, ...rest }: Change): LightingParams {
  const p = lightingFor(like);
  return { ...p, ...rest, time, paint: { ...p.paint, ...paint } };
}

/** The masts around this track light it white. */
const WHITE: Rgb = [0.8, 0.84, 0.92];

export const HOURS: readonly LightingParams[] = [
  // White sun high up, a sky pale with dust, short hard shadows.
  light(14.5, 18, {
    sunDirection: towardsSun(58, 292),
    sunColor: 0xfffaf0,
    sunIntensity: 6.6,
    skyTop: 0x5c98cc,
    skyMiddle: 0x9cc3da,
    skyLow: 0xd3dedb,
    skyHorizon: 0xece4d0,
    skyGlow: 0x000000,
    clouds: 0,
    fogColor: 0xe0d8c4,
    fogDensity: 0.0032,
    groundColor: 0x8a7d64,
    paint: { sky: [0.52, 0.58, 0.66], sun: [2.05, 1.98, 1.8], bounce: 0.42, shade: 13.4 },
  }),
  // The sun low over the wall: gold on building and ground, long blue shadows, and still some blue above.
  light(17.25, 18, {
    sunDirection: towardsSun(14, 284),
    sunColor: 0xffbc74,
    sunIntensity: 11,
    skyTop: 0x4678b4,
    skyMiddle: 0xa3aeb2,
    skyLow: 0xf3c388,
    skyHorizon: 0xffbd62,
    skyGlow: 0x8a4408,
    clouds: 0.12,
    cloudColor: 0xffc890,
    fogColor: 0xe8b67c,
    fogDensity: 0.0036,
    groundColor: 0x72665c,
    ambientIntensity: 3.6,
    exposure: 1.05,
    dust: 3.6,
    hands: [3, 2.1],
    paint: { sky: [0.38, 0.41, 0.5], sun: [2.5, 1.62, 0.84], bounce: 0.26, lamps: 0.1, shade: 13.4 },
  }),
  // The sun has gone: violet above, orange where it went. The lamps come on.
  light(18 + 1 / 6, 21.75, {
    sunDirection: towardsSun(1, 262),
    sunColor: 0xff8a70,
    sunIntensity: 0.45,
    floodStrength: 0.8,
    ambientIntensity: 1.5,
    dust: 1.7,
    skyTop: 0x4a3c8c,
    skyMiddle: 0x9460a6,
    skyLow: 0xdc7a8c,
    skyHorizon: 0xffa65c,
    skyGlow: 0xa04408,
    clouds: 0.3,
    cloudColor: 0xe87a6a,
    fogColor: 0xa87288,
    paint: { sky: [0.44, 0.33, 0.5], lamps: 0.62 },
  }),
  // Deep blue, with a last strip of turquoise. The floodlights are on, cold in the blue air.
  light(19.25, 1.5, {
    floodColor: 0xc4dcff,
    skyTop: 0x030c24,
    skyMiddle: 0x082348,
    skyLow: 0x125078,
    skyHorizon: 0x4cbcb0,
    fogColor: 0x123a52,
    fogDensity: 0.004,
    paint: { sky: [0.05, 0.1, 0.19], lamps: 0.6, glow: 0.7, night: 0.9, masts: WHITE },
  }),
  // Black sky over the lit lane, whose light now looks warm, and the building in its colours.
  light(23.5, 1.5, {
    floodStrength: 1,
    floodColor: 0xf8eeee,
    skyTop: 0x010102,
    skyMiddle: 0x020204,
    skyLow: 0x05060a,
    skyHorizon: 0x0c0d14,
    fogColor: 0x08090e,
    fogDensity: 0.0022,
    // From so dark a sky nothing comes: this is the light of the masts.
    ambientIntensity: 420,
    paint: { sky: [0.02, 0.024, 0.04], lamps: 0.62, glow: 0.8, night: 1.1, masts: WHITE },
  }),
];
