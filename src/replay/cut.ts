/*
 * The replay cut like a broadcast: from what happened in the stop and a random seed, a list of shots with the angle
 * of each. Time runs at its own speed within a shot and jumps forward only, at a cut. Pure.
 */
import { mulberry32 } from '../dirt/random.ts';
import type { Span } from '../round/stop-plan.ts';
import type { Summary } from './summary.ts';

export type Subject = 'car' | 'cleaner' | 'crew';
export type ShotKind = 'arrival' | 'stumble' | 'jump' | 'clean' | 'tyres' | 'signal' | 'wait' | 'overrun' | 'hopOff' | 'departure';

export interface Shot {
  /** Seconds since the car began to drive in. */
  from: number;
  to: number;
  subject: Subject;
  kind: ShotKind;
  /** The pair of mechanics it is about, front or rear, where it is about one. */
  pair?: 0 | 1;
}

export interface Angle {
  id: string;
  subject: Subject;
  /** It only shows this pair. */
  pair?: 0 | 1;
  /** The kinds of shot it suits. */
  kinds: readonly ShotKind[];
  /** Whether its subject is to be seen from it at this time, in the format it is played in. */
  usable(time: number): boolean;
  /** To be taken once in every replay, where it suits (the view through the windscreen). */
  preferred?: boolean;
}

export type PlannedShot = Shot & { angle: string };

export const SHOT_MIN = 2;
export const SHOT_MAX = 5;
export const REPLAY_MIN = 20;
export const REPLAY_MAX = 30;
/** The share of the time between jump and hop off that others than the cleaner may have. */
const OTHERS = 0.35;
/** Cleaning parts to show at least, if the player was on the car long enough for them. */
const PARTS = 3;

const SUBJECT: Record<ShotKind, Subject> = {
  arrival: 'car', stumble: 'cleaner', jump: 'cleaner', clean: 'cleaner', tyres: 'crew', signal: 'crew', wait: 'cleaner', overrun: 'cleaner', hopOff: 'cleaner', departure: 'car',
};

const overlap = (a: Span, b: Span) => Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));
const within = (spans: readonly Span[], s: Span) => spans.reduce((sum, a) => sum + overlap(a, s), 0);

/** The parts every replay has, in order, without overlap. */
function fixed(s: Summary): Shot[] {
  const wanted: (Shot & { key: number })[] = [];
  const add = (kind: ShotKind, from: number, to: number, key: number) => wanted.push({ kind, subject: SUBJECT[kind], from: Math.max(0, from), to: Math.min(s.duration, to), key });
  const jump = s.jumps[0];
  const stopped = s.arrived;
  // The car pulling in, to the moment it stands; a stumble has its own shot before or after.
  const early = s.stumble !== null && s.stumble < 1.6;
  if (s.stumble === null) {
    const to = Math.min(stopped + 0.4, Math.max(stopped, (jump ?? Infinity) - 0.2));
    add('arrival', to - 3, to, stopped - 0.5);
  } else if (early) {
    const from = Math.max(0, s.stumble - 0.2);
    const to = Math.max(from + SHOT_MIN, s.stumble + 1.4);
    add('stumble', from, to, s.stumble + 0.3);
    add('arrival', to, Math.max(stopped + 0.4, to + SHOT_MIN), stopped - 0.1);
  } else {
    add('arrival', s.stumble - 3, s.stumble, s.stumble - 0.5);
    add('stumble', s.stumble!, s.stumble! + 2.2, s.stumble! + 0.3);
  }
  if (jump !== undefined) add('jump', jump - 0.5, jump + 1.9, jump + 0.3);
  if (s.release > s.done + 1) add('overrun', s.done - 0.4, s.done + 2.4, s.done + 1);
  const hop = s.hops.at(-1);
  if (hop !== undefined) add('hopOff', hop - 0.7, hop + 1.5, hop + 0.3);
  add('departure', s.release - 0.2, s.release + 3, s.release + 1.5);

  wanted.sort((a, b) => a.key - b.key);
  const shots: Shot[] = [];
  for (const { key, ...shot } of wanted) {
    const last = shots.at(-1);
    if (last && shot.from < last.to) {
      // Already in the picture: the one before goes on a little instead.
      if (key < last.to && shot.kind !== 'departure' && shot.to - last.from <= SHOT_MAX) {
        last.to = Math.max(last.to, shot.to);
        continue;
      }
      shot.from = last.to;
    }
    shot.to = Math.min(s.duration, Math.max(shot.to, shot.from + SHOT_MIN));
    if (shot.to - shot.from >= SHOT_MIN - 1e-9) shots.push(shot);
    else if (last) last.to = Math.min(last.from + SHOT_MAX, shot.to);
  }
  return shots;
}

