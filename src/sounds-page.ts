/* A page to listen to the sounds of the game one by one, made by the same code. Not linked from the game. */
import { Background } from './audio/background.ts';
import { GROUPS } from './audio/balance.ts';
import { SoundEngine } from './audio/engine.ts';
import { SoundState } from './audio/levels.ts';
import { motorParts } from './audio/motor-voice.ts';
import { MOTORS } from './audio/motors.ts';
import type { Motor } from './audio/motors.ts';
import { buffer, gain, noiseBuffer } from './audio/nodes.ts';
import { LEAD, TAIL, place } from './audio/pass.ts';
import { clank, gun, putDown } from './audio/samples.ts';
import { straightPan } from './audio/stereo.ts';
import { StopSounds } from './audio/stop-sounds.ts';
import { passBy } from './audio/traffic.ts';
import type { RoundPhase } from './round/phase.ts';
import type { ToolState } from './tools/tools.ts';

interface Kit {
  ctx: AudioContext;
  noise: AudioBuffer;
  parts: ReturnType<typeof motorParts>;
}
/** Called every frame with the seconds since the start; false once it is over. */
type Step = (t: number) => boolean;
type Sound = (kit: Kit, out: GainNode) => Step;

const pass = (motor: Motor): Sound => ({ ctx, parts }, out) => {
  const start = ctx.currentTime + 0.05;
  const car = { at: 0, kind: 'v8', speed: 70, tune: 1, strength: 1, shift: -0.9 } as const;
  const voice = passBy(ctx, parts, motor, gain(ctx, GROUPS.cars, out), car, start + LEAD, start, 0, 3);
  return (t) => {
    const { along, abeam } = place(car.speed, t - LEAD);
    voice.pan?.setTargetAtTime(straightPan(along, abeam, 0), ctx.currentTime, 0.05);
    return t < LEAD + TAIL;
  };
};

/** A stretch of a 30 s stop. */
const stop = (...parts: [phase: RoundPhase, from: number, to: number][]): Sound => ({ ctx, parts: motors }, out) => {
  const sounds = new StopSounds(ctx, motors, gain(ctx, GROUPS.own, out));
  return (time) => {
    let t = time;
    for (const [phase, from, to] of parts) {
      if (t < to - from) {
        sounds.update(ctx.currentTime, { phase, t: from + t, stop: 30 }, 0);
        return true;
      }
      t -= to - from;
    }
    sounds.hush(ctx.currentTime);
    return t < 0.3;
  };
};

const sample = (make: (rate: number) => Float32Array<ArrayBuffer>, level: number, seconds: number): Sound => ({ ctx }, out) => {
  const source = ctx.createBufferSource();
  source.buffer = buffer(ctx, make(ctx.sampleRate));
  source.connect(gain(ctx, level, out));
  source.start();
  source.stop(ctx.currentTime + seconds);
  return (t) => t < seconds + 0.1;
};

/** Strokes back and forth, or squirts, as the tools would report them. */
const tool = (action: 'wipe' | 'spray', over: Partial<ToolState>): Sound => ({ ctx }, out) => {
  const engine = new SoundEngine(ctx, 1);
  engine.master.disconnect();
  engine.master.connect(out);
  const state = new SoundState();
  let last = 0;
  return (t) => {
    const spraying = action === 'spray';
    const on = t < 3 && (!spraying || t % 0.6 < 0.15);
    const swing = Math.cos(t * 4);
    const tools: ToolState = {
      action: on ? action : null, aim: null, direction: { x: Math.sign(swing) || 1, y: 0 },
      speed: on && !spraying ? Math.abs(swing) * 800 : 0, dryness: 0, wetness: 0, grime: 0, ...over,
    };
    engine.apply(state.step(Math.max(0.001, t - last), tools), ctx.currentTime);
    last = t;
    return t < 3.3;
  };
};

const background = (seconds: number): Sound => ({ ctx, noise }, out) => {
  const sounds = new Background(ctx, noise, gain(ctx, GROUPS.background, out), ctx.currentTime, 5);
  return (t) => {
    sounds.update(ctx.currentTime, 0);
    return t < seconds;
  };
};

