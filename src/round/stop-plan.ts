import { carShape } from '../cars/current.ts';
import { mulberry32 } from '../dirt/random.ts';
import type { RoundMoment } from './phase.ts';

/*
 * The timetable of a stop: what car and crew do when, in seconds from the moment the car stands still. The
 * picture and the sounds both follow it, so that they always match. Pure.
 */

/** A stretch of time in which something happens. */
export interface Span {
  from: number;
  to: number;
}

/** One wheel, in the order front left, front right, rear left, rear right (as seen by the driver). */
export interface WheelPlan {
  /**
   * The air gun loosens the nut; then the gun mechanic pulls at the old wheel, which breaks free at `free` (late if it
   * sticks), and has rolled it aside at `aside`.
   */
  loosen: Span;
  off: Span;
  free: number;
  aside: number;
  /** The tyre carrier wiggles the new wheel onto the hub, where it sits at `seated`; then the gun tightens the nut. */
  on: Span;
  seated: number;
  tighten: Span;
  /** The gun was put on before, but did not catch. */
  slips: { loosen: Span | null; tighten: Span | null };
  /** The carrier picks the old wheel up from there, and has laid it down on the side of the garages. */
  lifted: Span;
  laid: number;
}

/** A gun mechanic and a tyre carrier, who change the wheel on the side of the garages first, then the one opposite. */
export interface PairPlan {
  /** Numbers of the two wheels in `wheels`. */
  first: number;
  second: number;
  /** The gun mechanic goes round the car. */
  round: Span;
  /** The carrier picks the second new wheel up, brings it round the car, and takes the second old one back. */
  pick: Span;
  bring: Span;
  back: Span;
  /** The gun mechanic raises a hand to report the work done: from when it leaves the gun until it is up. */
  hand: Span;
  /**
   * The car controller nods to him, he lowers the hand, waits, and raises it again once the hose is off, for the
   * release. Null if there is no time for that between: then it stays up.
   */
  rest: { nod: number; lower: Span; raise: Span } | null;
  /** The air hose, let go by the gun, is drawn back to the garage. */
  reel: Span;
}

export type MishapKind = 'loosen' | 'tighten' | 'off' | 'on';
/** Something that goes wrong at wheel `wheel`, and the seconds it costs. */
export interface Mishap {
  wheel: number;
  kind: MishapKind;
  cost: number;
}

export interface StopPlan {
  /** The built-in air jacks lift the car, and let it down again. */
  up: Span;
  down: Span;
  wheels: readonly WheelPlan[];
  /** The one at the front, the one at the rear. */
  pairs: readonly [PairPlan, PairPlan];
  mishaps: readonly Mishap[];
  /** Fuel flows. */
  fuel: Span;
  /** The engine is started for the departure. */
  ignition: number;
  /** All is done, and the car may go. */
  done: number;
}

/** How far the jacks lift the car (m). */
export const LIFT = 0.09;

/** How far the wheels hang down when the jacks lift the car (m). */
export const DROOP = 0.03;

/** The shortest stop in which two pairs can change four wheels (s). */
export const SHORTEST = 20;

/** Seconds from pulling at an old wheel until it breaks free, and of wiggling a new one onto its hub, if nothing goes wrong. */
export const WHEEL_FREE = 0.45;
export const WHEEL_WIGGLE = 0.5;
/** What a mishap costs at least and at most (s). */
export const MISHAP = [0.5, 1.5] as const;
/** What the one gun costs that does not catch in every stop, so that there is time to notice it, if the stop has that time (s). */
const NOTICED = 1;
/**
 * How long a gun stutters on a nut without catching, at most and as a share of what it costs (s), and when it jumps
 * off the nut in that time: ever more slowly and weakly. Heard and seen from the same times.
 */
export const SLIP = 0.45;
const SLIP_SHARE = 0.5;
export const SLIP_BLOWS = [0, 0.042, 0.088, 0.138, 0.193, 0.256, 0.33, 0.41] as const;
export const blowForce = (at: number): number => 1 - (0.75 * at) / SLIP;

/** Seconds the way round the car takes at a jog: with the gun, with a new wheel, and further, with an old one. */
const ROUND = 2.5;
const BRING = 3.05;
const BACK = 3.3;
/** Nobody is at a wheel before the car is up. */
const PAIRS = [{ first: 1, second: 0, start: 0.85 }, { first: 3, second: 2, start: 1 }] as const;
/** How much later than they could each pair begins, at least and at most: the rear one is always a little behind (s). */
const LATER = [[0, 0.4], [0.55, 1.1]] as const;
/** The last nut is tight this long before the end, at the latest (s). */
const LATEST = 2.45;
/** The last old wheel is on the ground this long before the end (s). */
const CLEAR = 0.35;

