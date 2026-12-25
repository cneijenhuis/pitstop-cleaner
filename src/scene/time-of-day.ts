/** Time-of-day lighting: pure numbers and hex colours, no Three.js objects. */

export const DUSK = 20.5;

export type Rgb = [r: number, g: number, b: number];

export interface LightingParams {
  /** Hours, 0 to 24. */
  time: number;
  /** Unit vector pointing from the scene towards the sun. */
  sunDirection: [number, number, number];
  sunColor: number;
  /** Sun strength in unitless light units; compare with `floodStrength`. The stronger of both throws the shadows. */
  sunIntensity: number;
  skyTop: number;
  /** About 30 and 10 degrees up, and right at the horizon. */
  skyMiddle: number;
  skyLow: number;
  skyHorizon: number;
  /** Light above the horizon on the sun's side, added to the sky. */
  skyGlow: number;
  /** Clouds: how much of the sky, 0 to 1, and their colour. */
  clouds: number;
  cloudColor: number;
  groundColor: number;
  fogColor: number;
  fogDensity: number;
  ambientIntensity: number;
  /** Strength of the garage floodlights in the same units as `sunIntensity`. */
  floodStrength: number;
  floodColor: number;
  /** The pool of light over our box: half its angle (rad), and how soft its edge is. */
  pool: [angle: number, soft: number];
  /** Beside the lamps: the warm light that falls out of our garage, and the cool one from the side of the track. */
  garage: number;
  track: number;
  /** How strongly everything mirrors its surroundings. */
  reflections: number;
  /** Renderer exposure. */
  exposure: number;
  /** How bright the asphalt and concrete of the lane are beside their look at dusk. */
  ground: number;
  /** Headlights and rear lights: 1 as at dusk. */
  headlights: number;
  /** Glow of the rear lights around the leaving car. */
  tail: number;
  /** How brightly dirt on the windscreen shines in the light that falls on it: daylight scatters in it. */
  dust: number;
  /** Light that comes through the cleaner's cloth, seen from inside the car. */
  cloth: number;
  /** The player's hands: strength of the light from above and of that from all around. */
  hands: [key: number, around: number];
  /** Light on what stands around and is drawn without real lights (see `pit/paint.ts`); linear. */
  paint: {
    /** From the sky, from the sun, and thrown back by bright ground. */
    sky: Rgb;
    sun: Rgb;
    bounce: number;
    /** How fast the lamps' light on the ground falls off towards the track: 1 as at dusk. */
    fade: number;
    /** Lamps over the working lane; what is lit at dusk by lamps of its own; and windows, rooms and screens. */
    lamps: number;
    glow: number;
    windows: number;
    /** What is lit at night only: sparks in the stands, the big wheel. */
    night: number;
    /** Colour of the light that falls on the buildings then, where it is not the usual warm one. */
    masts?: Rgb;
    /** 1: things with a light of their own are lit by the day instead. */
    day: number;
    /** Height of the pit building for the shadow it throws (m). */
    shade: number;
  };
}

const unit = (x: number, y: number, z: number): [number, number, number] => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

/** Unit vector to a sun `height` degrees up in the compass `direction`: north is -z, east, the garages' side, is +x. */
export function towardsSun(height: number, direction: number): [number, number, number] {
  const [h, a] = [(height * Math.PI) / 180, (direction * Math.PI) / 180];
  return [Math.cos(h) * Math.sin(a), Math.sin(h), -Math.cos(h) * Math.cos(a)];
}

const DUSK_KEY: LightingParams = {
  time: DUSK,
  sunDirection: unit(-0.9, 0.06, -0.4),
  sunColor: 0xff8a50,
  sunIntensity: 0.4,
  skyTop: 0x234c86,
  skyMiddle: 0x7296c0,
  skyLow: 0xc3c3c4,
  skyHorizon: 0xdca488,
  skyGlow: 0x000000,
  clouds: 0,
  cloudColor: 0xdca488,
  groundColor: 0x14161c,
  fogColor: 0x9a8c84,
  fogDensity: 0.005,
  ambientIntensity: 0.3,
  floodStrength: 1.6,
  floodColor: 0xfff0d6,
  pool: [0.62, 0.75],
  garage: 1,
  track: 1,
  reflections: 1,
  exposure: 1.0,
  ground: 1,
  headlights: 1,
  tail: 0,
  dust: 1,
  cloth: 1,
  hands: [2.7, 1.5],
  paint: { sky: [0.33, 0.37, 0.46], sun: [0, 0, 0], bounce: 0, fade: 1, lamps: 1, glow: 1, windows: 1, night: 0, day: 0, shade: 13.4 },
};

