import { describe, expect, it } from 'vitest';
import { REPLAY_MAX, REPLAY_MIN, SHOT_MAX, SHOT_MIN, chooseAngles, cutShots, planReplay } from './cut.ts';
import type { Angle, Shot, ShotKind, Subject } from './cut.ts';
import { STOPS, playStop } from './stops.ts';
import { summarize } from './summary.ts';
import type { Summary } from './summary.ts';

const summaries = Object.fromEntries(Object.entries(STOPS).map(([name, script]) => [name, summarize(playStop({ ...script, hands: 'none' }).recording)]));
const SEEDS = Array.from({ length: 100 }, (_, i) => i * 7919 + 1);

const angle = (id: string, subject: Subject, kinds: ShotKind[], more: Partial<Angle> = {}): Angle => ({ id, subject, kinds, usable: () => true, ...more });
const ANGLES: Angle[] = [
  angle('low', 'car', ['arrival', 'departure']),
  angle('lane', 'car', ['arrival', 'departure']),
  angle('roof', 'car', ['arrival', 'departure']),
  angle('side', 'cleaner', ['jump', 'clean', 'hopOff', 'overrun', 'wait', 'stumble']),
  angle('shoulder', 'cleaner', ['clean', 'overrun']),
  angle('above', 'cleaner', ['jump', 'clean', 'hopOff', 'wait']),
  angle('front', 'cleaner', ['jump', 'clean', 'hopOff', 'overrun', 'wait', 'stumble']),
  angle('corner', 'cleaner', ['jump', 'hopOff', 'wait', 'stumble']),
  angle('inside', 'cleaner', ['clean'], { preferred: true }),
  angle('frontWheels', 'crew', ['tyres']),
  angle('rearWheels', 'crew', ['tyres']),
  angle('crewHigh', 'crew', ['tyres']),
  angle('handFront', 'crew', ['signal'], { pair: 0 }),
  angle('handRear', 'crew', ['signal'], { pair: 1 }),
];

const total = (shots: readonly Shot[]) => shots.reduce((sum, s) => sum + s.to - s.from, 0);
const holds = (shots: readonly Shot[], time: number, kind?: ShotKind[]) => shots.some((s) => s.from <= time && time <= s.to && (!kind || kind.includes(s.kind)));
const span = (s: Summary) => [s.jumps[0] ?? s.arrived, s.hops.at(-1) ?? s.release] as const;