/** Time kept for what goes wrong at the second wheel, when it is put off (s): two mishaps at their worst. */
const ROOM = 2 * MISHAP[1];

const span = (from: number, length: number): Span => ({ from, to: from + length });

type Costs = Record<MishapKind, number>;

/** One wheel whose change starts at `from`. The carrier fetches the old one `fetch` after the new one sits, and is `away` seconds on the way with it. */
function change(from: number, cost: Costs, fetch: number, away: number): WheelPlan {
  const slip = (at: number, late: number) => (late > 0 ? span(at, Math.min(SLIP, SLIP_SHARE * late)) : null);
  const loosen = span(from + cost.loosen, 0.55);
  const pull = loosen.to + 0.12;
  const free = pull + WHEEL_FREE + cost.off;
  const off = { from: pull, to: free + 0.5 };
  const seated = off.to + 1.1 + WHEEL_WIGGLE + cost.on;
  const nut = seated + 1.05;
  const lifted = span(seated + fetch, 0.55);
  return {
    loosen, off, free, aside: off.to + 0.75,
    on: { from: off.to + 1.1, to: seated + 0.5 }, seated,
    tighten: span(nut + cost.tighten, 0.75),
    slips: { loosen: slip(from, cost.loosen), tighten: slip(nut, cost.tighten) },
    lifted, laid: lifted.to + away,
  };
}

/** The hose is off this long before the end; the hands go up for the release after that, one just after the other (s). */
const HOSE_OFF = 2.6;
/** The air hoses are back at the garage this long before the end (s). */
const HOSE_BACK = 1.35;
const RAISE = [0.1, 0.22] as const;
/** From a hand up until the car controller nods, from one nod to the next, and from it until the hand goes down (s). */
const NOD = 1.9;
const NODS = 1.3;
const NODDED = 0.7;
/** A hand is lowered in this time, and only if it can stay down for a while (s). */
const LOWER = 0.8;
const DOWN = 1.2;

/**
 * A pair at its two wheels, one after the other, without a pause, unless the second new wheel is to come `later`: then
 * the carrier waits with it beside the box, and the gun mechanic at the first wheel before he goes round.
 */
function work(which: 0 | 1, start: number, mishaps: readonly Mishap[], later = 0): { a: WheelPlan; b: WheelPlan; pair: PairPlan } {
  const { first, second } = PAIRS[which];
  const cost = (wheel: number): Costs => {
    const all: Costs = { loosen: 0, tighten: 0, off: 0, on: 0 };
    for (const m of mishaps) if (m.wheel === wheel) all[m.kind] = m.cost;
    return all;
  };
  const a = change(start, cost(first), 1.8, 1.05);
  const plain = change(0, { loosen: 0, tighten: 0, off: 0, on: 0 }, 0, 0).on.from;
  // Neither before he has done the first wheel, nor so early that the new one is not there in time.
  const soonest = Math.max(a.tighten.to + 0.35, a.laid + 1.45 + BRING - plain - ROUND - 0.12);
  const go = soonest + later;
  const b = change(go + ROUND + 0.12, cost(second), 1.75, BACK + 0.45);
  const bring = { from: b.on.from - BRING, to: b.on.from };
  return {
    a, b,
    pair: {
      first, second,
      round: span(go, ROUND),
      // He has it ready, and waits with it if it is to come later.
      pick: { from: bring.from - later - 0.6, to: bring.from - later },
      bring,
      back: { from: b.lifted.to, to: b.laid - 0.45 },
      hand: span(b.tighten.to + 0.05, 1),
      rest: null,
      reel: span(b.tighten.to + 0.3, 3.2),
    },
  };
}

/**
 * The timetable for a stop of `stop` seconds (`SHORTEST` or more), in which one to four small things go wrong, as
 * `seed` will have it, the first of them always at a gun. The pairs work straight through, in a long stop as in a short one, and then wait for the
 * refuelling, which takes longest.
 */
