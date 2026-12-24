/* Small helpers to build Web Audio graphs. */
import { noise } from './engine.ts';

export function gain(ctx: BaseAudioContext, value: number, to?: AudioNode | AudioParam): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  if (to) g.connect(to as AudioNode);
  return g;
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q = Math.SQRT1_2, to?: AudioNode): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  if (to) f.connect(to);
  return f;
}

/** A stereo position. Where the browser has no panner, a plain gain: everything in the middle. */
export function panner(ctx: BaseAudioContext, pan: number, to: AudioNode): { input: AudioNode; pan: AudioParam | null } {
  if (!ctx.createStereoPanner) return { input: gain(ctx, 1, to), pan: null };
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(to);
  return { input: p, pan: p.pan };
}

/**
 * Finished buffers, for the next context: they belong to none. Working out the samples is what takes time
 * when a context is replaced.
 */
export type Kept = Map<string, AudioBuffer>;

/** The buffer called `name`, from `kept` or made now. */
export function keep(kept: Kept | undefined, ctx: BaseAudioContext, name: string, make: () => Float32Array<ArrayBuffer>): AudioBuffer {
  const key = `${name} ${ctx.sampleRate}`;
  let data = kept?.get(key);
  if (!data) {
    data = buffer(ctx, make());
    kept?.set(key, data);
  }
  return data;
}

export function buffer(ctx: BaseAudioContext, samples: Float32Array<ArrayBuffer>): AudioBuffer {
  const b = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  b.copyToChannel(samples, 0);
  return b;
}

/** Long enough that nobody hears it come round, above all read at several paces. */
export const NOISE_SECONDS = 23;
export const noiseBuffer = (ctx: BaseAudioContext, kept?: Kept) => keep(kept, ctx, 'bed', () => noise(NOISE_SECONDS * ctx.sampleRate));

/** A looping source, started at `at` from `offset` seconds into its buffer. */
export function loop(ctx: BaseAudioContext, data: AudioBuffer, to: AudioNode | AudioParam, rate = 1, offset = 0, at = 0): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = data;
  s.loop = true;
  s.playbackRate.value = rate;
  s.connect(to as AudioNode);
  s.start(at, offset % data.duration);
  return s;
}

/** Takes the nodes out of the graph once `source` has ended. */
export function release(source: AudioScheduledSourceNode, ...nodes: AudioNode[]): void {
  source.onended = () => {
    source.disconnect();
    for (const node of nodes) node.disconnect();
  };
}
