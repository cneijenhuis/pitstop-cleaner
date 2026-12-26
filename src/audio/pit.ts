/*
 * Everything heard besides the tools: background, passing cars, own car and crew, each in its group, and a
 * limiter behind the master volume. Stepped with the game; the same for the live and an offline context.
 */
import { Background } from './background.ts';
import { CHEER, DUCK, DUCK_HOLD, GROUPS, limiterCurve } from './balance.ts';
import { motorParts } from './motor-voice.ts';
import { gain, keep, noiseBuffer, release } from './nodes.ts';
import type { Kept } from './nodes.ts';
import type { RoundMoment } from '../round/phase.ts';
import { cheer } from './samples.ts';
import { StopSounds } from './stop-sounds.ts';
import { Traffic } from './traffic.ts';

export class PitSounds {
  private readonly background: Background;
  private readonly traffic: Traffic;
  private readonly stop: StopSounds;
  private readonly ducked: { group: GainNode; full: number; low: number }[];
  private toolAt = -Infinity;
  private ducking = false;

  /** `master` is the master volume; it is led through the limiter from now on. */
  constructor(private readonly ctx: BaseAudioContext, private readonly master: AudioNode, seed = 1, private readonly kept?: Kept, out: AudioNode = ctx.destination) {
    const limiter = ctx.createWaveShaper();
    limiter.curve = limiterCurve();
    const noise = noiseBuffer(ctx, kept);
    const start = ctx.currentTime;
    const background = gain(ctx, GROUPS.background, master);
    const cars = gain(ctx, GROUPS.cars, master);
    const parts = motorParts(noise);
    this.background = new Background(ctx, noise, background, start, seed, kept);
    this.traffic = new Traffic(ctx, parts, cars, start, seed);
    this.stop = new StopSounds(ctx, parts, gain(ctx, GROUPS.own, master), kept);
    this.ducked = [
      { group: background, full: GROUPS.background, low: GROUPS.background * DUCK.background },
      { group: cars, full: GROUPS.cars, low: GROUPS.cars * DUCK.cars },
    ];
    limiter.connect(out);
    master.disconnect();
    master.connect(limiter);
  }

  /** Passing cars and sounds of the stop under way. */
  get count(): number {
    return this.traffic.count + this.stop.count;
  }

  update(toolInUse: boolean, moment: RoundMoment | undefined, yaw: number, ear?: Readonly<{ x: number; z: number }>): void {
    const now = this.ctx.currentTime;
    if (toolInUse) this.toolAt = now;
    const ducking = now - this.toolAt < DUCK_HOLD;
    if (ducking !== this.ducking) {
      this.ducking = ducking;
      for (const d of this.ducked) d.group.gain.setTargetAtTime(ducking ? d.low : d.full, now, ducking ? 0.08 : 0.5);
    }
    this.background.update(now, yaw);
    this.traffic.update(now, yaw);
    this.stop.update(now, moment, yaw, ear);
  }

  /** Works its sound out, which takes a moment, before it is wanted. */
  prepareCheer(): AudioBuffer {
    return keep(this.kept, this.ctx, 'crew cheer', () => cheer(this.ctx.sampleRate));
  }

  /** The crew cheers, and the crowd with it: for a trophy. */
  cheer(): void {
    const at = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.prepareCheer();
    const level = gain(this.ctx, CHEER, this.master);
    source.connect(level);
    source.start(at + 0.05);
    release(source, level);
    this.background.cheer(at, 1, 1.6);
  }

  /** The page is going away: the own stop must not carry on from here later. */
  hush(): void {
    this.stop.hush(this.ctx.currentTime);
  }
}