export function stopPlan(stop: number, seed = 0, secondLater = carShape().secondWheelsLater ?? 0): StopPlan {
  const random = mulberry32((seed ^ 0x5bd1e995) >>> 0);
  const between = (a: number, b: number) => a + (b - a) * random();
  const starts = PAIRS.map(({ start }, which) => {
    const [least, most] = LATER[which as 0 | 1];
    const later = between(least, most);
    // In the shortest stops there has to be time for something to go wrong.
    const spare = stop - CLEAR - work(which as 0 | 1, start, []).b.laid;
    return start + Math.min(later, 0.35 * Math.max(0, spare));
  });
  // The second wheels are put off as far as this stop has room for it.
  const putOff = starts.map((start, which) => Math.min(secondLater, Math.max(0, stop - CLEAR - work(which as 0 | 1, start, []).b.laid - ROOM)));
  const mishaps: Mishap[] = [];
  const planned = (which: 0 | 1) => {
    const done = work(which, starts[which]!, mishaps.filter((m) => m.wheel === PAIRS[which].first || m.wheel === PAIRS[which].second), putOff[which]);
    return { ...done, fits: done.b.tighten.to <= stop - LATEST && done.b.laid <= stop - CLEAR };
  };
  const draw = random();
  const count = draw < 0.25 ? 1 : draw < 0.62 ? 2 : draw < 0.88 ? 3 : 4;
  const attempt = (wheel: number, kind: MishapKind, cost: number) => {
    if (mishaps.some((m) => m.wheel === wheel && m.kind === kind)) return;
    mishaps.push({ wheel, kind, cost });
    if (!planned(wheel < 2 ? 0 : 1).fits) mishaps.pop();
  };
  // A gun that does not catch, so that everybody meets one. The front pair is out of the picture from the hood: so it
  // is mostly at the first front wheel, best while the player still stands before it, or at the rear.
  for (let tries = 0; !mishaps.length && tries < 200; tries++) {
    const place = random();
    const wheel = place < 0.5 ? 1 : place < 0.72 ? 2 : place < 0.94 ? 3 : 0;
    attempt(wheel, random() < (wheel === 1 ? 0.7 : 0.5) ? 'loosen' : 'tighten', tries < 40 ? between(NOTICED, MISHAP[1]) : tries < 80 ? between(...MISHAP) : MISHAP[0]);
  }
  for (let tries = 0; mishaps.length < count && tries < 24; tries++) {
    const wheel = Math.floor(random() * 4);
    const kind = (['loosen', 'tighten', 'off', 'on', 'on'] as const)[Math.floor(random() * 5)]!;
    // In the shortest stops there is only room for little ones.
    attempt(wheel, kind, tries < 12 ? between(...MISHAP) : MISHAP[0]);
  }
  const [front, rear] = [planned(0), planned(1)];
  // One nod after the other, in the order in which the hands went up.
  let nodded = -Infinity;
  const pairs = [front.pair, rear.pair] as const;
  // The hoses are out of the way before the car comes down.
  for (const { reel } of pairs) reel.to = Math.min(reel.to, stop - HOSE_BACK);
  for (const pair of [...pairs].sort((a, b) => a.hand.to - b.hand.to)) {
    const nod = Math.max(pair.hand.to + NOD, nodded + NODS);
    const [lower, raise] = [span(nod + NODDED, LOWER), span(stop - HOSE_OFF + RAISE[pairs.indexOf(pair)]!, 0.95)];
    if (raise.from - lower.to < DOWN) continue;
    nodded = nod;
    pair.rest = { nod, lower, raise };
  }
  return {
    up: span(0.25, 0.6),
    down: span(stop - 1.3, 0.7),
    wheels: [front.b, front.a, rear.b, rear.a],
    pairs,
    mishaps,
    fuel: { from: 1.5, to: stop - HOSE_OFF },
    ignition: stop - 0.3,
    done: stop,
  };
}

/**
 * While the player keeps the car waiting, the fuel man waves them off beside the windscreen: two beckons (the
 * "pats"), a pause, and again. The first one comes this long after the crew is done, the second one follows, then the next pair (s).
 */
export const PAT_FIRST = 0.95;
export const PAT_SECOND = 0.36;
export const PAT_EVERY = 1.8;
/** He steps up to the car in this time, and is away from it as fast once the player hops off (s). */
export const PAT_STEP = 0.7;
export const PAT_AWAY = 0.64;

/** How near the fuel man is to the car, 0 to 1, evenly in time. */
export function patting({ phase, t, stop, off = Infinity }: RoundMoment): number {
  if (phase !== 'stopped' || t <= stop || off <= stop) return 0;
  const until = Math.min(t, off);
  return Math.max(0, Math.min(1, (until - stop) / PAT_STEP) - Math.max(0, t - off) / PAT_AWAY);
}