const SOUNDS: [title: string, sounds: [name: string, sound: Sound][]][] = [
  ['Passing cars, as in the game', [
    ['V8, deep', pass(MOTORS.v8)],
    ['V6 turbo, hoarse', pass(MOTORS.v6)],
    ['V10, high', pass(MOTORS.v10)],
  ]],
  ['New ideas instead of the high one', [
    ['V10, lower and rougher', pass({ cylinders: 10, rpm: 7000, rasp: 0.9, formant: 1400, rough: 45 })],
    ['Flat six (like a Porsche)', pass({ cylinders: 6, rpm: 9000, rasp: 0.7, formant: 1200, rough: 35 })],
    ['V12, high and rough', pass({ cylinders: 12, rpm: 7600, rasp: 0.85, formant: 1700, rough: 60 })],
    ['V8, very deep (like a Corvette)', pass({ cylinders: 8, rpm: 5800, rasp: 0.65, formant: 700, rough: 25 })],
    ['V6 turbo, rougher', pass({ ...MOTORS.v6, rough: 45 })],
  ]],
  ['Background', [
    ['Crowd and garages (40 s, with single sounds and cheers)', background(40)],
    ['Air gun in another garage (louder than in the game)', sample(gun, 0.2, 0.6)],
    ['Clank (louder than in the game)', sample(clank, 0.2, 0.6)],
    ['Tool put down (louder than in the game)', sample(putDown, 0.2, 0.6)],
  ]],
  ['Our own car and crew (not in the game yet)', [
    ['Car drives in and stops', stop(['arriving', 0, 4], ['stopped', 0, 0.2])],
    ['Air jacks lift the car', stop(['stopped', 0.2, 0.95])],
    ['Wheels: guns loosen, wheels off', stop(['stopped', 1.05, 2.9])],
    ['Fuel flowing', stop(['stopped', 5, 10])],
    ['One wheel on and tightened', stop(['stopped', 13, 16])],
    ['Beeps, car let down, engine starts', stop(['stopped', 27.5, 32])],
    ['Car drives away', stop(['stopped', 31, 31.4], ['leaving', 0, 3], ['over', 0, 1.5])],
  ]],
  ['Tools', [
    ['Spray', tool('spray', {})],
    ['Wiping wet glass', tool('wipe', { wetness: 1 })],
    ['Wiping dry dirt', tool('wipe', { dryness: 1, grime: 0.2 })],
  ]],
];

let kit: Kit | null = null;
let playing: { button: HTMLButtonElement; out: GainNode; step: Step; start: number } | null = null;

function halt(): void {
  if (!playing) return;
  playing.button.setAttribute('aria-pressed', 'false');
  playing.out.disconnect();
  playing = null;
}

function play(button: HTMLButtonElement, sound: Sound): void {
  const same = playing?.button === button;
  halt();
  if (same) return;
  if (!kit) {
    const { audioSession } = navigator as unknown as { audioSession?: { type: string } };
    if (audioSession) audioSession.type = 'playback';
    const ctx = new AudioContext();
    const noise = noiseBuffer(ctx);
    kit = { ctx, noise, parts: motorParts(noise) };
  }
  void kit.ctx.resume();
  const out = gain(kit.ctx, 1, kit.ctx.destination);
  playing = { button, out, step: sound(kit, out), start: kit.ctx.currentTime };
  button.setAttribute('aria-pressed', 'true');
}

function frame(): void {
  requestAnimationFrame(frame);
  if (playing && kit && !playing.step(kit.ctx.currentTime - playing.start)) halt();
}
requestAnimationFrame(frame);

const main = document.querySelector('main')!;
let number = 0;
for (const [title, sounds] of SOUNDS) {
  const heading = document.createElement('h2');
  heading.textContent = title;
  main.append(heading);
  for (const [name, sound] of sounds) {
    const button = document.createElement('button');
    const label = document.createElement('b');
    label.textContent = String(++number);
    button.append(label, name);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => play(button, sound));
    main.append(button);
  }
}
