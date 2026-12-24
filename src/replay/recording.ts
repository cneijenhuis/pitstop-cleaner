/*
 * The last stop as inputs: per fixed step what the player did with body and tools, with the points already on the
 * glass, so that the same round and tools can be run again without a camera. All room is taken once; recording a
 * step makes no garbage. Pauses are no steps, so they are not in it. Pure.
 */
import type { DirtCopy } from '../dirt/measure.ts';
import { ARRIVE_TIME, LEAVE_TIME } from '../round/phase.ts';
import type { RoundPhase } from '../round/phase.ts';
import { MAX_STOP, PULL_OFF, STUMBLE_DELAY } from '../round/round.ts';
import type { RoundSettings } from '../round/round.ts';
import { STEP } from '../engine/loop.ts';
import type { Tool } from '../tools/controls.ts';
import type { GlassPoint } from '../tools/glass-hit.ts';
import type { Action, Tools } from '../tools/tools.ts';
import { feed } from './input.ts';
import type { StepInput } from './input.ts';

/** Steps of the longest possible stop, and a second to spare. */
export const CAPACITY = Math.ceil((ARRIVE_TIME + MAX_STOP + PULL_OFF + STUMBLE_DELAY + LEAVE_TIME + 1) / STEP);
/**
 * Points of strokes kept per step: some 750 mm of glass in 1/60 s, which no finger does. More is cut short, also for
 * the tools while playing, so that both get the same. Of the squirts only the first and the last count.
 */
export const STROKE_POINTS = 20;
const POINTS = STROKE_POINTS + 2;

export const JUMP = 1;
export const HOP_OFF = 2;
const RESET = 4;
const WIPING = 8;
const AIM = 16;
/** Two bits each: how many squirts, and the tool in the hands on the hood (none, spray, cloth). */
const SQUIRTS = 5;
const HELD = 7;
const TOOLS = [null, 'spray', 'cloth'] as const;
const ACTIONS = [null, 'spray', 'wipe'] as const;

function room() {
  return {
    flags: new Uint16Array(CAPACITY),
    aim: new Float32Array(2 * CAPACITY),
    /** Squirt points, then stroke points; which of the latter begin a piece of their own. */
    points: new Float32Array(2 * POINTS * CAPACITY),
    offset: new Uint32Array(CAPACITY),
    count: new Uint8Array(CAPACITY),
    breaks: new Uint32Array(CAPACITY),
    /** What the tools then did, and where: for looking ahead. */
    action: new Uint8Array(CAPACITY),
    at: new Float32Array(2 * CAPACITY),
  };
}
type Room = ReturnType<typeof room>;

export interface Recording {
  readonly settings: Readonly<RoundSettings>;
  /** The dirt the windscreen came in with. */
  readonly start: DirtCopy;
  /** Fixed steps up to the one in which the car had left the box. */
  readonly steps: number;
  /** False once the next stop has taken its room. */
  readonly current: boolean;
  /** Bytes taken, filled or not. */
  readonly bytes: number;
  /** `JUMP` and `HOP_OFF` as asked for before step `i`. */
  events(i: number): number;
  /** The input of step `i`, made anew. */
  input(i: number): StepInput;
  /** The tool in the player's hands on the hood, or null. */
  held(i: number): Tool | null;
  /** What the tools did in step `i`. */
  action(i: number): Action | null;
  /** Writes where they did it into `out`; false if nowhere. */
  aim(i: number, out: GlassPoint): boolean;
}

export interface Recorder {
  /** A new stop, at its first moment. `start` is kept, not copied: it must stay as it is while this one is played. */
  start(settings: Readonly<RoundSettings>, start: DirtCopy): void;
  /** Forget a stop that was broken off, and the one before. */
  drop(): void;
  jump(): void;
  hopOff(): void;
  /** Gives the tools this step's input and keeps it. `phase`: of the round, after its step. */
  step(tools: Tools, input: StepInput, held: Tool | null, phase: RoundPhase, dt: number): void;
  /** The last stop, once the car has left. */
  readonly recording: Recording | null;
}

const round = (p: GlassPoint) => {
  p.x = Math.fround(p.x);
  p.y = Math.fround(p.y);
};
const meet = (a: GlassPoint, b: GlassPoint) => a.x === b.x && a.y === b.y;

