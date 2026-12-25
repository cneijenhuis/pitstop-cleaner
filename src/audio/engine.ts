/*
 * The Web Audio nodes: one looped noise buffer, made here, through a few filters. The same code drives the
 * live context in the game and an offline one.
 */
import { SILENT } from './levels.ts';
import type { Levels } from './levels.ts';
import { keep } from './nodes.ts';
import type { Kept } from './nodes.ts';

/** Gain of each sound at level 1. */
const GAIN = { hiss: 0.09, rub: 0.17, scratch: 0.14, swish: 0.12 };
/** Time constants (s): soft going up; going down fast enough to be silent within 0.1 s. */
const ATTACK = 0.015;
const RELEASE = 0.012;
/** Filters glide at this pace. */
const GLIDE = 0.04;
/** A squirt is a "pfft": a quick push this much louder than GAIN, falling off while the trigger moves. */
const PUFF = 1.6;
const PUFF_ATTACK = 0.006;
const PUFF_HOLD = 0.03;
const PUFF_REST = 0.5;
const PUFF_DECAY = 0.06;
/** A squirt sounds at least this long, even if a slow frame runs all its steps at once. */
const PUFF_LEAST = 0.1;

const NOISE_SECONDS = 2;

/** White noise between -1 and 1, the same every time. */
export function noise(length: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(length);
  let seed = 0x2f6e2b1;
  for (let i = 0; i < length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    out[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
  }
  return out;
}

export class SoundEngine {
  /** The master volume: everything heard goes through it. */
  readonly master: GainNode;
  /** The last before the speakers: what follows `master` leads here, so that left and right change places behind all of it. */
  readonly out: GainNode;
  private readonly gains: Record<keyof typeof GAIN, GainNode>;
  private readonly filters: { rub: BiquadFilterNode; scratch: BiquadFilterNode; swish: BiquadFilterNode };
  private last: Levels = SILENT;
  private readonly ctx: BaseAudioContext;
  private readonly straight: GainNode;
  private readonly crossed: GainNode;
  private swapped = false;
  private puffed = 0;

  constructor(ctx: BaseAudioContext, volume = 1, kept?: Kept) {
    this.ctx = ctx;
    const buffer = keep(kept, ctx, 'tools', () => noise(NOISE_SECONDS * ctx.sampleRate));
    const source = (rate = 1, offset = 0) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.playbackRate.value = rate;
      s.start(0, offset);
      return s;
    };
    const filter = (type: BiquadFilterType, hz: number, q = Math.SQRT1_2) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz;
      f.Q.value = q;
      return f;
    };
    const gain = (value: number) => {
      const g = ctx.createGain();
      g.gain.value = value;
      return g;
    };
    const chain = (...nodes: AudioNode[]) => {
      for (let i = 1; i < nodes.length; i++) nodes[i - 1]!.connect(nodes[i]!);
    };

    this.master = gain(volume);
    this.gains = { hiss: gain(0), rub: gain(0), scratch: gain(0), swish: gain(0) };
    this.filters = {
      rub: filter('lowpass', SILENT.rubHz),
      scratch: filter('bandpass', SILENT.scratchHz, 1.1),
      // Broad on purpose: noise through a narrow filter whistles.
      swish: filter('bandpass', SILENT.swishHz, 1.8),
    };
    const white = source();

    // Hiss: a band of high noise that flutters a little, as liquid through a nozzle does.
    const flutter = gain(1);
    const beat = ctx.createOscillator();
    beat.frequency.value = 5.5;
    const depth = gain(0.16);
    chain(beat, depth);
    depth.connect(flutter.gain);
    beat.start();
    chain(white, filter('highpass', 2200), filter('lowpass', 7500), flutter, this.gains.hiss, this.master);

    chain(white, this.filters.rub, this.gains.rub, this.master);
    chain(white, this.filters.swish, this.gains.swish, this.master);

    // Scratch: a band of noise, broken into grains by the same noise played very slowly.
    const grains = gain(0.55);
    const slow = source(0.012, 1);
    // The slow noise is weak after its filter; make it count.
    const amount = gain(1.8);
    chain(slow, filter('lowpass', 90), amount);
    amount.connect(grains.gain);
    chain(white, this.filters.scratch, grains, this.gains.scratch, this.master);

    // Made last: the order of the gains before it stays. Both ways to the speakers, straight and changed about, stand
    // from the start and only their gains change: Safari silences a node for good whose channel settings are changed
    // once it plays, and Chromium does not show it.
    this.out = gain(1);
    // A sound that is nowhere in particular has to reach both sides before they change places.
    this.out.channelCount = 2;
    this.out.channelCountMode = 'explicit';
    this.straight = gain(1);
    this.crossed = gain(0);
    const apart = ctx.createChannelSplitter(2);
    const together = ctx.createChannelMerger(2);
    this.crossed.channelCount = 2;
    this.crossed.channelCountMode = 'explicit';
    chain(this.out, this.straight, ctx.destination);
    chain(this.out, this.crossed, apart);
    apart.connect(together, 0, 1);
    apart.connect(together, 1, 0);
    together.connect(ctx.destination);
    this.master.connect(this.out);
  }

  /** Left and right changed about on the way out, for a box on the left of the car: all that is heard at once. */
  set mirrored(on: boolean) {
    if (on === this.swapped) return;
    this.swapped = on;
    const at = this.ctx.currentTime;
    this.straight.gain.setTargetAtTime(on ? 0 : 1, at, ATTACK);
    this.crossed.gain.setTargetAtTime(on ? 1 : 0, at, ATTACK);
  }

  /** Master volume, 0 to 1: for the sound switch to come. */
  setVolume(volume: number, at: number): void {
    this.master.gain.setTargetAtTime(volume, at, ATTACK);
  }

  /** Cut everything at once, without a ramp: the context is about to be suspended. */
  silence(at: number): void {
    for (const g of Object.values(this.gains)) {
      g.gain.cancelScheduledValues(0);
      g.gain.setValueAtTime(0, at);
    }
    this.last = SILENT;
  }

  /** Move to `levels` from time `at` on. Writes only what changed, so calling it every step is cheap. */
  apply(levels: Levels, at: number): void {
    const last = this.last;
    for (const key of Object.keys(GAIN) as (keyof typeof GAIN)[]) {
      const value = levels[key];
      if (value === last[key] || (value > 0 && last[key] > 0 && Math.abs(value - last[key]) < 0.02)) continue;
      const param = this.gains[key].gain;
      const target = value * GAIN[key];
      if (key === 'hiss' && value > 0 && last.hiss === 0) {
        param.cancelScheduledValues(at);
        param.setTargetAtTime(target * PUFF, at, PUFF_ATTACK);
        param.setTargetAtTime(target * PUFF_REST, at + PUFF_HOLD, PUFF_DECAY);
        this.puffed = at;
      } else {
        const from = key === 'hiss' && value === 0 ? Math.max(at, this.puffed + PUFF_LEAST) : at;
        // Drops what was planned for later.
        param.cancelScheduledValues(from);
        param.setTargetAtTime(target, from, value > last[key] ? ATTACK : RELEASE);
      }
      this.last = { ...this.last, [key]: value };
    }
    for (const [key, hz] of [['rub', levels.rubHz], ['scratch', levels.scratchHz], ['swish', levels.swishHz]] as const) {
      const name = `${key}Hz` as const;
      // A silent sound needs no tuning; keep its last pitch while it fades.
      if (levels[key] === 0 || Math.abs(hz - this.last[name]) < 8) continue;
      this.filters[key].frequency.setTargetAtTime(hz, at, GLIDE);
      this.last = { ...this.last, [name]: hz };
    }
  }
}
