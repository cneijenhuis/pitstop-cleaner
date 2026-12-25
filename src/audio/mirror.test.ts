import { describe, expect, it } from 'vitest';
import { SoundEngine } from './engine.ts';
import { createSound } from './sound.ts';

/** Just enough of Web Audio to see what is wired to what. */
function context() {
  /** Names are read when asked for, so that a node can be named after it was wired. */
  const wires: { from: { name: string }; to: { name?: string }; ports: string }[] = [];
  const list = () => wires.map((w) => `${w.from.name}>${w.to.name}${w.ports}`);
  const param = () => ({ value: 0, setTargetAtTime(this: { value: number }, to: number) { this.value = to; }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setValueCurveAtTime() {}, cancelScheduledValues() {} });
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
  const gains: ReturnType<typeof node>[] = [];
  const ctx = {
    sampleRate: 100,
    currentTime: 0,
    destination: node('out'),
    createBuffer: () => ({ copyToChannel() {}, getChannelData: () => new Float32Array(200) }),
    createBufferSource: () => node('source'),
    createBiquadFilter: () => node('filter'),
    createOscillator: () => node('beat'),
    createGain: () => {
      const made = node('gain');
      gains.push(made);
      return made;
    },
    createChannelSplitter: () => node('apart'),
    createChannelMerger: () => node('together'),
  };
  return { ctx: ctx as unknown as BaseAudioContext, list, gains: () => gains };
}

/** What each ear hears of a sound on the left, through the wires and gains behind `out`. */
function ears(engine: SoundEngine) {
  const { straight, crossed } = engine as unknown as Record<'straight' | 'crossed', GainNode>;
  return { left: straight.gain.value, right: crossed.gain.value };
}

describe('the sound for a box on the left of the car', () => {
  it('changes ears on the way out, and back', () => {
    const { ctx } = context();
    const engine = new SoundEngine(ctx);
    expect(ears(engine)).toEqual({ left: 1, right: 0 });
    engine.mirrored = true;
    expect(ears(engine)).toEqual({ left: 0, right: 1 });
    engine.mirrored = false;
    expect(ears(engine)).toEqual({ left: 1, right: 0 });
  });

  it('has both ways to the speakers wired: one straight, one with the sides changed about', () => {
    const { ctx, list } = context();
    const engine = new SoundEngine(ctx) as unknown as Record<'master' | 'out' | 'straight' | 'crossed', { name: string }>;
    for (const key of ['master', 'out', 'straight', 'crossed'] as const) engine[key].name = key === 'out' ? 'past' : key;
    expect(list().filter((w) => /^(master|past|straight|crossed|apart|together)>/.test(w)).sort()).toEqual([
      'apart>together 0>1', 'apart>together 1>0', 'crossed>apart', 'master>past', 'past>crossed', 'past>straight', 'straight>out', 'together>out',
    ]);
  });

  // Safari silences a node for good when its channel settings change while it plays (seen in WebKit, not in Chromium).
  it('neither rewires anything nor touches the channel settings of a playing sound', () => {
    const { ctx, list } = context();
    const engine = new SoundEngine(ctx);
    const before = list();
    const { straight, crossed } = engine as unknown as Record<'straight' | 'crossed', GainNode>;
    for (const node of [engine.master, engine.out, straight, crossed]) {
      for (const key of ['channelCount', 'channelCountMode', 'channelInterpretation']) {
        Object.defineProperty(node, key, { set: () => { throw new Error(`${key} changed while playing`); } });
      }
    }
    for (const on of [true, true, false, true, false]) engine.mirrored = on;
    expect(list()).toEqual(before);
  });
});

describe('the sound switch for the sides', () => {
  it('holds for a context made later, and changes the one there', () => {
    const { ctx, gains } = context();
    Object.assign(ctx, { state: 'running', currentTime: 0, resume: async () => {}, suspend: async () => {}, close: async () => {} });
    const events = new EventTarget();
    const page = Object.assign(new EventTarget(), { hidden: false });
    const sound = createSound({ createContext: () => ctx as unknown as AudioContext, events, page: page as unknown as Document, vibrate: () => {} });
    sound.mirrored = true;
    events.dispatchEvent(new Event('pointerdown'));
    // The two gains made last lead straight on and across.
    const swapped = () => gains().slice(-2).map((g) => g.gain.value);
    // The pit sounds need more than this context has, so the engine's gains are the last.
    expect(swapped()).toEqual([0, 1]);
    sound.mirrored = false;
    expect(swapped()).toEqual([1, 0]);
    sound.mirrored = true;
    expect(swapped()).toEqual([0, 1]);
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
  expect(list().filter((w) => w.includes('>out'))).toEqual(['gain>out', 'together>out']);
});
