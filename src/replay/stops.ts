/* Stops played by a script and recorded, for the tests of the replay. */
import { generate } from '../dirt/generate.ts';
import { LEVELS } from '../dirt/levels.ts';
import type { Level } from '../dirt/levels.ts';
import { cleanedShares, copyDirt, coverage, quality } from '../dirt/measure.ts';
import { driverZone } from '../dirt/sight-zone.ts';
import { mulberry32 } from '../dirt/random.ts';
import { STEP } from '../engine/loop.ts';
import { Round } from '../round/round.ts';
import { GLASS_UV_SIZE, isOnVisibleGlass } from '../scene/windscreen.ts';
import type { GlassPoint } from '../tools/glass-hit.ts';
import { Tools } from '../tools/tools.ts';
import type { StepInput } from './input.ts';
import { createRecorder } from './recording.ts';
import type { Recorder } from './recording.ts';

export interface Script {
  stop?: number;
  level?: Level;
  /** Seconds from the moment the car begins to drive in (it stands at 4) at which the player taps to jump on, and jumps off. */
  jumps?: number[];
  hops?: number[];
  /** `busy`: squirts and strokes while on the hood; `wild`: also far too much at once. */
  hands?: 'busy' | 'wild' | 'none' | Hands;
  seed?: number;
}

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

const near = (i: number, seconds: number) => Math.abs(i * STEP - seconds) < STEP / 2;

/** Somewhere on the glass, or a little beside it. */
const spot = (random: () => number): GlassPoint => ({ x: 100 + 1500 * random(), y: 50 + 800 * random() });

function hands(random: () => number, i: number, wild: boolean, finger: GlassPoint): StepInput {
  const input: StepInput = { reset: false, squirts: [], wiping: false, aim: null, strokes: [] };
  // Turns of spraying and wiping, a second and a half each.
  const spraying = Math.floor(i / 90) % 2 === 0;
  if (spraying) {
    if (i % 25 === 0) for (let k = 0; k < (wild ? 4 : 1); k++) input.squirts.push(spot(random));
    if (!wild) return input;
  }
  input.wiping = true;
  if (i % 90 === 0) {
    Object.assign(finger, spot(random));
    input.strokes.push([{ ...finger }, { ...finger }]);
  }
  let from = { ...finger };
  const pieces = wild && i % 7 === 0 ? 40 : 2;
  for (let k = 0; k < pieces; k++) {
    finger.x += (random() - 0.45) * (wild ? 60 : 12);
    finger.y += (random() - 0.5) * (wild ? 40 : 6);
    const to = { ...finger };
    // Now and then the way leaves the glass and comes back elsewhere.
    if (!wild || k % 13 !== 12) input.strokes.push([from, to]);
    from = { ...to };
  }
  input.aim = { ...finger };
  return input;
}

export function playStop(script: Script, recorder: Recorder = createRecorder()) {
  const settings = { stop: script.stop ?? 30, dirtiness: 0.6, seed: script.seed ?? 7, level: script.level ?? ('normal' as Level) };
  const zone = driverZone();
  const { bugs, grip } = LEVELS[settings.level];
  const grid = generate(settings.seed, settings.dirtiness, zone, bugs);
  const before = copyDirt(grid);
  const tools = new Tools(grid);
  tools.grip = grip;
  const round = new Round(settings, () => ({ coverage: coverage(grid), quality: quality(grid), ...cleanedShares(before, grid, zone.inside) }));
  const random = mulberry32(settings.seed + 1);
  const finger = { x: 800, y: 400 };
  round.start();
  recorder.start(round.settings, before);
  /** What was to be seen after each step. */
  const seen: string[] = [];
  let i = 0;
  for (; round.phase !== 'over'; i++) {
    if (script.jumps?.some((s) => near(i, s))) {
      recorder.jump();
      round.jump();
    }
    if (script.hops?.some((s) => near(i, s))) {
      recorder.hopOff();
      round.hopOff();
    }
    round.step(STEP);
    const on = round.stance.at === 'hood';
    const input = on && typeof script.hands === 'function' ? script.hands(random, i, finger) : on && script.hands !== 'none' ? hands(random, i, script.hands === 'wild', finger) : { reset: true, squirts: [], wiping: false, aim: null, strokes: [] };
    recorder.step(tools, input, on ? (input.wiping ? 'cloth' : 'spray') : null, round.phase, STEP);
    seen.push(JSON.stringify([round.moment, round.stance, tools.state]));
  }
  return { recorder, recording: recorder.recording!, grid, before, record: round.record!, seen, steps: i };
}

/** The ways of a stop that the replay has to cope with. */
export const STOPS: Record<string, Script> = {
  usual: { jumps: [5], hops: [30] },
  short: { stop: 20, jumps: [4.5], hops: [19.5] },
  long: { stop: 120, jumps: [6], hops: [118] },
  overrun: { jumps: [5] },
  never: {},
  onAndOff: { jumps: [5, 14, 24], hops: [10, 20, 32] },
  stumbleEarly: { jumps: [0.6], hops: [31] },
  stumbleLate: { jumps: [3.6], hops: [31] },
  lastMoment: { jumps: [33.9] },
};