export function cutShots(summary: Summary, seed: number): Shot[] {
  const random = mulberry32(seed);
  const shots = fixed(summary);
  const length = () => shots.reduce((sum, a) => sum + a.to - a.from, 0);
  const target = 23 + 4 * random();
  const jump = summary.jumps[0] ?? Infinity;
  const hop = summary.hops.at(-1) ?? summary.release;
  const onCar: Span = { from: jump, to: hop };
  const standing: Span = { from: summary.arrived, to: summary.release };

  /** The free times between the shots. */
  const gaps = (): Span[] => {
    const free: Span[] = [];
    let from = 0;
    for (const a of shots) {
      if (a.from - from >= SHOT_MIN) free.push({ from, to: a.from });
      from = a.to;
    }
    if (summary.duration - from >= SHOT_MIN) free.push({ from, to: summary.duration });
    return free;
  };
  /** How much of the time between jump and hop off is others' than the cleaner's, with `more` added. */
  const others = (more: Span) => {
    let [all, theirs] = [within([onCar], more), within([onCar], more)];
    for (const a of shots) {
      const t = overlap(a, onCar);
      all += t;
      if (a.subject !== 'cleaner') theirs += t;
    }
    return all > 0 ? theirs / all : 0;
  };
  /**
   * Adds the best window of `want` seconds (less where only less is free) that `value` gives a score, with a bit of
   * chance. False if none does.
   */
  const place = (want: number, value: (w: Span) => { kind: ShotKind; score: number; pair?: 0 | 1 } | null): boolean => {
    let best: Shot | null = null;
    let most = -Infinity;
    for (const gap of gaps()) {
      const size = Math.min(want, gap.to - gap.from);
      const last = gap.to - size;
      for (let from = gap.from; ; from = Math.min(last, from + 0.25)) {
        const w = { from, to: from + size };
        // No slivers too short for a shot: flush with a neighbour, or with room for another on both sides.
        const [before, after] = [from - gap.from, last - from];
        const found = before < 1e-6 || after < 1e-6 || (before >= SHOT_MIN && after >= SHOT_MIN) ? value(w) : null;
        if (found) {
          const score = found.score + 0.6 * random();
          if (score > most) [most, best] = [score, { ...w, kind: found.kind, subject: SUBJECT[found.kind], pair: found.pair }];
        }
        if (from >= last) break;
      }
    }
    if (!best) return false;
    shots.push(best);
    shots.sort((a, b) => a.from - b.from);
    return true;
  };
  const short = () => SHOT_MIN + 0.2 + 0.5 * random();
  const busy = (w: Span) => summary.activity(w.from, w.to) / (w.to - w.from);
  const cleaning = (w: Span) => (within(summary.hood, w) >= 0.8 * (w.to - w.from) ? { kind: 'clean' as const, score: busy(w) + 3 * summary.atWork(w.from, w.to) } : null);

  // The parts of the cleaning first, one from each third of the time on the car where that can be.
  const hood = summary.hood.reduce((sum, a) => sum + a.to - a.from, 0);
  const at = (share: number) => {
    let left = share * hood;
    for (const a of summary.hood) {
      if (left <= a.to - a.from) return a.from + left;
      left -= a.to - a.from;
    }
    return summary.hood.at(-1)?.to ?? 0;
  };
  // The crew at the wheels first, where it takes the cleaner's place and the liveliest cleaning as little as can be.
  /** A moment of `kind` that a window shows: all of a short one, a good second of a long one. */
  const shows = (w: Span, kind: 'mishap') => summary.moments.find((m) => m.kind === kind && overlap(w, m) >= Math.min(1.2, 0.8 * (m.to - m.from)));
  // What goes wrong is worth more than another wheel change.
  const tyres = (w: Span) => {
    const work = within(summary.wheels, w);
    const wrong = shows(w, 'mishap');
    return work >= 0.8 ? { kind: 'tyres' as const, pair: wrong?.pair, score: work / 4 + (wrong ? 3 : 0) - (others(w) > OTHERS ? 5 : 0) - 0.3 * busy(w) } : null;
  };
  const signal = (w: Span) => {
    // The hand must be up for all of it.
    const hand = summary.moments.find((m) => m.kind === 'signal' && overlap(w, m) >= w.to - w.from - 0.2);
    return hand ? { kind: 'signal' as const, pair: hand.pair, score: 1 - 0.3 * busy(w) } : null;
  };
  // Short, and there is little of it: before the others take its time.
  place(SHOT_MIN, signal);
  place(short(), tyres);
  const waiting = (w: Span) => (within([standing], w) >= 0.8 * (w.to - w.from) && within([onCar], w) === 0 ? { kind: 'wait' as const, score: 0 } : null);
  if (!summary.jumps.length) place(short(), waiting);
  const size = Math.max(SHOT_MIN, Math.min(2.6, hood / PARTS));
  const cleans = () => shots.filter((a) => a.kind === 'clean').length;
  for (let third = 0; third < PARTS && hood >= SHOT_MIN; third++) {
    const part = { from: at(third / PARTS), to: at((third + 1) / PARTS) };
    place(size, (w) => (overlap(w, part) >= 0.5 * size ? cleaning(w) : null));
  }
  while (cleans() < PARTS && place(SHOT_MIN, cleaning));
  // And the liveliest of the rest, until it is long enough.
  while (length() < target - 1) {
    const want = Math.min(Math.max(SHOT_MIN, target - length()), 2.6 + random());
    const added = place(want, (w) => {
      if (summary.jumps.slice(1).some((j) => w.from <= j && w.to >= j + 0.65)) return { kind: 'jump', score: 6 };
      if (summary.hops.slice(0, -1).some((h) => w.from <= h && w.to >= h + 0.65)) return { kind: 'hopOff', score: 5 };
      if (summary.release > summary.done + 1 && overlap(w, { from: summary.done, to: summary.release }) >= w.to - w.from - 0.1) return { kind: 'overrun', score: 2 + busy(w) };
      const clean = cleaning(w);
      if (clean) return { kind: 'clean', score: 1.5 + clean.score };
      const wheels = tyres(w);
      // Never on the car, crew and waiting cleaner take turns.
      const turn = !summary.jumps.length && shots.filter((a) => a.kind === 'tyres').length > shots.filter((a) => a.kind === 'wait').length;
      if (wheels && !turn && others(w) <= OTHERS) return { kind: 'tyres', pair: wheels.pair, score: 1 };
      // Beside the car, waiting; on it and nothing else to show, the cleaner still.
      if (within([standing], w) >= 0.8 * (w.to - w.from)) return { kind: within([onCar], w) > 0 ? 'clean' : 'wait', score: 0.3 };
      return null;
    });
    if (!added) break;
  }
  // Short of it still: the shots go on into free time.
  for (let i = 0; i < shots.length && length() < REPLAY_MIN + 0.5; i++) {
    const a = shots[i]!;
    // Longer, the hand would be down again.
    if (a.kind === 'signal') continue;
    const was = { from: a.from, to: a.to };
    const limit = shots[i + 1]?.from ?? summary.duration;
    a.to = Math.min(limit, a.from + SHOT_MAX, a.to + (REPLAY_MIN + 0.5 - length()));
    const back = shots[i - 1]?.to ?? 0;
    a.from = Math.max(back, a.to - SHOT_MAX, a.from - Math.max(0, REPLAY_MIN + 0.5 - length()));
    // A shot of the wheels stays on the work at them.
    if (a.kind === 'tyres' && within(summary.wheels, a) < 0.8 * (a.to - a.from)) Object.assign(a, was);
  }
  return shots;
}

