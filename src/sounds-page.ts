/* A page to listen to the sounds of the game one by one, made by the same code. Not linked from the game. */
import { Background } from './audio/background.ts';
import { CHEER, GROUPS } from './audio/balance.ts';
import { SoundEngine } from './audio/engine.ts';
import { SoundState } from './audio/levels.ts';
import { motorParts } from './audio/motor-voice.ts';
import { MOTORS } from './audio/motors.ts';
import type { Motor } from './audio/motors.ts';
import { buffer, gain, noiseBuffer } from './audio/nodes.ts';
import { LEAD, TAIL, place } from './audio/pass.ts';
import { CLASS_SPEED } from './audio/schedule.ts';
import type { EngineKind } from './audio/schedule.ts';
import { HYPERCAR_ENGINE } from './cars/hypercar-engine.ts';
import { LMP2 } from './cars/lmp2.ts';
import type { ClassId, Engine } from './cars/shape.ts';
import { cheer, clank, gun, putDown } from './audio/samples.ts';
import { straightPan } from './audio/stereo.ts';
import { StopSounds } from './audio/stop-sounds.ts';
import { passBy } from './audio/traffic.ts';
import { stopPlan } from './round/stop-plan.ts';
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

const pass = (motor: Motor, speed = 70): Sound => ({ ctx, parts }, out) => {
  const start = ctx.currentTime + 0.05;
  const car = { at: 0, cls: 'lmp2', kind: 'v8', speed, tune: 1, strength: 1, shift: -0.9 } as const;
  const voice = passBy(ctx, parts, motor, gain(ctx, GROUPS.cars, out), car, start + LEAD, start, 0, 3);
  return (t) => {
    const { along, abeam } = place(car.speed, t - LEAD);
    voice.pan?.setTargetAtTime(straightPan(along, abeam, 0), ctx.currentTime, 0.05);
    return t < LEAD + TAIL;
  };
};

/** A stretch of a 30 s stop, one in which a gun does not catch at the wheel nearest to the player. */
const SEED = 4;
const { wheels, fuel } = stopPlan(30, SEED);
const near = wheels[1]!;
const stopOf = (engine: Readonly<Engine>, ...parts: [phase: RoundPhase, from: number, to: number][]): Sound => ({ ctx, parts: motors }, out) => {
  const sounds = new StopSounds(ctx, motors, gain(ctx, GROUPS.own, out), undefined, () => engine);
  return (time) => {
    let t = time;
    for (const [phase, from, to] of parts) {
      if (t < to - from) {
        sounds.update(ctx.currentTime, { phase, t: from + t, stop: 30, seed: SEED }, 0);
        return true;
      }
      t -= to - from;
    }
    sounds.hush(ctx.currentTime);
    return t < 0.3;
  };
};

const stop = (...parts: [phase: RoundPhase, from: number, to: number][]): Sound => stopOf(LMP2.engine, ...parts);

/** A car of a class on the straight, at its speed. */
const passing = (cls: ClassId, motor: EngineKind): Sound => pass(MOTORS[motor], CLASS_SPEED[cls] + 2);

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
  ['Passing cars', [
    ['V6 turbo', pass(MOTORS.v6)],
    ['V6 turbo, rougher', pass(MOTORS.v6rough)],
    ['Flat six', pass(MOTORS.flat6)],
    ['V8, very deep (also our own car)', pass(MOTORS.v8)],
  ]],
  ['Background', [
    ['Crowd and garages (40 s, with single sounds and cheers)', background(40)],
    ['Air gun in another garage (louder than in the game)', sample(gun, 0.2, 0.6)],
    ['Clank (louder than in the game)', sample(clank, 0.2, 0.6)],
    ['The crew cheers for a trophy', sample(cheer, CHEER, 2.3)],
    ['Tool put down (louder than in the game)', sample(putDown, 0.2, 0.6)],
  ]],
  ['Our own car and crew', [
    ['Car drives in and stops', stop(['arriving', 0, 4], ['stopped', 0, 0.2])],
    ['Air jacks lift the car', stop(['stopped', 0.2, 0.95])],
    ['Gun does not catch, then does, wheel off', stop(['stopped', (near.slips.loosen ?? near.loosen).from - 0.1, near.off.to + 0.3])],
    ['Fuel flowing', stop(['stopped', fuel.to - 5, fuel.to])],
    ['Wheel on and tightened', stop(['stopped', near.on.from - 0.1, near.tighten.to + 0.3])],
    ['Car let down, engine starts', stop(['stopped', 27.5, 32])],
    ['Car drives away', stop(['stopped', 31, 31.4], ['leaving', 0, 3], ['over', 0, 1.5])],
  ]],
  ['Tools', [
    ['Spray', tool('spray', {})],
    ['Wiping wet glass', tool('wipe', { wetness: 1 })],
    ['Wiping dry dirt', tool('wipe', { dryness: 1, grime: 0.2 })],
  ]],
  // New ones go at the end, so that the numbers of the others stay.
  ['Classes on the straight', [
    ['GT3, flat six', passing('gt3', 'flat6')],
    ['GT3, V8', passing('gt3', 'v8')],
    ['LMP2, V8', passing('lmp2', 'v8')],
    ['Hypercar, V6 turbo', passing('hypercar', 'v6')],
    ['Hypercar, V6 turbo, rougher', passing('hypercar', 'v6rough')],
  ]],
  ['Our own Hypercar', [
    ['Drives in and stops', stopOf(HYPERCAR_ENGINE, ['arriving', 0, 4], ['stopped', 0, 0.6])],
    ['Car let down, electric motor hums up', stopOf(HYPERCAR_ENGINE, ['stopped', 27.5, 32])],
    ['Drives away on the electric motor, engine fires', stopOf(HYPERCAR_ENGINE, ['stopped', 29, 31.4], ['leaving', 0, 3], ['over', 0, 2])],
  ]],
  ['Waved off', [
    ['The fuel man waves you off (his sleeve)', stop(['stopped', 30.6, 34.5])],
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
