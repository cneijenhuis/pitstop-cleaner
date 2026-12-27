import { onShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';
import { KNEE, newTrunk, reachFor } from './cleaner-pose.ts';
import { HOP_OFF, JUMP } from '../replay/recording.ts';
import type { Recording } from '../replay/recording.ts';
import { stepsOf } from '../replay/player.ts';
import { STEP } from '../engine/loop.ts';
import { JUMP_TIME, wayAlong } from '../camera/jump.ts';
import { Lean } from '../camera/lean.ts';
import { hoodPoseFor } from '../camera/controller.ts';
import { Round } from '../round/round.ts';
import { LEAVE_TIME } from '../round/phase.ts';
import type { RoundMoment } from '../round/phase.ts';
import { STAND_POSITION } from '../camera/pose.ts';
import { SQUIRT_TIME } from '../tools/values.ts';
import { GLASS_UV_SIZE, glassCenter, glassOutline } from './windscreen.ts';

/*
 * What the cleaner does all through a recorded stop, worked out once from the recording: where he is on his way onto
 * the hood, where cloth and bottle are, and how trunk and knees follow. As the whole stop is known, everything starts
 * early enough, stays within a person's speed, and any moment can be asked for in any order. Pure.
 */

/** The way onto the hood, 0 to 1 as `wayAlong` has it for the player's eyes: he stands at `STAND` and kneels at `KNEEL`. */
export const STAND = 0;
export const KNEEL = 1;

/** Where his hip is on the way: the ends are where he stands and where he kneels. */
export const WAY: [at: number, x: number, z: number][] = [];
onShape((shape) => {
  const { wide, long, glassZ } = fitOf(shape);
  WAY.length = 0;
  WAY.push(
    [STAND, STAND_POSITION.x, STAND_POSITION.z],
    [0.2, 1.48 + wide, -3.38 - long],
    [0.42, 1.27 + wide, -2.82 - long],
    [0.56, 1.06 + wide, -2.46 - long],
    [0.7, 0.74 + wide, -2.2 - long],
    // Over onto the hood: half by the nose, half by the glass.
    [0.85, 0.33 + wide / 2, -1.94 + (glassZ - long) / 2],
    [KNEEL, 0, -1.66 + glassZ],
  );
});

/** Hands, over the glass (mm in a step), and to and from it (s). */
const HAND_STEP = 80;
const REACH_TIME = 0.42;
/** Where on the way the hands begin to reach for the glass, and can be there. */
const LANDED = [0.62, 0.97] as const;
/** A pause between two strokes, or two squirts, for which the hand stays there (s). */
const STAY = { cloth: 0.7, bottle: 1.4 } as const;
/** He looks up and straightens when there has been nothing to do for so long, and there will not be (s). */
const IDLE = [0.7, 1.9] as const;
/** Width of the three windows over which the trunk is averaged (s). */
const TRUNK_WINDOW = 0.18;
/** So far from its best place the trunk may be while a hand works (m). */
const SLACK = [['x', 0.07], ['z', 0.05]] as const;
/** Share of the player's own lean on an upright phone that his trunk leans further than the reach of the hands asks for. */
const LEANS = 0.5;
/** A knee is moved once it is this far off, and how long that takes (m, s). */
const KNEE_OFF = 0.04;
const KNEE_TIME = 0.22;

const smooth = (a: number, b: number, v: number) => {
  const k = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return k * k * (3 - 2 * k);
};

/** Of the unrolled glass (mm). */
let GLASS_WIDTH: number;
onShape(() => (GLASS_WIDTH = GLASS_UV_SIZE.u * 1000));

/** The same without the ends drawn out: the hands do that themselves. */
const linear = (a: number, b: number, v: number) => (v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a));

/** Values that are kept for every step of the replay. */
const NAMES = [
  'way', 'off', 'clothX', 'clothY', 'cloth', 'hover', 'bottleX', 'bottleY', 'bottle', 'pull',
  'x', 'z', 'twist', 'idle', 'lookX', 'lookY', 'kneeL', 'liftL', 'kneeR', 'liftR',
] as const;
type Name = (typeof NAMES)[number];
/** Shares go from 0 to 1, places are in mm on the glass or in metres. */
export type Now = Record<Name, number> & {
  /** Seconds since the last squirt began, and where it went. */
  squirt: number;
  wetX: number;
  wetY: number;
};