/**
 * The longer the player stays, the more he is urged: pairs of beckons, from `URGENT` seconds after all is done three
 * in quicker turns, and from `FRANTIC` without a pause. From `GRAB` he reaches for them: at 15 s they are pulled off.
 */
const URGENT = 5;
const FRANTIC = 10;
export const GRAB = 14.3;
const BEATS: readonly number[] = (() => {
  const beats: number[] = [];
  let t = PAT_FIRST;
  for (const [until, every, offsets] of [[URGENT, PAT_EVERY, [0, PAT_SECOND]], [FRANTIC, 1.4, [0, PAT_SECOND, 2 * PAT_SECOND]], [GRAB, 1.1, [0, 0.37, 0.73]]] as const) {
    for (; t < until; t += every) for (const o of offsets) if (t + o < GRAB) beats.push(t + o);
  }
  return beats;
})();

/** The number of the last beat up to `late`, -1 before the first. */
function beatAt(late: number): number {
  let i = -1;
  while (i + 1 < BEATS.length && BEATS[i + 1]! <= late + 1e-9) i++;
  return i;
}

/** How far the waving hand reaches out over the car, 0 (flicked back, on the beat) to 1, `late` seconds after the crew is done. */
export function patHeight(late: number): number {
  const i = beatAt(late);
  const from = i < 0 ? -Infinity : BEATS[i]!;
  const to = BEATS[i + 1] ?? Infinity;
  if (to - from < 0.4) return 0.7 * Math.sin((Math.PI * (late - from)) / (to - from));
  return eased(Math.min(1, (late - from) / 0.3, (to - late) / 0.3));
}

/** In the pauses the forearm goes from side to side: -1 to 1, and wider the more urgent it is. */
export function waveSweep(late: number): number {
  if (late >= FRANTIC) return 1.3 * Math.sin(2 * Math.PI * 1.7 * late) * (1 - Math.min(1, Math.max(0, (late - GRAB) / 0.3)));
  const i = beatAt(late);
  const to = BEATS[i + 1];
  if (i < 0 || to === undefined) return 0;
  const from = BEATS[i]!;
  if (to - from < 0.4) return 0;
  const inside = Math.max(0, Math.min(1, (late - from - 0.2) / 0.15, (to - late - 0.15) / 0.15));
  return (late < URGENT ? 1 : 1.2) * Math.sin(2 * Math.PI * 1.7 * (late - from - 0.2)) * inside;
}

/** How far he reaches for the player to pull them off: 0 to 1. */
export function grabbing(late: number): number {
  return eased(Math.min(1, Math.max(0, (late - GRAB) / 0.6)));
}

/** When the hand last beckoned on the beat up to now (s of 'stopped'), or null if it has not yet. */
export function lastPat({ phase, t, stop, off = Infinity }: RoundMoment): number | null {
  const late = Math.min(t, off) - stop;
  if (phase !== 'stopped' || off <= stop) return null;
  const i = beatAt(late);
  return i < 0 ? null : stop + BEATS[i]!;
}

/** How far `t` is through a stretch: 0 before, 1 after. */
export const through = (s: Span, t: number): number => Math.min(1, Math.max(0, (t - s.from) / (s.to - s.from)));

const eased = (k: number) => k * k * (3 - 2 * k);

/** The moment the tyres are back on the ground: the body still settles until `down.to`. */
export function touchdown({ down }: StopPlan): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 30; i++) {
    const k = (low + high) / 2;
    if (LIFT * (1 - eased(k)) > DROOP) low = k;
    else high = k;
  }
  return down.from + high * (down.to - down.from);
}

/** The car controller lifts his board in this time (s), beginning when the car is nearly down: straight up first, for all to see. */
export const BOARD_LIFT = 0.58;
export const boardFree = ({ down }: StopPlan): number => down.to - 0.02;

/** Whether the board goes up, or is up: the crew is done and the player is off the car, or on the way down from it. */
export function releasing({ phase, t, aboard = false }: RoundMoment, plan: StopPlan): boolean {
  return phase === 'leaving' || phase === 'over' || (phase === 'stopped' && t >= boardFree(plan) && !aboard);
}

/** How high the car stands above the ground now (m). Whoever is on its hood goes up and down with it. */
export function carLift({ phase, t, stop }: RoundMoment, plan = stopPlan(stop)): number {
  if (phase !== 'stopped') return 0;
  return LIFT * eased(through(plan.up, t)) * (1 - eased(through(plan.down, t)));
}
