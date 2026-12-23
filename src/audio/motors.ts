/*
 * The engines as numbers: how often they fire and which harmonics they have. The wave's period is one cycle,
 * two turns of the crankshaft, so harmonic `cylinders` is the firing frequency and those between are the half
 * orders that make it growl. Pure.
 */
import { mulberry32 } from '../dirt/random.ts';
import type { EngineKind } from './schedule.ts';

export interface Motor {
  cylinders: number;
  /** Usual revs per minute at speed. */
  rpm: number;
  /** Share of rough exhaust noise, pulsing with the firing. */
  rasp: number;
  /** A broad resonance of the exhaust (Hz). */
  formant: number;
  /** Fast, irregular wavering of the pitch (cents): blurs the harmonics, which sound like an organ when clean. */
  rough?: number;
}

export const MOTORS: Record<EngineKind, Motor> = {
  // A deep V8 GT.
  v8: { cylinders: 8, rpm: 7000, rasp: 0.45, formant: 900 },
  // A hoarse turbocharged V6 prototype.
  v6: { cylinders: 6, rpm: 7800, rasp: 0.9, formant: 1500 },
  // A high one with ten cylinders.
  v10: { cylinders: 10, rpm: 8600, rasp: 0.3, formant: 2100 },
};

/** Cycles per second at these revs. */
export const cycleHz = (rpm: number) => rpm / 120;
export const firingHz = (motor: Motor, rpm: number) => cycleHz(rpm) * motor.cylinders;

const HARMONICS = 160;

/** Cosine and sine parts of one cycle; the phases are scattered, so that it is no train of clicks. */
export function harmonics(motor: Motor): { real: Float32Array<ArrayBuffer>; imag: Float32Array<ArrayBuffer> } {
  const random = mulberry32(motor.cylinders);
  const real = new Float32Array(HARMONICS);
  const imag = new Float32Array(HARMONICS);
  const firing = motor.cylinders;
  for (let n = 1; n < HARMONICS; n++) {
    const order = n % firing === 0 ? 1 : n % (firing / 2) === 0 ? 0.55 : n % 2 === 0 ? 0.3 : 0.18;
    const fall = n <= firing ? (n / firing) ** 0.5 : (n / firing) ** -0.65;
    const amount = order * fall * (0.7 + 0.6 * random());
    const phase = random() * 2 * Math.PI;
    real[n] = amount * Math.cos(phase);
    imag[n] = amount * Math.sin(phase);
  }
  return { real, imag };
}