/** Each value no further than `most` from its neighbours: half of what is too fast is done early, half late. */
function limit(v: Float32Array, most: number): void {
  const [there, back] = [v.slice(), v.slice()];
  for (let i = 1; i < v.length; i++) there[i] = Math.min(there[i - 1]! + most, Math.max(there[i - 1]! - most, v[i]!));
  for (let i = v.length - 2; i >= 0; i--) back[i] = Math.min(back[i + 1]! + most, Math.max(back[i + 1]! - most, v[i]!));
  for (let i = 0; i < v.length; i++) v[i] = (there[i]! + back[i]!) / 2;
}

/** The same for a place on the glass, by its distance. */
function limitWay(x: Float32Array, y: Float32Array, most: number): void {
  const n = x.length;
  const run = (from: number, by: 1 | -1) => {
    const [a, b] = [x.slice(), y.slice()];
    for (let i = from + by; i >= 0 && i < n; i += by) {
      const [dx, dy] = [x[i]! - a[i - by]!, y[i]! - b[i - by]!];
      const k = Math.min(1, most / (Math.hypot(dx, dy) || 1));
      a[i] = a[i - by]! + dx * k;
      b[i] = b[i - by]! + dy * k;
    }
    return [a, b] as const;
  };
  const [there, back] = [run(0, 1), run(n - 1, -1)];
  for (let i = 0; i < n; i++) {
    x[i] = (there[0][i]! + back[0][i]!) / 2;
    y[i] = (there[1][i]! + back[1][i]!) / 2;
  }
}

/** Mean over a window of 2 `half` + 1 steps around each. */
function average(v: Float32Array, half: number): void {
  const n = v.length;
  let sum = 0;
  const from = v.slice();
  const at = (i: number) => from[Math.min(n - 1, Math.max(0, i))]!;
  for (let i = -half; i <= half; i++) sum += at(i);
  for (let i = 0; i < n; i++) {
    v[i] = sum / (2 * half + 1);
    sum += at(i + half + 1) - at(i - half);
  }
}