/** Hours whose light is given, in order; between two of them it is mixed. Sun: middle of June, 48 degrees north, summer time. */
const KEYS: readonly LightingParams[] = [
  {
    // Night: lamps, lit garages, sparks of light in the stands.
    time: 1.5,
    sunDirection: towardsSun(-18, 353),
    sunColor: 0x6f86c8,
    sunIntensity: 0.1,
    skyTop: 0x03050c,
    skyMiddle: 0x070b18,
    skyLow: 0x0e1428,
    skyHorizon: 0x1e2440,
    skyGlow: 0x000000,
    clouds: 0,
    cloudColor: 0x0b1020,
    groundColor: 0x0b0d12,
    fogColor: 0x0a0e1c,
    fogDensity: 0.0036,
    ambientIntensity: 16,
    floodStrength: 0.92,
    floodColor: 0xd4e2ff,
    pool: [0.46, 1],
    garage: 1.5,
    track: 4,
    reflections: 0.7,
    exposure: 0.95,
    ground: 1,
    headlights: 1.4,
    tail: 0.55,
    dust: 1.35,
    cloth: 0.3,
    hands: [1.9, 0.75],
    paint: { sky: [0.035, 0.045, 0.085], sun: [0, 0, 0], bounce: 0, fade: 2.2, lamps: 0.5, glow: 0.5, windows: 1.7, night: 1.4, day: 0, shade: 13.4 },
  },
  {
    // Dawn: cold and blue, orange behind the garages, which throw a long shadow.
    time: 6 + 1 / 3,
    sunDirection: towardsSun(2, 56),
    sunColor: 0xffa060,
    sunIntensity: 0,
    skyTop: 0x2c5a9c,
    skyMiddle: 0x7098d0,
    skyLow: 0xb4b4cc,
    skyHorizon: 0xf4b088,
    skyGlow: 0xd8641c,
    clouds: 0.34,
    cloudColor: 0xe8b098,
    groundColor: 0x344462,
    fogColor: 0xaaaac6,
    fogDensity: 0.0088,
    ambientIntensity: 6.5,
    floodStrength: 0.16,
    floodColor: 0xfff0d6,
    pool: [0.62, 0.75],
    garage: 1.5,
    track: 1,
    reflections: 1.6,
    exposure: 0.92,
    ground: 1.4,
    headlights: 1.1,
    tail: 0.35,
    dust: 1.9,
    cloth: 0.6,
    hands: [0.7, 2.7],
    paint: { sky: [0.4, 0.55, 0.86], sun: [4.6, 1.9, 0.55], bounce: 0.08, fade: 1, lamps: 0.05, glow: 0.05, windows: 0.9, night: 0, day: 0.55, shade: 7 },
  },
  {
    // Noon: hard and bright. The sun stands high over the garages; their shadow is kept off the box.
    time: 12.5,
    sunDirection: towardsSun(60, 136),
    sunColor: 0xfff6e8,
    sunIntensity: 7,
    skyTop: 0x2566b8,
    skyMiddle: 0x5b9ae0,
    skyLow: 0x9cc6ee,
    skyHorizon: 0xc6def2,
    skyGlow: 0x000000,
    clouds: 0.42,
    cloudColor: 0xffffff,
    groundColor: 0x6f6b62,
    fogColor: 0xbdd3e8,
    fogDensity: 0.0022,
    ambientIntensity: 3.4,
    floodStrength: 0.1,
    floodColor: 0xfff0d6,
    pool: [0.62, 0.75],
    garage: 1,
    track: 1,
    reflections: 1,
    exposure: 0.92,
    ground: 0.78,
    headlights: 0.35,
    tail: 0,
    dust: 1.5,
    cloth: 1.15,
    hands: [3.4, 1.9],
    paint: { sky: [0.5, 0.6, 0.78], sun: [1.9, 1.84, 1.7], bounce: 0.35, fade: 1, lamps: 0.04, glow: 0, windows: 0.32, night: 0, day: 1, shade: 3 },
  },
  {
    // Late afternoon: warm and clear, from the side of the track.
    time: 18,
    sunDirection: towardsSun(37, 265),
    sunColor: 0xffdcaa,
    sunIntensity: 7,
    skyTop: 0x3f7cc4,
    skyMiddle: 0x8ab2d6,
    skyLow: 0xbcd2e2,
    skyHorizon: 0xf0dcb8,
    skyGlow: 0x4a3208,
    clouds: 0.22,
    cloudColor: 0xfff0d8,
    groundColor: 0x6e6250,
    fogColor: 0xcfcdc2,
    fogDensity: 0.003,
    ambientIntensity: 3,
    floodStrength: 0.15,
    floodColor: 0xfff0d6,
    pool: [0.62, 0.75],
    garage: 1,
    track: 1,
    reflections: 1,
    exposure: 1.0,
    ground: 1,
    headlights: 0.5,
    tail: 0,
    dust: 1.7,
    cloth: 1.1,
    hands: [3.2, 1.7],
    paint: { sky: [0.44, 0.5, 0.62], sun: [1.75, 1.42, 0.98], bounce: 0.3, fade: 1, lamps: 0.08, glow: 0, windows: 0.4, night: 0, day: 1, shade: 13.4 },
  },
  DUSK_KEY,
  {
    // The last light: the sky burns where the sun has just gone.
    time: 21.75,
    sunDirection: towardsSun(1, 304),
    sunColor: 0xff6a3a,
    sunIntensity: 0.8,
    skyTop: 0x16244c,
    skyMiddle: 0x4a4a74,
    skyLow: 0xa8646a,
    skyHorizon: 0xf08a4c,
    skyGlow: 0x8a3a08,
    clouds: 0.42,
    cloudColor: 0xe07a58,
    groundColor: 0x101218,
    fogColor: 0x70504e,
    fogDensity: 0.005,
    ambientIntensity: 0.7,
    floodStrength: 1.05,
    floodColor: 0xffe6c0,
    pool: [0.62, 0.75],
    garage: 1.2,
    track: 1.8,
    reflections: 1.5,
    exposure: 0.95,
    ground: 1,
    headlights: 1.3,
    tail: 0.45,
    dust: 1.35,
    cloth: 0.6,
    hands: [2.1, 1.4],
    paint: { sky: [0.22, 0.18, 0.25], sun: [1.3, 0.42, 0.12], bounce: 0, fade: 1.25, lamps: 0.75, glow: 0.8, windows: 1.15, night: 0.45, day: 0, shade: 13.4 },
  },
];

