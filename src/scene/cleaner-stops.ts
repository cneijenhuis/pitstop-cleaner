/* Hands of a player, calm and in a rush, in the stops that the replay is tested with: for the tests of the cleaner. */
import { mulberry32 } from '../dirt/random.ts';
import { STEP } from '../engine/loop.ts';
import type { StepInput } from '../replay/input.ts';
import { createRecorder } from '../replay/recording.ts';
import { playStop } from '../replay/stops.ts';
import type { Script } from '../replay/stops.ts';
import type { GlassPoint } from '../tools/glass-hit.ts';
import { GLASS_UV_SIZE, isOnVisibleGlass } from './windscreen.ts';

/** What the hands do in step `i`, while on the hood. */
export type Hands = (random: () => number, i: number, finger: GlassPoint) => StepInput;

/** Anywhere on the glass that can be seen. */
function onGlass(random: () => number): GlassPoint {
  for (;;) {
    const [u, v] = [random(), random()];
    if (isOnVisibleGlass(u, v)) return { x: u * GLASS_UV_SIZE.u * 1000, y: v * GLASS_UV_SIZE.v * 1000 };
  }
}
const visible = ({ x, y }: GlassPoint) => isOnVisibleGlass(x / (GLASS_UV_SIZE.u * 1000), y / (GLASS_UV_SIZE.v * 1000));
const idle = (): StepInput => ({ reset: false, squirts: [], wiping: false, aim: null, strokes: [] });

/** Moves the finger to a point and wipes the way there, as far as it is on the glass. */
function wipeTo(finger: GlassPoint, to: GlassPoint, down: boolean): StepInput {
  const input = idle();
  input.wiping = true;
  const from = { ...finger };
  Object.assign(finger, to);
  if (!visible(to)) return input;
  input.aim = { ...to };
  input.strokes.push(down || !visible(from) ? [{ ...to }, { ...to }] : [from, { ...to }]);
  return input;
}

/** As somebody does who has a plan: four squirts across the glass, then row by row from side to side, and again. */
export const calm: Hands = (_random, i, finger) => {
  const t = (i * STEP) % 9;
  if (t < 2.4) {
    const input = idle();
    if (Math.abs(((t + 0.3) % 0.6) - 0.3) < STEP / 2) input.squirts.push({ x: 170 + 180 * Math.round(t / 0.6), y: Math.round(t / 0.6) % 2 ? 330 : 230 });
    return input;
  }
  if (t < 2.8 || t > 8.4) return idle();
  const rows = [420, 330, 240, 150];
  const row = Math.min(3, Math.floor((t - 2.8) / 1.4));
  const u = (t - 2.8 - row * 1.4) / 1.2;
  if (u > 1) return idle();
  const half = row === 3 ? 230 : 330;
  return wipeTo(finger, { x: 439 + (row % 2 ? 1 : -1) * half * Math.cos(Math.PI * u), y: rows[row]! }, u < STEP);
};

/** As somebody does who has lost his head: corners in turn, strokes back and forth faster than an arm, and squirts right between them. */
export const hectic: Hands = (random, i, finger) => {
  const k = i % 47;
  if (k < 12) {
    const input = idle();
    if (k === 0 || (k === 6 && random() < 0.5)) input.squirts.push(onGlass(random));
    return input;
  }
  if (k === 12 || k === 30) return wipeTo(finger, onGlass(random), true);
  return wipeTo(finger, { x: finger.x + 70 * Math.sin(i * 0.55) + 20 * (random() - 0.5), y: finger.y + 35 * Math.cos(i * 0.31) }, false);
};

/**
 * As a finger on a phone does it: a few pumps, then short strokes, each its own, with the finger off the glass between
 * them. `squirts`: seconds between two pumps; `stroke` and `rest`: seconds of a stroke and of the pause after it.
 */
const inTurns = (squirts: number, stroke: number, rest: number, strokes: number): Hands => (random, i, finger) => {
  const spraying = 3 * squirts;
  const cycle = spraying + 0.4 + strokes * (stroke + rest);
  const t = (i * STEP) % cycle;
  if (t < spraying) {
    const input = idle();
    if (Math.abs((t % squirts) - 0.2) < STEP / 2) input.squirts.push(onGlass(random));
    return input;
  }
  const w = t - spraying - 0.4;
  if (w < 0 || w % (stroke + rest) > stroke) return idle();
  const down = w % (stroke + rest) < STEP;
  if (down) Object.assign(finger, onGlass(random));
  return wipeTo(finger, { x: finger.x + (finger.x < 439 ? 6 : -6), y: finger.y + 1.5 * Math.sin(i * 0.2) }, down);
};
export const human = inTurns(0.6, 0.5, 0.35, 5);
/** The same at leisure: the hand leaves the glass between two strokes. */
export const leisurely = inTurns(1.2, 0.7, 0.9, 3);
/** Fewer pumps and then the cloth quickly all over, without lifting it. */
export const brisk: Hands = (random, i, finger) => {
  const t = (i * STEP) % 6;
  if (t < 2) {
    const input = idle();
    if (Math.abs((t % 0.5) - 0.2) < STEP / 2) input.squirts.push(onGlass(random));
    return input;
  }
  const u = t - 2;
  return wipeTo(finger, { x: 439 + 300 * Math.sin(u * 5), y: 420 - 65 * u }, u < STEP);
};

/** Plays a stop with these hands and gives its recording. */
export function recordStop(script: Script, hands: Hands) {
  const recorder = createRecorder();
  const random = mulberry32((script.seed ?? 7) + 1);
  const finger = { x: 800, y: 400 };
  let i = 0;
  const step: typeof recorder.step = (tools, input, held, phase, dt) => {
    const mine = held ? hands(random, i, finger) : input;
    recorder.step(tools, mine, held && (mine.wiping ? 'cloth' : 'spray'), phase, dt);
    i++;
  };
  // Not spread: `recording` is worked out when asked for.
  return playStop({ ...script, hands: 'none' }, Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(recorder), step: { value: step } }) as typeof recorder).recording;
}
