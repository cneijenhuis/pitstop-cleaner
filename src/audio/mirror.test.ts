import { describe, expect, it } from 'vitest';
import { SoundEngine } from './engine.ts';
import { createSound } from './sound.ts';

/** Just enough of Web Audio to see what is wired to what. */
function context() {
  /** Names are read when asked for, so that a node can be named after it was wired. */
  const wires: { from: { name: string }; to: { name?: string }; ports: string }[] = [];
  const list = () => wires.map((w) => `${w.from.name}>${w.to.name}${w.ports}`);
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setValueCurveAtTime() {}, cancelScheduledValues() {} });
  const node = (name: string) => {
    const n = {
      name,
      gain: param(), frequency: param(), Q: param(), playbackRate: param(), pan: param(), detune: param(), delayTime: param(),
      channelCount: 2, channelCountMode: 'max',
      connect(to: { name?: string }, out?: number, into?: number) {
        wires.push({ from: n, to, ports: out === undefined ? '' : ` ${out}>${into}` });
      },
      disconnect() {
        for (let i = wires.length - 1; i >= 0; i--) if (wires[i]!.from === n) wires.splice(i, 1);
      },
      start() {},
      stop() {},
      setPeriodicWave() {},
    };
    return n;
  };
    const ctx = {
    sampleRate: 100,
    destination: node('out'),
    createBuffer: () => ({ copyToChannel() {}, getChannelData: () => new Float32Array(200) }),
    createBufferSource: () => node('source'),
    createBiquadFilter: () => node('filter'),
    createOscillator: () => node('beat'),
    createGain: () => node('gain'),
    createChannelSplitter: () => node('apart'),
    createChannelMerger: () => node('together'),
  };
  return { ctx: ctx as unknown as BaseAudioContext, list };
}

describe('the sound for a box on the left of the car', () => {
  it('changes ears on the way out, both of them, and back', () => {
    const { ctx, list } = context();
    const engine = new SoundEngine(ctx);
    (engine.master as unknown as { name: string }).name = 'master';
    (engine.out as unknown as { name: string }).name = 'past';
    const out = () => list().filter((w) => /^(master|past|apart|together)>/.test(w));
    expect(out().sort()).toEqual(['master>past', 'past>out']);
    engine.mirrored = true;
    expect(out()).toEqual(['master>past', 'past>apart', 'apart>together 0>1', 'apart>together 1>0', 'together>out']);
    expect([engine.out.channelCount, engine.out.channelCountMode]).toEqual([2, 'explicit']);
    engine.mirrored = true;
    expect(out()).toHaveLength(5);
    engine.mirrored = false;
    expect(out()).toEqual(['master>past', 'past>out']);
    expect(engine.out.channelCountMode).toBe('max');
  });
});

describe('the sound switch for the sides', () => {
  it('holds for a context made later, and changes the one there', () => {
    const { ctx, list } = context();
    Object.assign(ctx, { state: 'running', currentTime: 0, resume: async () => {}, suspend: async () => {}, close: async () => {} });
    const events = new EventTarget();
    const page = Object.assign(new EventTarget(), { hidden: false });
    const sound = createSound({ createContext: () => ctx as unknown as AudioContext, events, page: page as unknown as Document, vibrate: () => {} });
    const swapped = () => list().some((w) => w.startsWith('apart>together'));
    sound.mirrored = true;
    events.dispatchEvent(new Event('pointerdown'));
    expect(swapped()).toBe(true);
    sound.mirrored = false;
    expect(swapped()).toBe(false);
    sound.mirrored = true;
    expect(swapped()).toBe(true);
  });
});

it('leads the limiter of the pit sounds through the swap, not past it', () => {
  const { ctx, list } = context();
  Object.assign(ctx, { state: 'running', currentTime: 0, resume: async () => {}, createStereoPanner: () => ctx.createGain(), createDelay: () => ctx.createGain(), createPeriodicWave: () => ({}), createWaveShaper: () => Object.assign(ctx.createGain(), { name: 'limiter', curve: null }) });
  const events = new EventTarget();
  const page = Object.assign(new EventTarget(), { hidden: false });
  const sound = createSound({ createContext: () => ctx as unknown as AudioContext, events, page: page as unknown as Document, vibrate: () => {} });
  sound.mirrored = true;
  events.dispatchEvent(new Event('pointerdown'));
  expect(list().filter((w) => w.startsWith('limiter>'))).toEqual(['limiter>gain']);
  expect(list().filter((w) => w.includes('>out'))).toEqual(['together>out']);
});