/** A time during which a hand is needed on or before the glass (first and last step), and where it is then. */
interface Turn {
  from: number;
  to: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The hand from turn to turn: `x`, `y` between them, and in `near` whether it is there (1) or at rest (0). It stays
 * for short pauses, unless `busy` says that the other hand needs the room; `rise` gets how it hops over them.
 */
function between(turns: readonly Turn[], x: Float32Array, y: Float32Array, near: Float32Array, rise: Float32Array | null, stay: number, busy: (a: number, b: number) => boolean): void {
  const n = x.length;
  if (!turns.length) return;
  const ramp = REACH_TIME / STEP;
  const [first, last] = [turns[0]!, turns.at(-1)!];
  for (let i = 0; i < first.from; i++) {
    x[i] = first.x0;
    y[i] = first.y0;
    near[i] = linear(first.from - ramp, first.from, i);
  }
  for (let i = last.to + 1; i < n; i++) {
    x[i] = last.x1;
    y[i] = last.y1;
    near[i] = 1 - linear(last.to, last.to + ramp, i);
  }
  turns.forEach((t, k) => {
    for (let i = t.from; i <= t.to; i++) near[i] = 1;
    const next = turns[k + 1];
    if (!next) return;
    const gap = next.from - t.to;
    const away = gap * STEP > stay || busy(t.to, next.from);
    const half = Math.min(ramp, gap / 2);
    for (let i = t.to + 1; i < next.from; i++) {
      const u = away ? smooth(t.to + half * 0.4, next.from - half * 0.4, i) : smooth(t.to, next.from, i);
      x[i] = t.x1 + (next.x0 - t.x1) * u;
      y[i] = t.y1 + (next.y0 - t.y1) * u;
      near[i] = away ? Math.max(1 - linear(t.to, t.to + half, i), linear(next.from - half, next.from, i)) : 1;
      if (rise && !away) rise[i] = Math.min(0.05, 0.012 + 0.09 * gap * STEP) * Math.sin((Math.PI * (i - t.to)) / gap) ** 2;
    }
  });
}

export interface CleanerTrack {
  /** Steps of the replay, the car driving on included. */
  readonly steps: number;
  readonly stop: number;
  readonly seed: number;
  /** Steps in which the car stood still, a stumble began (or -1), and the car left. */
  readonly stopped: number;
  readonly stumbled: number;
  readonly left: number;
  /** When the first jump begins (steps; behind the end if there is none). */
  readonly leapt: number;
  /** Every value at `step` steps into the replay, also between two. */
  at(step: number, out: Now): Now;
  /** The round then. */
  moment(step: number, out: RoundMoment): RoundMoment;
}

export const newNow = (): Now => ({ ...(Object.fromEntries(NAMES.map((n) => [n, 0])) as Record<Name, number>), squirt: 99, wetX: 0, wetY: 0 });

/** A jump or a hop: when it begins (steps), whether it is one onto the hood, and how long it takes (s). */
interface Leap {
  at: number;
  on: boolean;
  duration: number;
}
/** How far he is on his way, `t` seconds after a leap began. What the player waits to let somebody pass, he stands still. */
function wayAt({ on, duration }: Leap, t: number): number {
  const to = on ? 'hood' : 'standing';
  const usual = Math.min(duration, JUMP_TIME[to]);
  return wayAlong(to, (t - (duration - usual)) / usual);
}

/**
 * `mirrored`: he will be seen in a mirror (a box on the left of the car), and the glass, which is not, has to be
 * worked where it was: all his places on it are planned from left to right. He is then left-handed.
 */
export function cleanerTrack(recording: Recording, mirrored = false): CleanerTrack {
  const n = stepsOf(recording);
  const v = Object.fromEntries(NAMES.map((name) => [name, new Float32Array(n)])) as Record<Name, Float32Array>;

  // The round runs once more, for where he was.
  const round = new Round(recording.settings, () => ({ coverage: 0, quality: 0, zoneCoverage: 0, restCoverage: 0 }));
  round.start();
  let [stopped, stumbled, left] = [-1, -1, n];
  const leaps: Leap[] = [];
  let was = 'standing';
  for (let i = 0; i < n; i++) {
    const events = i < recording.steps ? recording.events(i) : 0;
    if (events & JUMP) round.jump();
    if (events & HOP_OFF) round.hopOff();
    round.step(STEP);
    const s = round.stance;
    if (stopped < 0 && round.phase === 'stopped') stopped = i;
    if (left === n && round.phase === 'leaving') left = i;
    if (stumbled < 0 && s.at === 'standing' && s.stumble !== null) stumbled = i;
    const now = s.at === 'jumping' ? `to ${s.to}` : s.at;
    if (s.at === 'jumping' && now !== was) leaps.push({ at: i - 1, on: s.to === 'hood', duration: JUMP_TIME[s.to] });
    // Once he is there it is known how long it took.
    if (s.at !== 'jumping' && was.startsWith('to ')) leaps.at(-1)!.duration = (i - leaps.at(-1)!.at) * STEP;
    was = now;
  }

  // The way onto the hood and back, with a softer start and end than the eyes of the player have.
  v.way.fill(STAND);
  leaps.forEach((leap, k) => {
    const end = leaps[k + 1]?.at ?? n;
    for (let i = leap.at; i < end; i++) {
      v.way[i] = wayAt(leap, (i - leap.at) * STEP);
      v.off[i] = leap.on ? 0 : 1;
    }
  });
  for (let k = 0; k < 2; k++) average(v.way, 4);
  limit(v.off, STEP / 0.2);

  // The turns of either hand.
  const at = { x: 0, y: 0 };
  const wipes: Turn[] = [];
  const squirts: Turn[] = [];
  for (let i = 0; i < recording.steps; i++) {
    const action = recording.action(i);
    if (!action || !recording.aim(i, at)) continue;
    if (mirrored) at.x = GLASS_WIDTH - at.x;
    if (action === 'wipe') {
      v.clothX[i] = at.x;
      v.clothY[i] = at.y;
      const last = wipes.at(-1);
      // On and on without a gap.
      if (last && last.to === i - 1) Object.assign(last, { to: i, x1: at.x, y1: at.y });
      else wipes.push({ from: i, to: i, x0: at.x, y0: at.y, x1: at.x, y1: at.y });
    } else {
      const last = squirts.at(-1);
      if (last && last.to === i - 1 && last.x0 === at.x && last.y0 === at.y) last.to = i;
      else squirts.push({ from: i, to: i, x0: at.x, y0: at.y, x1: at.x, y1: at.y });
    }
  }
  const met = (list: readonly Turn[], a: number, b: number) => list.some((t) => t.from < b && t.to > a);
  between(wipes, v.clothX, v.clothY, v.cloth, v.hover, STAY.cloth, () => false);
  for (const t of squirts) for (let i = t.from; i <= t.to; i++) [v.bottleX[i], v.bottleY[i]] = [t.x0, t.y0];
  between(squirts, v.bottleX, v.bottleY, v.bottle, null, STAY.bottle, (a, b) => met(wipes, a, b));
  limitWay(v.clothX, v.clothY, HAND_STEP);
  average(v.clothX, 1);
  average(v.clothY, 1);
  limitWay(v.bottleX, v.bottleY, HAND_STEP);
  // Not before he has landed, and no longer once he hops off.
  leaps.forEach((leap, k) => {
    const end = leaps[k + 1]?.at ?? n;
    // He may be on his way off already by the time the eyes of the player are not.
    const gone = leap.at + (leap.duration - Math.min(leap.duration, JUMP_TIME.standing)) / STEP;
    for (let i = k ? leap.at : 0; i < end; i++) {
      const ready = leap.on ? linear(LANDED[0], LANDED[1], v.way[i]!) : Math.max(0, 1 - Math.max(0, (i - gone) * STEP) / 0.3);
      v.cloth[i] = Math.min(v.cloth[i]!, ready);
      v.bottle[i] = Math.min(v.bottle[i]!, ready);
    }
  });
  // The lever goes in as the squirt begins, and back when it is over.
  const pressed = Math.round(SQUIRT_TIME / STEP);
  for (const { from } of squirts) {
    for (let i = Math.max(0, from - 4); i < Math.min(n, from + pressed + 9); i++) {
      v.pull[i] = Math.max(v.pull[i]!, i < from + pressed - 2 ? smooth(from - 4, from + 1, i) : 1 - smooth(from + pressed - 2, from + pressed + 8, i));
    }
  }

  // The trunk goes where the next or the last work is, whichever is closer in time.
  const dist = new Float32Array(n).fill(1e6);
  const kind = new Uint8Array(n);
  const px = new Float32Array(n).fill(440);
  const py = new Float32Array(n).fill(270);
  for (const [list, spray] of [[wipes, 0], [squirts, 1]] as const) for (const t of list) for (let i = t.from; i <= t.to; i++) {
    dist[i] = 0;
    kind[i] = spray;
    px[i] = spray ? t.x0 : v.clothX[i]!;
    py[i] = spray ? t.y0 : v.clothY[i]!;
  }
  for (const by of [1, -1]) for (let i = by > 0 ? 1 : n - 2; i >= 0 && i < n; i += by) {
    if (dist[i - by]! + 1 >= dist[i]!) continue;
    dist[i] = dist[i - by]! + 1;
    kind[i] = kind[i - by]!;
    px[i] = px[i - by]!;
    py[i] = py[i - by]!;
  }
  const trunk = newTrunk();
  for (let i = 0; i < n; i++) {
    at.x = px[i]!;
    at.y = py[i]!;
    reachFor(at, kind[i]!, trunk);
    v.x[i] = trunk.x;
    v.z[i] = trunk.z;
    v.twist[i] = trunk.twist;
    v.idle[i] = smooth(IDLE[0], IDLE[1], dist[i]! * STEP);
    v.lookX[i] = at.x;
    v.lookY[i] = at.y;
  }
  const half = Math.round(TRUNK_WINDOW / STEP / 2);
  const ideal = { x: v.x.slice(), z: v.z.slice() };
  for (const name of ['x', 'z', 'twist', 'idle', 'lookX', 'lookY'] as const) for (let k = 0; k < 3; k++) average(v[name], half);
  // Where a hand is on the glass he has to be near enough all the same.
  for (const [name, most] of SLACK) {
    for (let i = 0; i < n; i++) if (dist[i]! < 4) v[name][i] = Math.min(ideal[name][i]! + most, Math.max(ideal[name][i]! - most, v[name][i]!));
    for (let k = 0; k < 2; k++) average(v[name], 4);
  }

  // And as the player leaned, his knees where they would be without: worked out from the same strokes by the same function.
  const upright = v.x.slice();
  const lean = new Lean();
  const rest = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, 390 / 844);
  lean.reset(rest);
  for (let i = 0; i < n; i++) {
    lean.step(STEP, rest, false, false);
    v.x[i] = v.x[i]! + LEANS * (lean.pose.position.x - rest.position.x);
    v.z[i] = v.z[i]! + LEANS * Math.max(0, lean.pose.position.z - rest.position.z);
    if (dist[i] === 0) lean.work({ action: kind[i] ? 'spray' : 'wipe', aim: { x: px[i]!, y: py[i]! }, finger: null, under: null }, 1);
  }

