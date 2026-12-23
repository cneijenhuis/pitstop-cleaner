/*
 * One engine in Web Audio: the wave of its harmonics with a little random pitch and loudness, exhaust noise
 * that pulses with the firing, soft clipping, a filter for distance, and beside it tyres and wind.
 */
import { cycleHz, harmonics } from './motors.ts';
import type { Motor } from './motors.ts';
import { filter, gain, loop, panner } from './nodes.ts';

/** What an engine shares with the others: built once. */
export interface MotorParts {
  noise: AudioBuffer;
  waves: Map<Motor, PeriodicWave>;
  clip: Float32Array<ArrayBuffer>;
}

export function motorParts(noise: AudioBuffer): MotorParts {
  const clip = new Float32Array(1025);
  for (let i = 0; i < clip.length; i++) clip[i] = Math.tanh(2 * ((i / 512) - 1));
  return { noise, waves: new Map(), clip };
}

/** White noise is left this much weaker by the filter at 70 Hz. */
const BLUR_GAIN = 28;

export interface MotorVoice {
  /** Cycles per second. */
  pitch: AudioParam;
  level: AudioParam;
  bright: AudioParam;
  rush: AudioParam;
  pan: AudioParam | null;
  /** Stops it at `at` and takes all its nodes away. */
  stop(at: number): void;
}

export function motorVoice(ctx: BaseAudioContext, parts: MotorParts, motor: Motor, out: AudioNode, at: number, seed: number, ended?: () => void): MotorVoice {
  let wave = parts.waves.get(motor);
  if (!wave) {
    const { real, imag } = harmonics(motor);
    wave = ctx.createPeriodicWave(real, imag);
    parts.waves.set(motor, wave);
  }
  const place = panner(ctx, 0, out);
  const level = gain(ctx, 0, place.input);
  const bright = filter(ctx, 'lowpass', 2000, 0.6, level);
  const formant = filter(ctx, 'peaking', motor.formant, 0.8, bright);
  formant.gain.value = 5.5;
  const body = filter(ctx, 'highpass', 140, 0.7, formant);
  const shaper = ctx.createWaveShaper();
  shaper.curve = parts.clip;
  shaper.connect(body);
  const drive = gain(ctx, 0.9, shaper);

  const osc = ctx.createOscillator();
  osc.setPeriodicWave(wave);
  osc.frequency.value = cycleHz(motor.rpm);
  osc.connect(drive);
  // The exhaust: noise let through in step with the wave.
  const raspy = gain(ctx, 0.7 * motor.rasp, drive);
  const pulses = gain(ctx, 2.6 * motor.rasp, raspy.gain);
  osc.connect(pulses);
  const hiss = filter(ctx, 'bandpass', motor.formant * 1.4, 0.5, raspy);
  const white = loop(ctx, parts.noise, hiss, 1, seed * 1.7, at);

  // No two turns are alike: the noise read very slowly wobbles pitch and loudness.
  const cents = gain(ctx, 38, osc.detune);
  const blur = gain(ctx, motor.rough ? motor.rough * BLUR_GAIN : 0, osc.detune);
  const shake = filter(ctx, 'lowpass', 70, 0.7, blur);
  if (motor.rough) white.connect(shake);
  const tremble = gain(ctx, 0.16, drive.gain);
  const wobble = loop(ctx, parts.noise, cents, 0.0011, seed * 3.1, at);
  wobble.connect(tremble);

  const rush = gain(ctx, 0, place.input);
  const tyres = filter(ctx, 'bandpass', 1300, 0.5, rush);
  white.connect(tyres);
  osc.start(at);

  const nodes = [place.input, level, bright, formant, body, shaper, drive, raspy, pulses, hiss, cents, blur, shake, tremble, rush, tyres];
  osc.onended = () => {
    for (const node of [osc, white, wobble, ...nodes]) node.disconnect();
    ended?.();
  };
  return {
    pitch: osc.frequency,
    level: level.gain,
    bright: bright.frequency,
    rush: rush.gain,
    pan: place.pan,
    stop(when: number) {
      for (const source of [osc, white, wobble]) source.stop(when);
    },
  };
}