describe('the cut', () => {
  it.each(Object.keys(STOPS))('lasts 20 to 30 seconds, in shots of 2 to 5, only forward, with its fixed parts (%s)', (name) => {
    const s = summaries[name]!;
    for (const seed of SEEDS) {
      const shots = cutShots(s, seed);
      const at = `${name} ${seed}: ${shots.map((a) => `${a.kind} ${a.from.toFixed(1)}-${a.to.toFixed(1)}`).join(', ')}`;
      expect(total(shots), at).toBeGreaterThanOrEqual(REPLAY_MIN);
      expect(total(shots), at).toBeLessThanOrEqual(REPLAY_MAX);
      shots.forEach((a, i) => {
        expect(a.to - a.from, at).toBeGreaterThanOrEqual(SHOT_MIN - 1e-6);
        expect(a.to - a.from, at).toBeLessThanOrEqual(SHOT_MAX + 1e-6);
        expect(a.from, at).toBeGreaterThanOrEqual((shots[i - 1]?.to ?? 0) - 1e-6);
        expect(a.to, at).toBeLessThanOrEqual(s.duration + 1e-6);
      });
      // The car pulls in and stops, and leaves.
      expect(shots.some((a) => a.kind === 'arrival' && a.from < s.arrived - 1), at).toBe(true);
      expect(holds(shots, s.arrived, ['arrival', 'stumble']), at).toBe(true);
      expect(shots.at(-1)!.kind, at).toBe('departure');
      expect(holds(shots, s.release + 1, ['departure']), at).toBe(true);
      if (s.jumps.length) {
        expect(holds(shots, s.jumps[0]! + 0.3), at).toBe(true);
        expect(holds(shots, s.hops.at(-1)! + 0.3), at).toBe(true);
      }
      expect(shots.some((a) => a.kind === 'tyres'), at).toBe(true);
      if (s.stumble !== null) expect(holds(shots, s.stumble + 0.3, ['stumble']), at).toBe(true);
    }
  });

  it.each(['usual', 'short', 'long', 'overrun', 'onAndOff', 'stumbleEarly', 'stumbleLate'])('shows three parts of the cleaning, and mostly the cleaner between jump and hop off (%s)', (name) => {
    const s = summaries[name]!;
    const [from, to] = span(s);
    let [all, cleaner] = [0, 0];
    for (const seed of SEEDS) {
      const shots = cutShots(s, seed);
      const parts = shots.filter((a) => ['clean', 'overrun'].includes(a.kind)).length;
      expect(parts, `${name} ${seed}`).toBeGreaterThanOrEqual(3);
      for (const a of shots) {
        const on = Math.max(0, Math.min(a.to, to) - Math.max(a.from, from));
        all += on;
        if (a.subject === 'cleaner') cleaner += on;
      }
    }
    expect(cleaner / all).toBeGreaterThanOrEqual(0.6);
  });

  it('shows the waiting cleaner and the crew to who never jumped on', () => {
    for (const seed of SEEDS) {
      // A mechanic's raised hand may come on top.
      const kinds = new Set(cutShots(summaries.never!, seed).map((a) => a.kind).filter((k) => k !== 'signal'));
      expect([...kinds].sort()).toEqual(['arrival', 'departure', 'tyres', 'wait']);
    }
  });

  it('shows the busiest of the cleaning before the idle', () => {
    const s = summaries.long!;
    // All the doing in one stretch of the long stop.
    const busy: Summary = { ...s, activity: (from, to) => 5 * Math.max(0, Math.min(to, 80) - Math.max(from, 60)) };
    let [hit, all] = [0, 0];
    for (const seed of SEEDS) {
      for (const a of cutShots(busy, seed).filter((a) => a.kind === 'clean')) {
        all++;
        if (a.from >= 58 && a.to <= 82) hit++;
      }
    }
    // A third of the parts must come from that third of the time; the free ones go there too.
    expect(hit / all).toBeGreaterThan(0.45);
  });

  it('shows the whole of a stop that is too short for 20 seconds', () => {
    const s = summarize(playStop({ stop: 10, jumps: [4.5], hops: [9], hands: 'none' }).recording);
    for (const seed of SEEDS) expect(total(cutShots(s, seed))).toBeGreaterThan(s.duration - 4);
  });
});

describe('the angles', () => {
  it.each(Object.keys(STOPS))('suit their shot, never follow themselves, and hold the preferred view once (%s)', (name) => {
    for (const seed of SEEDS) {
      const plan = planReplay(summaries[name]!, ANGLES, seed);
      plan.forEach((shot, i) => {
        const chosen = ANGLES.find((a) => a.id === shot.angle)!;
        expect(chosen.kinds).toContain(shot.kind);
        expect(chosen.subject).toBe(shot.subject);
        expect(shot.angle).not.toBe(plan[i - 1]?.angle);
      });
      expect(plan.filter((p) => p.angle === 'inside')).toHaveLength(plan.some((p) => p.kind === 'clean') ? 1 : 0);
    }
  });

  it('leaves out an angle where its subject is hidden', () => {
    const s = summaries.usual!;
    const hidden = ANGLES.map((a) => (a.id === 'side' || a.id === 'low' ? { ...a, usable: (t: number) => t > 20 && t < 30 } : a));
    for (const seed of SEEDS) {
      for (const shot of planReplay(s, hidden, seed)) if (shot.angle === 'side' || shot.angle === 'low') expect(shot.from >= 19 && shot.to <= 31, `${shot.angle} ${shot.from}`).toBe(true);
    }
  });

  it('gives every replay of a stop another order, and the same seed the same', () => {
    const s = summaries.usual!;
    expect(planReplay(s, ANGLES, 5)).toEqual(planReplay(s, ANGLES, 5));
    const orders = new Set(SEEDS.map((seed) => planReplay(s, ANGLES, seed).map((p) => p.angle).join()));
    expect(orders.size).toBeGreaterThan(95);
    const used = new Set(SEEDS.flatMap((seed) => planReplay(s, ANGLES, seed).map((p) => p.angle)));
    expect(used.size).toBe(ANGLES.length);
  });

  it('still chooses one where none suits', () => {
    const shots = cutShots(summaries.usual!, 3);
    const plan = chooseAngles(shots, [angle('a', 'car', ['arrival']), angle('b', 'car', ['departure'], { usable: () => false })], 3);
    expect(plan).toHaveLength(shots.length);
    plan.forEach((p, i) => expect(p.angle).not.toBe(plan[i - 1]?.angle));
  });
});
