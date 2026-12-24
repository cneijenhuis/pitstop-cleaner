import { KNEE, newTrunk, reachFor } from './cleaner-pose.ts';
import { HOP_OFF, JUMP } from '../replay/recording.ts';
import type { Recording } from '../replay/recording.ts';
import { stepsOf } from '../replay/player.ts';
import { STEP } from '../engine/loop.ts';
import { JUMP_DURATION } from '../camera/jump.ts';
import { Round } from '../round/round.ts';
import { LEAVE_TIME } from '../round/phase.ts';
import type { RoundMoment } from '../round/phase.ts';
import { stopPlan } from '../round/stop-plan.ts';
import { STAND_POSITION } from '../camera/pose.ts';
import { carrierKeys, gunnerKeys } from './crew-plan.ts';
import { walkRoot } from './crew-walk.ts';
import { SQUIRT_TIME } from '../tools/values.ts';

/*
 * What the cleaner does all through a recorded stop, worked out once from the recording: where he is on his way onto
 * the hood, where cloth and bottle are, and how trunk and knees follow. As the whole stop is known, everything starts
 * early enough, stays within a person's speed, and any moment can be asked for in any order. Pure.
 */

/** The way onto the hood in seconds of the jump: he stands until `STAND` and kneels from `KNEEL` on. */
export const STAND = -0.5;
export const KNEEL = 0.75;
/** He goes off this much faster than he came. */
const OFF_PACE = 1.05;

/** Where his hip is on the way, at these seconds: the ends are where he stands and where he kneels. */
export const WAY = [
  [STAND, STAND_POSITION.x, STAND_POSITION.z],
  [-0.24, 1.58, -3.6],
  [0.08, 1.3, -3.0],
  [0.3, 0.99, -2.44],
  [0.45, 0.56, -2.14],
  [0.6, 0.15, -1.88],
  [KNEEL, 0, -1.66],
] as const;
/** He may go this much earlier or later than the player did, to let one of the crew pass before the nose (s). */
const GIVE = 0.6;
/** So far from his hip whoever passes should be, and what he carries before him (m). */
const ROOM = 0.95;
const AHEAD = 0.42;

/** Hands, over the glass (mm in a step), and to and from it (s). */
const HAND_STEP = 60;
const REACH_TIME = 0.42;
/** When the hands begin to reach for the glass in a jump, and can be there (s). */
const LANDED = [0.36, 0.72] as const;
/** A pause between two strokes, or two squirts, for which the hand stays there (s). */
const STAY = { cloth: 0.7, bottle: 1.4 } as const;
/** He looks up and straightens when there has been nothing to do for so long, and there will not be (s). */
const IDLE = [0.7, 1.9] as const;
/** Width of the three windows over which the trunk is averaged (s). */
const TRUNK_WINDOW = 0.18;
/** So far from its best place the trunk may be while a hand works (m). */
const SLACK = [['x', 0.07], ['z', 0.05]] as const;
/** A knee is moved once it is this far off, and how long that takes (m, s). */
const KNEE_OFF = 0.04;
const KNEE_TIME = 0.22;

const smooth = (a: number, b: number, v: number) => {
  const k = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return k * k * (3 - 2 * k);
};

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

/** How far he is on his way, `t` seconds after a jump or a hop began. */
const wayAt = (on: boolean, t: number) => (on ? Math.min(KNEEL, Math.max(STAND, t)) : Math.max(STAND, KNEEL - Math.max(0, t + 0.08) * OFF_PACE));

