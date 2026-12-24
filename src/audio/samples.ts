/*
 * Short sounds, worked out sample by sample: air gun, fuel flow, and knocks. Pure; each starts and ends
 * at silence (the fuel loops instead) and peaks at 1 or less.
 */
import { mulberry32 } from '../dirt/random.ts';

type Samples = Float32Array<ArrayBuffer>;

const TAU = 2 * Math.PI;

/** A one-pole low-pass, sample by sample. */
function smoother(rate: number, hz: number): (x: number) => number {
  const k = 1 - Math.exp((-TAU * hz) / rate);
  let y = 0;
  return (x) => (y += k * (x - y));
}

/** Scales to a peak of `peak`, and ramps the ends so that nothing clicks. */
function finish(out: Samples, rate: number, peak = 0.9, edge = 0.002): Samples {
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  const n = Math.max(1, Math.round(edge * rate));
  for (let i = 0; i < out.length; i++) {
    const end = Math.min(1, i / n, (out.length - 1 - i) / (n * 4));
    out[i] = top ? (out[i]! / top) * peak * end : 0;
  }
  return out;
}

/** A blow: noise below `noiseHz` and a few ringing parts, each dying away. */
function blow(rate: number, seconds: number, noiseHz: number, noiseDecay: number, parts: readonly (readonly [hz: number, level: number, decay: number])[], seed: number): Samples {
  const random = mulberry32(seed);
  const low = smoother(rate, noiseHz);
  const out = new Float32Array(Math.round(seconds * rate));
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    let v = 2.5 * low(random() * 2 - 1) * Math.exp(-t / noiseDecay);
    for (const [hz, level, decay] of parts) v += level * Math.sin(TAU * hz * t) * Math.exp(-t / decay);
    out[i] = v;
  }
  return finish(out, rate, 0.9, 0.001);
}

export const knock = (rate: number) => blow(rate, 0.22, 1400, 0.022, [[150, 0.8, 0.045], [430, 0.45, 0.03], [870, 0.25, 0.018]], 11);
export const thud = (rate: number) => blow(rate, 0.4, 700, 0.05, [[75, 1.2, 0.09], [190, 0.6, 0.07], [610, 0.2, 0.025]], 12);
export const clunk = (rate: number) => blow(rate, 0.3, 2600, 0.018, [[240, 0.6, 0.06], [730, 0.4, 0.045], [1310, 0.25, 0.03]], 13);
export const clank = (rate: number) => blow(rate, 0.45, 5000, 0.012, [[640, 0.45, 0.09], [1470, 0.35, 0.07], [2230, 0.25, 0.05], [3170, 0.15, 0.04]], 14);

/** A tool set down: it lands and tips over. */
export function putDown(rate: number): Samples {
  const first = knock(rate);
  const out = new Float32Array(first.length + Math.round(0.13 * rate));
  out.set(first);
  const second = clank(rate);
  for (let i = 0; i < first.length; i++) out[out.length - first.length + i]! += 0.45 * second[i]!;
  return finish(out, rate);
}

/** An air gun hammering: some fifty blows a second, mostly rattle and air, no tone that whistles. */
export function gun(rate: number, seconds = 1.2): Samples {
  const random = mulberry32(21);
  const air = smoother(rate, 900);
  const body = smoother(rate, 5500);
  const out = new Float32Array(Math.round(seconds * rate));
  const every = rate / 47;
  let next = 0;
  let since = 0;
  let weight = 1;
  for (let i = 0; i < out.length; i++) {
    if (i >= next) {
      next += every * (0.92 + 0.16 * random());
      since = 0;
      weight = 0.75 + 0.25 * random();
    }
    const t = since++ / rate;
    const n = random() * 2 - 1;
    const hit = Math.exp(-t / 0.0045) * weight;
    const ring = Math.sin(TAU * 1180 * t) * 0.35 + Math.sin(TAU * 1770 * t) * 0.3 + Math.sin(TAU * 2890 * t) * 0.2;
    out[i] = hit * (body(n) * 2 + ring) + (n - air(n)) * 0.22 + Math.sin(TAU * 190 * t) * hit * 0.4;
  }
  return finish(out, rate, 0.9, 0.004);
}

/**
 * An air gun that jumps on the nut without catching: hard, single clacks of metal that come ever more slowly and die
 * away, over a socket that spins down. `blows`: when (s); `force`: how hard, 0 to 1.
 */
export function ratchet(rate: number, seconds: number, blows: readonly number[], force: (at: number) => number): Samples {
  const random = mulberry32(23);
  const bright = smoother(rate, 7000);
  const out = new Float32Array(Math.round(seconds * rate));
  for (const at of blows) for (const [late, share] of [[0, 1], [0.011, 0.6]] as const) {
    const from = Math.round((at + late) * rate);
    for (let i = from; i < Math.min(out.length, from + 0.07 * rate); i++) {
      const t = (i - from) / rate;
      const ring = Math.sin(TAU * 620 * t) * 0.7 * Math.exp(-t / 0.014) + Math.sin(TAU * 1730 * t) * 0.6 * Math.exp(-t / 0.011) + Math.sin(TAU * 3110 * t) * 0.5 * Math.exp(-t / 0.008);
      out[i] = out[i]! + force(at) * share * (bright(random() * 2 - 1) * 2.2 * Math.exp(-t / 0.006) + ring);
    }
  }
  // Pressed together, for loud blows without high peaks.
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(1.6 * out[i]!);
  return finish(out, rate, 0.9, 0.001);
}

/** Fuel rushing through the hose, gurgling. It loops: the end runs into the start. */
export function fuel(rate: number, seconds = 5): Samples {
  const random = mulberry32(31);
  const length = Math.round(seconds * rate);
  const fade = Math.round(0.2 * rate);
  const high = smoother(rate, 250);
  const low = smoother(rate, 1300);
  const gurgle = smoother(rate, 11);
  const raw = new Float32Array(length + fade);
  for (let i = -rate; i < raw.length; i++) {
    const n = random() * 2 - 1;
    const v = low(n - high(n));
    const g = gurgle(random() * 2 - 1);
    if (i >= 0) raw[i] = v * Math.max(0.3, 1 + 28 * g);
  }
  const out = raw.slice(0, length);
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    out[i] = raw[i]! * Math.sqrt(k) + raw[length + i]! * Math.sqrt(1 - k);
  }
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < length; i++) out[i] = (out[i]! / top) * 0.9;
  return out;
}

/** The starter turning the engine over. */
export function starter(rate: number, seconds = 0.3): Samples {
  const random = mulberry32(41);
  const low = smoother(rate, 2500);
  const out = new Float32Array(Math.round(seconds * rate));
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const chug = 0.35 + 0.65 * Math.max(0, Math.sin(TAU * 13 * t)) ** 2;
    const teeth = ((t * 210) % 1) * 2 - 1;
    out[i] = chug * (low(teeth) * 0.7 + low(random() * 2 - 1) * 0.9);
  }
  return finish(out, rate, 0.9, 0.006);
}
