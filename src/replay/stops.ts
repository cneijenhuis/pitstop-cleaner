/* Stops played by a script and recorded, for the tests of the replay. */
import { generate } from '../dirt/generate.ts';
import { LEVELS } from '../dirt/levels.ts';
import type { Level } from '../dirt/levels.ts';
import { cleanedShares, copyDirt, coverage, quality } from '../dirt/measure.ts';
import { driverZone } from '../dirt/sight-zone.ts';
import { mulberry32 } from '../dirt/random.ts';
import { STEP } from '../engine/loop.ts';
import { Round } from '../round/round.ts';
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
  hands?: 'busy' | 'wild' | 'none';
  seed?: number;
}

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
    const input = on && script.hands !== 'none' ? hands(random, i, script.hands === 'wild', finger) : { reset: true, squirts: [], wiping: false, aim: null, strokes: [] };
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
