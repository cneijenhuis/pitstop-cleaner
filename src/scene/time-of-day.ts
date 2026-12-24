/** Time-of-day lighting: pure numbers and hex colours, no Three.js objects. */

export const DUSK = 20.5;

export interface LightingParams {
  /** Hours, 0 to 24. */
  time: number;
  /** Unit vector pointing from the scene towards the sun. */
  sunDirection: [number, number, number];
  sunColor: number;
  /** Sun strength in unitless light units; compare with `floodStrength`. */
  sunIntensity: number;
  skyTop: number;
  /** About 30 and 10 degrees up, and right at the horizon. */
  skyMiddle: number;
  skyLow: number;
  skyHorizon: number;
  groundColor: number;
  fogColor: number;
  fogDensity: number;
  ambientIntensity: number;
  /** Strength of the garage floodlights in the same units as `sunIntensity`. */
  floodStrength: number;
  floodColor: number;
  /** Renderer exposure. */
  exposure: number;
}

const DAY: LightingParams = {
  time: 12,
  sunDirection: [-0.35, 0.8, 0.45],
  sunColor: 0xfff1d6,
  sunIntensity: 3.2,
  skyTop: 0x4f8fd6,
  skyMiddle: 0x86b2e2,
  skyLow: 0xa9cbec,
  skyHorizon: 0xbcd8f0,
  groundColor: 0x6b6f72,
  fogColor: 0xa9c6e0,
  fogDensity: 0.006,
  ambientIntensity: 0.9,
  floodStrength: 0.15,
  floodColor: 0xfff0d0,
  exposure: 0.85,
};

const DUSK_PRESET: LightingParams = {
  time: DUSK,
  sunDirection: [-0.9, 0.06, -0.4],
  sunColor: 0xff8a50,
  sunIntensity: 0.4,
  skyTop: 0x234c86,
  skyMiddle: 0x7296c0,
  skyLow: 0xc3c3c4,
  skyHorizon: 0xdca488,
  groundColor: 0x14161c,
  fogColor: 0x9a8c84,
  fogDensity: 0.005,
  ambientIntensity: 0.3,
  floodStrength: 1.6,
  floodColor: 0xfff0d6,
  exposure: 1.0,
};

const NIGHT: LightingParams = {
  time: 24,
  sunDirection: [-0.9, -0.2, -0.4],
  sunColor: 0x6f86c8,
  sunIntensity: 0.12,
  skyTop: 0x05070f,
  skyMiddle: 0x090d1a,
  skyLow: 0x0d1223,
  skyHorizon: 0x10162b,
  groundColor: 0x0b0d12,
  fogColor: 0x0a0e1c,
  fogDensity: 0.02,
  ambientIntensity: 0.3,
  floodStrength: 2.0,
  floodColor: 0xfff0d6,
  exposure: 1.2,
};


function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(a: number, b: number, t: number): number {
  const ch = (shift: number) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

function mix(a: LightingParams, b: LightingParams, t: number, time: number): LightingParams {
  const dir = a.sunDirection.map((v, i) => lerp(v, b.sunDirection[i] ?? 0, t));
  const len = Math.hypot(dir[0] ?? 0, dir[1] ?? 0, dir[2] ?? 0) || 1;
  return {
    time,
    sunDirection: [(dir[0] ?? 0) / len, (dir[1] ?? 0) / len, (dir[2] ?? 0) / len],
    sunColor: lerpHex(a.sunColor, b.sunColor, t),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    skyTop: lerpHex(a.skyTop, b.skyTop, t),
    skyMiddle: lerpHex(a.skyMiddle, b.skyMiddle, t),
    skyLow: lerpHex(a.skyLow, b.skyLow, t),
    skyHorizon: lerpHex(a.skyHorizon, b.skyHorizon, t),
    groundColor: lerpHex(a.groundColor, b.groundColor, t),
    fogColor: lerpHex(a.fogColor, b.fogColor, t),
    fogDensity: lerp(a.fogDensity, b.fogDensity, t),
    ambientIntensity: lerp(a.ambientIntensity, b.ambientIntensity, t),
    floodStrength: lerp(a.floodStrength, b.floodStrength, t),
    floodColor: lerpHex(a.floodColor, b.floodColor, t),
    exposure: lerp(a.exposure, b.exposure, t),
  };
}

/** Lighting for a time of day in hours (0 to 24; values outside wrap). Pure and deterministic. */
export function lightingFor(hours: number): LightingParams {
  const t = ((hours % 24) + 24) % 24;
  // Keyframes at 12 (day), 20.5 (dusk) and 24 (night); before noon the night set is reused as dawn.
  if (t >= DAY.time && t < DUSK_PRESET.time) {
    return mix(DAY, DUSK_PRESET, (t - DAY.time) / (DUSK_PRESET.time - DAY.time), t);
  }
  if (t >= DUSK_PRESET.time) {
    return mix(DUSK_PRESET, NIGHT, (t - DUSK_PRESET.time) / (NIGHT.time - DUSK_PRESET.time), t);
  }
  return mix(NIGHT, DAY, t / DAY.time, t);
}

export function duskLighting(): LightingParams {
  return lightingFor(DUSK);
}