  // The knees stay where they are until the trunk is too far to one side, then go after it one by one.
  const wants = (i: number, s: 0 | 1) => {
    const j = Math.min(n - 1, i + 6);
    return (s ? -KNEE.x : KNEE.x) + 0.5 * (upright[j]! - 0.03) * (1 - 0.7 * v.idle[j]!);
  };
  const knee = [wants(0, 0), wants(0, 1)];
  let moving: { side: 0 | 1; from: number; to: number; since: number } | null = null;
  for (let i = 0; i < n; i++) {
    const down = v.way[i]! > KNEEL - 0.01;
    if (!down) {
      moving = null;
      knee[0] = wants(i, 0);
      knee[1] = wants(i, 1);
    } else if (!moving) {
      const [a, b] = [wants(i, 0) - knee[0]!, wants(i, 1) - knee[1]!];
      // The knee on the side he goes to first, or they would meet.
      const side = Math.abs(Math.abs(a) - Math.abs(b)) > 0.02 ? (Math.abs(a) > Math.abs(b) ? 0 : 1) : a > 0 ? 0 : 1;
      if (Math.abs(side ? b : a) > KNEE_OFF) moving = { side, from: knee[side]!, to: wants(Math.min(n - 1, i + Math.round(KNEE_TIME / STEP)), side), since: i };
    }
    let lift = 0;
    if (moving) {
      const u = ((i - moving.since) * STEP) / KNEE_TIME;
      knee[moving.side] = moving.from + (moving.to - moving.from) * smooth(0, 1, u);
      lift = 0.022 * Math.sin(Math.PI * Math.min(1, u)) ** 2;
    }
    v.kneeL[i] = knee[0]!;
    v.kneeR[i] = knee[1]!;
    v.liftL[i] = moving?.side === 0 ? lift : 0;
    v.liftR[i] = moving?.side === 1 ? lift : 0;
    if (moving && (i - moving.since) * STEP >= KNEE_TIME) moving = null;
  }