/** Brings an input, in place, to what a recording holds exactly. */
function fit(input: StepInput): void {
  if (input.aim) round(input.aim);
  if (input.squirts.length > 2) input.squirts.splice(1, input.squirts.length - 2);
  input.squirts.forEach(round);
  const { strokes } = input;
  let points = 0;
  /** The pieces that leave room for one more point. */
  let kept = 0;
  for (let k = 0; k < strokes.length; k++) {
    const [from, to] = strokes[k]!;
    round(from);
    round(to);
    points += k && meet(strokes[k - 1]![1], from) ? 1 : 2;
    if (points < STROKE_POINTS) kept = k + 1;
  }
  if (points <= STROKE_POINTS) return;
  // Too long: straight on to where it ends.
  const end = strokes[strokes.length - 1]![1];
  strokes.length = kept;
  const { x, y } = strokes[kept - 1]![1];
  strokes.push([{ x, y }, end]);
}

export function createRecorder(): Recorder {
  /** Taken with the first stop. */
  let data: Room | null = null;
  let steps = 0;
  let used = 0;
  let pending = 0;
  let active = false;
  let done: Recording | null = null;
  let keep: { settings: Readonly<RoundSettings>; start: DirtCopy } | null = null;
  let generation = 0;

  function drop(): void {
    active = false;
    done = null;
    keep = null;
    steps = used = pending = 0;
    generation++;
  }

  function write(r: Room, input: StepInput, held: Tool | null, tools: Tools): void {
    const i = steps;
    const { squirts, strokes, aim } = input;
    r.flags[i] = pending | (input.reset ? RESET : 0) | (input.wiping ? WIPING : 0) | (aim ? AIM : 0) | (squirts.length << SQUIRTS) | (TOOLS.indexOf(held) << HELD);
    pending = 0;
    if (aim) {
      r.aim[2 * i] = aim.x;
      r.aim[2 * i + 1] = aim.y;
    }
    r.offset[i] = used;
    for (const p of squirts) put(r, p);
    let [count, breaks] = [0, 0];
    for (let k = 0; k < strokes.length; k++) {
      const [from, to] = strokes[k]!;
      if (!k || !meet(strokes[k - 1]![1], from)) {
        breaks |= 1 << count++;
        put(r, from);
      }
      count++;
      put(r, to);
    }
    r.count[i] = count;
    r.breaks[i] = breaks;
    const { action, aim: at } = tools.state;
    r.action[i] = ACTIONS.indexOf(action);
    r.at[2 * i] = at ? at.x : NaN;
    r.at[2 * i + 1] = at ? at.y : NaN;
  }

  function put(r: Room, p: GlassPoint): void {
    r.points[used++] = p.x;
    r.points[used++] = p.y;
  }

  function finish(r: Room): Recording {
    const { settings, start } = keep!;
    const [total, born] = [steps, generation];
    return {
      settings,
      start,
      steps: total,
      get current() {
        return born === generation;
      },
      bytes: Object.values(r).reduce((sum, a) => sum + a.byteLength, 0),
      events: (i) => r.flags[i]! & (JUMP | HOP_OFF),
      input(i) {
        const flags = r.flags[i]!;
        let at = r.offset[i]!;
        const point = (): GlassPoint => ({ x: r.points[at++]!, y: r.points[at++]! });
        const squirts: GlassPoint[] = [];
        for (let k = (flags >> SQUIRTS) & 3; k > 0; k--) squirts.push(point());
        const strokes: [GlassPoint, GlassPoint][] = [];
        let last: GlassPoint | null = null;
        for (let k = 0; k < r.count[i]!; k++) {
          if (r.breaks[i]! & (1 << k)) last = point();
          else {
            const next = point();
            strokes.push([{ x: last!.x, y: last!.y }, next]);
            last = next;
          }
        }
        const aim = flags & AIM ? { x: r.aim[2 * i]!, y: r.aim[2 * i + 1]! } : null;
        return { reset: (flags & RESET) !== 0, squirts, wiping: (flags & WIPING) !== 0, aim, strokes };
      },
      held: (i) => TOOLS[(r.flags[i]! >> HELD) & 3]!,
      action: (i) => ACTIONS[r.action[i]!] ?? null,
      aim(i, out) {
        const x = r.at[2 * i]!;
        if (Number.isNaN(x)) return false;
        out.x = x;
        out.y = r.at[2 * i + 1]!;
        return true;
      },
    };
  }

  return {
    start(settings, start) {
      drop();
      data ??= room();
      keep = { settings: { ...settings }, start };
      active = true;
    },
    drop,
    jump() {
      if (active) pending |= JUMP;
    },
    hopOff() {
      if (active) pending |= HOP_OFF;
    },
    step(tools, input, held, phase, dt) {
      fit(input);
      feed(tools, input, dt);
      if (!active) return;
      write(data!, input, held, tools);
      steps++;
      if (phase === 'over' || steps === CAPACITY) {
        active = false;
        done = finish(data!);
      }
    },
    get recording() {
      return done;
    },
  };
}