const HEX = ['sunColor', 'skyTop', 'skyMiddle', 'skyLow', 'skyHorizon', 'skyGlow', 'cloudColor', 'groundColor', 'fogColor', 'floodColor'];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpHex(a: number, b: number, t: number): number {
  const ch = (shift: number) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

function mix<V>(a: V, b: V, t: number, name = ''): V {
  if (typeof a === 'number') return (HEX.includes(name) ? lerpHex : lerp)(a, b as number, t) as V;
  if (Array.isArray(a)) return a.map((v, i) => lerp(v, (b as number[])[i]!, t)) as V;
  return Object.fromEntries(Object.entries(a as object).map(([k, v]) => [k, mix(v, (b as Record<string, unknown>)[k], t, k)])) as V;
}

/** The light of an hour at a track that brings lights of its own: those exactly at their hours, that of all tracks otherwise. */
export const lightAt = (hours: number, own: readonly LightingParams[] = []): LightingParams => structuredClone(own.find((k) => k.time === hours)) ?? lightingFor(hours);

/** Lighting for a time of day in hours (0 to 24; values outside wrap). Pure and deterministic. */
export function lightingFor(hours: number): LightingParams {
  const time = ((hours % 24) + 24) % 24;
  const next = KEYS.findIndex((k) => k.time >= time);
  const b = KEYS[Math.max(0, next)]!;
  if (b.time === time) return structuredClone(b);
  const a = KEYS.at(next < 1 ? -1 : next - 1)!;
  const span = (b.time - a.time + 24) % 24;
  const p = mix(a, b, ((time - a.time + 24) % 24) / span);
  p.sunDirection = unit(...p.sunDirection);
  p.time = time;
  return p;
}

export function duskLighting(): LightingParams {
  return lightingFor(DUSK);
}