/** Moves each jump and hop a little if the front pair would run into him: they cross his way with a wheel in hand. */
function yieldWay(recording: Recording, leaps: { at: number; on: boolean }[], stopped: number, left: number): void {
  if (!leaps.length) return;
  const plan = stopPlan(recording.settings.stop);
  const walks = [gunnerKeys(0, plan), carrierKeys(0, plan)].flatMap((keys) => keys.flatMap(({ t, walk }) => (walk ? [{ from: t - walk.time, to: t, walk }] : [])));
  const root = { x: 0, z: 0, yaw: 0 };
  const works = (i: number) => recording.action(i) !== null;
  const room = (at: number, on: boolean) => {
    let least = ROOM;
    for (let t = on ? STAND : 0; t < 1; t += 0.05) {
      const way = wayAt(on, t);
      let k = 0;
      while (k < WAY.length - 2 && way > WAY[k + 1]![0]) k++;
      const [[a, ax, az], [b, bx, bz]] = [WAY[k]!, WAY[k + 1]!];
      const u = (way - a) / (b - a);
      const time = (at - stopped) * STEP + t;
      for (const w of walks) {
        if (time < w.from || time > w.to) continue;
        walkRoot(w.walk, time - w.from, root);
        const [dx, dz] = [ax + (bx - ax) * u - root.x, az + (bz - az) * u - root.z];
        // To the line from him to the wheel before him.
        const [fx, fz] = [Math.sin(root.yaw), Math.cos(root.yaw)];
        const along = Math.min(AHEAD, Math.max(0, dx * fx + dz * fz));
        least = Math.min(least, Math.hypot(dx - along * fx, dz - along * fz));
      }
    }
    return least;
  };
  leaps.forEach((leap, k) => {
    const { at, on } = leap;
    let [early, late] = [Math.max(at - GIVE / STEP, on ? stopped : 0), Math.min(at + GIVE / STEP, left - 0.5 / STEP)];
    if (k) early = Math.max(early, leaps[k - 1]!.at + 1 / STEP);
    if (leaps[k + 1]) late = Math.min(late, leaps[k + 1]!.at - 1 / STEP);
    // The hands are at work until just before, or just after.
    for (let i = Math.floor(at); !on && i > early; i--) if (i < recording.steps && works(i)) early = i;
    for (let i = Math.ceil(at); on && i < late + KNEEL / STEP; i++) if (i < recording.steps && works(i)) late = i - KNEEL / STEP;
    let best = { at, room: room(at, on) };
    for (let by = 3; by * STEP <= GIVE; by += 3) for (const to of [at - by, at + by]) {
      if (best.room >= ROOM || to < early || to > late) continue;
      const free = room(to, on);
      if (free > best.room + 0.02) best = { at: to, room: free };
    }
    leap.at = best.at;
  });
}

export function cleanerTrack(recording: Recording): CleanerTrack {
  const n = stepsOf(recording);
  const v = Object.fromEntries(NAMES.map((name) => [name, new Float32Array(n)])) as Record<Name, Float32Array>;

  // The round runs once more, for where he was.
  const round = new Round(recording.settings, () => ({ coverage: 0, quality: 0, zoneCoverage: 0, restCoverage: 0 }));
  round.start();
  let [stopped, stumbled, left] = [-1, -1, n];
  const leaps: { at: number; on: boolean }[] = [];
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
    if (s.at === 'jumping' && now !== was) leaps.push({ at: i - (s.progress * JUMP_DURATION) / STEP, on: s.to === 'hood' });
    was = now;
  }

  yieldWay(recording, leaps, stopped, left);
  // The way onto the hood and back.
  v.way.fill(STAND);
  leaps.forEach(({ at, on }, k) => {
    const end = leaps[k + 1]?.at ?? n;
    const begin = Math.max(0, Math.floor(at + (on ? STAND : -0.08) / STEP));
    for (let i = begin; i < Math.max(end, begin); i++) {
      const t = (i - at) * STEP;
      v.way[i] = wayAt(on, t);
      v.off[i] = on ? 0 : 1;
    }
  });
  limit(v.way, 1.3 * STEP);
  average(v.way, 2);
  limit(v.off, STEP / 0.2);

  // The turns of either hand.
  const at = { x: 0, y: 0 };
  const wipes: Turn[] = [];
  const squirts: Turn[] = [];
  for (let i = 0; i < recording.steps; i++) {
    const action = recording.action(i);
    if (!action || !recording.aim(i, at)) continue;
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
  leaps.forEach(({ at: when, on }, k) => {
    const end = leaps[k + 1]?.at ?? n;
    for (let i = k ? Math.floor(when) : 0; i < end; i++) {
      const t = (i - when) * STEP;
      const ready = on ? linear(LANDED[0], LANDED[1], t) : Math.max(0, 1 - t / 0.3);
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

  // The knees stay where they are until the trunk is too far to one side, then go after it one by one.
  const wants = (i: number, s: 0 | 1) => {
    const j = Math.min(n - 1, i + 6);
    return (s ? -KNEE.x : KNEE.x) + 0.5 * (v.x[j]! - 0.03) * (1 - 0.7 * v.idle[j]!);
  };
  const knee = [wants(0, 0), wants(0, 1)];
  let moving: { side: 0 | 1; from: number; to: number; since: number } | null = null;
  for (let i = 0; i < n; i++) {
    const down = v.way[i]! > KNEEL - 0.02;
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
      return out;
    },
  };
}
