import { describe, expect, it } from 'vitest';
import { SoundEngine } from './engine.ts';

/** Just enough of Web Audio to see what is wired to what. */
function context() {
  const wires: string[] = [];
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {} });
  const node = (name: string) => ({
    name,
    gain: param(), frequency: param(), Q: param(), playbackRate: param(),
    channelCount: 2, channelCountMode: 'max',
    connect(to: { name?: string }, out?: number, into?: number) {
      wires.push(`${name}>${to.name}${out === undefined ? '' : ` ${out}>${into}`}`);
    },
    disconnect() {
      for (let i = wires.length - 1; i >= 0; i--) if (wires[i]!.startsWith(`${name}>`)) wires.splice(i, 1);
    },
    start() {},
  });
  let gains = 0;
  const ctx = {
    sampleRate: 100,
    destination: node('out'),
    createBuffer: () => ({ copyToChannel() {}, getChannelData: () => new Float32Array(200) }),
    createBufferSource: () => node('source'),
    createBiquadFilter: () => node('filter'),
    createOscillator: () => node('beat'),
    createGain: () => node(gains++ ? 'gain' : 'master'),
    createChannelSplitter: () => node('apart'),
    createChannelMerger: () => node('together'),
  };
  return { ctx: ctx as unknown as BaseAudioContext, wires };
}

describe('the sound for a box on the left of the car', () => {
  it('changes ears on the way out, both of them, and back', () => {
    const { ctx, wires } = context();
    const engine = new SoundEngine(ctx);
    const out = () => wires.filter((w) => /^(master|apart|together)>/.test(w));
    expect(out()).toEqual(['master>out']);
    engine.mirrored = true;
    expect(out()).toEqual(['master>apart', 'apart>together 0>1', 'apart>together 1>0', 'together>out']);
    expect([engine.master.channelCount, engine.master.channelCountMode]).toEqual([2, 'explicit']);
    engine.mirrored = true;
    expect(out()).toHaveLength(4);
    engine.mirrored = false;
    expect(out()).toEqual(['master>out']);
    expect(engine.master.channelCountMode).toBe('max');
  });
});