/** Whether the subject is seen for most of the shot. */
function seen(angle: Angle, { from, to }: Shot): boolean {
  let [good, all] = [0, 0];
  for (let t = from; t <= to + 1e-9; t += 0.25, all++) if (angle.usable(t)) good++;
  return good >= 0.8 * all;
}

/**
 * An angle for every shot, at random among those that suit its kind and see its subject; never the same twice in a
 * row, and ones not used yet rather than others. Where none suits, the nearest that does.
 */
export function chooseAngles(shots: readonly Shot[], angles: readonly Angle[], seed: number): PlannedShot[] {
  const random = mulberry32(seed ^ 0x5eed);
  const uses = new Map<string, number>();
  const ofPair = (a: Angle, shot: Shot) => a.pair === undefined || shot.pair === undefined || a.pair === shot.pair;
  const suits = (a: Angle, shot: Shot) => a.kinds.includes(shot.kind) && a.subject === shot.subject && ofPair(a, shot) && seen(a, shot);
  // The preferred view gets one of the shots it suits, chosen at random.
  const given = new Map<number, Angle>();
  for (const angle of angles.filter((a) => a.preferred)) {
    const fits = shots.map((shot, i) => (suits(angle, shot) && !given.has(i) ? i : -1)).filter((i) => i >= 0);
    if (fits.length) given.set(fits[Math.floor(random() * fits.length)]!, angle);
  }
  const plan: PlannedShot[] = [];
  shots.forEach((shot, i) => {
    const before = plan.at(-1)?.angle;
    let angle = given.get(i);
    if (!angle || angle.id === before) {
      const others = angles.filter((a) => a.id !== before && a.id !== given.get(i + 1)?.id);
      const usual = others.filter((a) => !a.preferred);
      const pool =
        [
          usual.filter((a) => suits(a, shot)),
          usual.filter((a) => a.kinds.includes(shot.kind) && ofPair(a, shot) && seen(a, shot)),
          usual.filter((a) => a.subject === shot.subject && seen(a, shot)),
          others.filter((a) => seen(a, shot)),
          others,
          angles,
        ].find((list) => list.length) ?? [];
      const weights = pool.map((a) => 1 / (1 + 3 * (uses.get(a.id) ?? 0)));
      let pick = random() * weights.reduce((sum, w) => sum + w, 0);
      angle = pool.find((_, k) => (pick -= weights[k]!) <= 0) ?? pool.at(-1)!;
    }
    uses.set(angle.id, (uses.get(angle.id) ?? 0) + 1);
    plan.push({ ...shot, angle: angle.id });
  });
  return plan;
}

/** The whole cut of one replay. */
export const planReplay = (summary: Summary, angles: readonly Angle[], seed: number): PlannedShot[] => chooseAngles(cutShots(summary, seed), angles, seed);