  const starts = squirts.map((t) => t.from);
  return {
    steps: n,
    stop: recording.settings.stop,
    seed: recording.settings.seed,
    stopped,
    stumbled,
    left,
    leapt: leaps[0]?.at ?? n + 1e3,
    at(step, out) {
      // Values belong to the end of their step.
      const s = Math.min(n - 1, Math.max(0, step - 1));
      const i = Math.min(n - 2, Math.floor(s));
      const u = s - i;
      for (const name of NAMES) out[name] = v[name][i]! + (v[name][i + 1]! - v[name][i]!) * u;
      let [low, high] = [0, starts.length];
      while (low < high) {
        const mid = (low + high) >> 1;
        if (starts[mid]! <= s) low = mid + 1;
        else high = mid;
      }
      const last = squirts[low - 1];
      out.squirt = last ? (s - last.from) * STEP : 99;
      out.wetX = last?.x0 ?? 0;
      out.wetY = last?.y0 ?? 0;
      return out;
    },
    moment(step, out) {
      const s = Math.max(0, step - 1);
      const [a, b] = s < stopped ? (['arriving', 0] as const) : s < left ? (['stopped', stopped] as const) : (['leaving', left] as const);
      out.phase = a;
      out.t = (s - b + (a === 'arriving' ? 1 : 0)) * STEP;
      if (a === 'leaving' && out.t >= LEAVE_TIME) [out.phase, out.t] = ['over', out.t - LEAVE_TIME];
      out.stop = recording.settings.stop;
      out.seed = recording.settings.seed;
      return out;
    },
  };
}
