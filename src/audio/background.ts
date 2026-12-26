/*
 * The constant bed: the crowd in the grandstand across the main straight, work and murmur from the
 * garages, and single events from both, after the schedule.
 */
import { mulberry32 } from '../dirt/random.ts';
import { filter, gain, keep, loop, panner, release } from './nodes.ts';
import type { Kept } from './nodes.ts';
import { clank, gun, putDown } from './samples.ts';
import { eventSchedule } from './schedule.ts';
import type { PitEvent } from './schedule.ts';
import { GARAGE, TRACK } from '../sides.ts';
import { sidePan } from './stereo.ts';

/** Events and wandering are planned this far ahead (s). */
const AHEAD = 0.3;
/** Bands of the crowd: middle (Hz), width, pace of the noise, gain. */
const CROWD = [
  [420, 0.8, 0.83, 0.3],
  [700, 0.9, 1.07, 0.34],
  [1150, 0.9, 1.19, 0.3],
  [1900, 1, 0.91, 0.17],
] as const;

export class Background {
  private readonly crowd: { level: GainNode; band: BiquadFilterNode; base: number; hz: number; next: number }[];
  private readonly sides: { side: number; pan: AudioParam | null }[] = [];
  private readonly events: AudioNode;
  private readonly samples: Record<'gun' | 'clank' | 'putdown', AudioBuffer>;
  private readonly next: () => PitEvent;
  private event: PitEvent;
  private readonly random: () => number;
  private yaw = Number.NaN;

  constructor(private readonly ctx: BaseAudioContext, noise: AudioBuffer, out: AudioNode, private readonly start: number, seed: number, kept?: Kept) {
    this.random = mulberry32(seed ^ 0x0bac);
    this.next = eventSchedule(seed);
    this.event = this.next();
    const make = (name: string, sample: (rate: number) => Float32Array<ArrayBuffer>) => keep(kept, ctx, `far ${name}`, () => sample(ctx.sampleRate));
    this.samples = { gun: make('gun', gun), clank: make('clank', clank), putdown: make('putdown', putDown) };

    const side = (towards: number) => {
      const p = panner(ctx, 0, out);
      this.sides.push({ side: towards, pan: p.pan });
      return p.input;
    };
    // The crowd, muffled by its distance.
    const stand = filter(ctx, 'lowpass', 2500, 0.7, side(TRACK));
    this.crowd = CROWD.map(([hz, q, rate, base], i) => {
      const level = gain(ctx, base, stand);
      // A crowd is never even: each band surges on its own.
      const surge = gain(ctx, 1, level);
      const band = filter(ctx, 'bandpass', hz, q, surge);
      loop(ctx, noise, band, rate, i * 2.7, start);
      loop(ctx, noise, gain(ctx, 0.5, surge.gain), 0.00009 * (1 + i * 0.3), i * 1.9, start);
      return { level, band, base, hz, next: start };
    });

    // The garages: a low hum, and murmur that rises and falls like talk without words.
    const garage = side(GARAGE);
    loop(ctx, noise, filter(ctx, 'lowpass', 260, 0.7, gain(ctx, 0.3, garage)), 0.77, 5, start);
    for (const [hz, base, pace, offset] of [[560, 0.2, 0.00016, 3], [1350, 0.09, 0.00021, 7]] as const) {
      const talk = gain(ctx, base, garage);
      loop(ctx, noise, filter(ctx, 'bandpass', hz, 1.1, talk), 0.94, offset, start);
      loop(ctx, noise, gain(ctx, base * 1.5, talk.gain), pace, offset + 1, start);
    }

    // Events come muffled, with a short echo off the garage walls.
    const thrown = side(GARAGE);
    const muffle = filter(ctx, 'lowpass', 2400, 0.7, thrown);
    const echo = ctx.createDelay(0.5);
    echo.delayTime.value = 0.13;
    const back = gain(ctx, 0.35, echo);
    muffle.connect(echo);
    echo.connect(back);
    echo.connect(thrown);
    this.events = muffle;
  }

  update(now: number, yaw: number): void {
    if (yaw !== this.yaw) {
      for (const s of this.sides) s.pan?.setTargetAtTime(sidePan(s.side, yaw), now, 0.08);
      this.yaw = yaw;
    }
    for (const band of this.crowd) {
      if (now + AHEAD < band.next) continue;
      band.level.gain.setTargetAtTime(band.base * (0.6 + 0.8 * this.random()), Math.max(now, band.next), 0.5);
      band.next = now + 0.8 + 2 * this.random();
    }
    while (this.start + this.event.at < now + AHEAD) {
      const at = this.start + this.event.at;
      if (at > now - 0.3) this.play(this.event, Math.max(now, at));
      this.event = this.next();
    }
  }

  /** The crowd: its upper bands swell and rise a little, then settle again. */
  cheer(at: number, strength: number, length: number): void {
    this.crowd.forEach((band, i) => {
      if (!i) return;
      band.level.gain.cancelScheduledValues(at);
      band.level.gain.setTargetAtTime(band.base * (1.6 + 1.4 * strength), at, 0.45);
      band.band.frequency.setTargetAtTime(band.hz * 1.18, at, 0.6);
      band.band.frequency.setTargetAtTime(band.hz, at + length, 0.8);
      band.next = at + length;
    });
  }

  private play(event: PitEvent, at: number): void {
    const { kind, strength, length, side } = event;
    if (kind === 'cheer') return this.cheer(at, strength, length);
    const source = this.ctx.createBufferSource();
    source.buffer = this.samples[kind];
    source.playbackRate.value = 0.85 + 0.15 * (side + 1);
    const level = gain(this.ctx, (kind === 'gun' ? 0.3 : 0.4) * strength, this.events);
    source.connect(level);
    source.start(at);
    if (kind === 'gun') source.stop(at + length);
    release(source, level);
  }
}
