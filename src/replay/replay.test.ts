import { describe, expect, it, vi } from 'vitest';
import { FIELDS } from '../dirt/grid.ts';
import { STEP } from '../engine/loop.ts';
import { stopPlan } from '../round/stop-plan.ts';
import { createAhead } from './ahead.ts';
import { createPlayer, stepsOf } from './player.ts';
import { CAPACITY, STROKE_POINTS, createRecorder } from './recording.ts';
import { STOPS, playStop } from './stops.ts';
import { summarize } from './summary.ts';
import type { DirtGrid } from '../dirt/grid.ts';

// Whole stops are cleaned cell by cell, more than once each.
vi.setConfig({ testTimeout: 60_000 });

/** Stops that several tests look at, each played once: a player only reads its recording. */
const stops = new Map<string, ReturnType<typeof playStop>>();
function played(name: string, hands: 'busy' | 'wild'): ReturnType<typeof playStop> {
  const key = `${name} ${hands}`;
  const kept = stops.get(key) ?? playStop({ ...STOPS[name]!, hands, level: hands === 'wild' ? 'hard' : 'normal' });
  stops.set(key, kept);
  return kept;
}
const usual = () => played('usual', 'busy');

const all = [...FIELDS, 'strokeX', 'strokeY'] as const;
/** Byte for byte. */
function same(a: DirtGrid, b: DirtGrid): void {
  for (const field of all) {
    const [x, y] = [new Uint8Array(a[field].buffer), new Uint8Array(b[field].buffer)];
    expect(x.findIndex((v, i) => v !== y[i]), field).toBe(-1);
  }
  expect(a.startDirt).toBe(b.startDirt);
}
const copy = (grid: DirtGrid) => all.map((field) => grid[field].slice());

describe('recording and playing back', () => {
  it.each(Object.keys(STOPS).filter((name) => name !== 'long'))('ends with the same windscreen and record, and shows the same at every step (%s)', (name) => {
    // The hectic hands for some: they take long to work off.
    for (const hands of ['usual', 'overrun', 'onAndOff'].includes(name) ? (['busy', 'wild'] as const) : (['busy'] as const)) {
      const live = played(name, hands);
      const player = createPlayer(live.recording);
      expect(live.recording.steps).toBe(live.steps);
      for (let i = 0; i < live.steps; i++) {
        expect(player.step()).toBe(true);
        const shown = JSON.stringify([player.moment, player.stance, player.tools]);
        if (shown !== live.seen[i]) expect(shown, `step ${i}`).toBe(live.seen[i]);
      }
      same(player.grid, live.grid);
      expect(player.record).toEqual(live.record);
      // The car drives on, and the windscreen stays.
      while (player.step());
      expect(player.index).toBe(stepsOf(live.recording));
      expect(player.moment.phase).toBe('over');
      same(player.grid, live.grid);
    }
  });

  it('is the same with every kind of thing that can go wrong at the wheels', () => {
    // Seeds that between them have all four kinds.
    const wanted = new Set(['loosen', 'tighten', 'off', 'on']);
    const seeds: number[] = [];
    for (let seed = 1; wanted.size; seed++) {
      const mine = stopPlan(20, seed).mishaps.map((m) => m.kind).filter((kind) => wanted.has(kind));
      if (mine.length) seeds.push(seed);
      for (const kind of mine) wanted.delete(kind);
    }
    for (const seed of seeds) {
      const live = playStop({ ...STOPS.short!, seed, hands: 'busy' });
      const player = createPlayer(live.recording);
      for (let i = 0; i < live.steps; i++) {
        player.step();
        // The moment, with its seed, is all that crew and sounds are made from.
        const shown = JSON.stringify([player.moment, player.stance, player.tools]);
        if (shown !== live.seen[i]) expect(shown, `seed ${seed} step ${i}`).toBe(live.seen[i]);
      }
      same(player.grid, live.grid);
      expect(player.moment.seed).toBe(seed);
      expect(summarize(live.recording).plan).toEqual(stopPlan(20, seed));
    }
  });

  it('cleans something, so that there is something to tell apart', () => {
    const live = usual();
    expect(live.record.coverage).toBeGreaterThan(0.1);
    expect(live.record.hoodTime).toBeGreaterThan(20);
  });

  it('gets there by any way: in pieces, backwards and again, beside another one', () => {
    const live = played('onAndOff', 'busy');
    const kept = copy(live.grid);
    const [a, b] = [createPlayer(live.recording), createPlayer(live.recording)];
    expect(a.seek(900, 100)).toBe(false);
    expect(a.index).toBe(100);
    b.seek(1500);
    let calls = 1;
    while (!a.seek(900, 100)) calls++;
    expect(calls).toBeLessThanOrEqual(9);
    const c = createPlayer(live.recording);
    c.seek(900);
    same(a.grid, c.grid);
    b.seek(900);
    same(b.grid, c.grid);
    expect(b.moment).toEqual(c.moment);
    b.seek(Infinity);
    same(b.grid, live.grid);
    expect(b.record).toEqual(live.record);
    b.restart();
    expect(b.index).toBe(0);
    b.seek(Infinity);
    same(b.grid, live.grid);
    expect(copy(live.grid)).toEqual(kept);
    const drawn = createPlayer(live.recording).grid;
    const version = drawn.version;
    b.show(drawn);
    same(drawn, b.grid);
    expect(drawn.version).toBeGreaterThan(version);
  });

  it('tells where bottle and cloth are', () => {
    const live = usual();
    const player = createPlayer(live.recording);
    let [wiping, squirting] = [0, 0];
    while (player.step()) {
      const { hands } = player;
      if (hands.wiping) (wiping++, expect(hands.cloth).toBe(player.tools.aim), expect(hands.held).not.toBeNull());
      if (hands.squirting) (squirting++, expect(hands.bottle).toBe(player.tools.aim));
    }
    expect(wiping).toBeGreaterThan(300);
    expect(squirting).toBeGreaterThan(100);
    expect(player.hands).toMatchObject({ held: null, wiping: false, squirting: false });
    expect(player.hands.cloth).not.toBeNull();
  });

  it('looks ahead to where cloth and bottle will be', () => {
    const live = usual();
    const ahead = createAhead(live.recording);
    const player = createPlayer(live.recording);
    /** Bottle and cloth after each number of steps. */
    const then = [structuredClone(player.hands)];
    while (player.step()) then.push(structuredClone(player.hands));
    let [cloths, squirts] = [0, 0];
    for (let i = 300; i < 2000; i += 7) {
      const soon = ahead(i, 0.3);
      if (soon.cloth) {
        cloths++;
        expect(then[i + 18]!.wiping).toBe(true);
        expect(soon.cloth).toEqual({ x: Math.fround(then[i + 18]!.cloth!.x), y: Math.fround(then[i + 18]!.cloth!.y) });
      }
      if (soon.nextSquirt) {
        squirts++;
        const at = i + Math.round(soon.nextSquirt.in / STEP);
        expect(soon.nextSquirt.in).toBeGreaterThan(0);
        expect([then[at - 1]!.squirting, then[at]!.squirting], `from ${i}`).toEqual([false, true]);
        expect(soon.nextSquirt.at.x).toBeCloseTo(then[at]!.bottle!.x, 3);
      }
      expect(soon.nextCloth === null || soon.nextCloth.in >= 0).toBe(true);
    }
    expect(cloths).toBeGreaterThan(50);
    expect(squirts).toBeGreaterThan(100);
  });

  it('fits the longest stop there can be into 2 MB, and drops no step of it', () => {
    // Length and size need no cleaning; the cap on a step's strokes needs no long stop.
    const longest = playStop({ stop: 120, jumps: [3], hands: 'none' });
    expect(longest.record.overrun).toBe(15);
    expect(longest.recording.steps).toBeLessThan(CAPACITY);
    const live = playStop({ jumps: [3], hands: 'wild' });
    expect(live.recording.bytes).toBeLessThanOrEqual(2 * 1024 * 1024);
    // With pieces beyond what is kept, playing and replay were cut alike.
    let most = 0;
    for (let i = 0; i < live.recording.steps; i++) most = Math.max(most, live.recording.input(i).strokes.length);
    expect(most).toBeGreaterThan(10);
    expect(most).toBeLessThan(STROKE_POINTS);
    const player = createPlayer(live.recording);
    player.seek(Infinity);
    same(player.grid, live.grid);
  });

  it('keeps only the last stop, and none that was broken off', () => {
    const recorder = createRecorder();
    const first = playStop({ ...STOPS.never!, hands: 'none' }, recorder).recording;
    const player = createPlayer(first);
    expect(player.step()).toBe(true);
    recorder.start(first.settings, first.start);
    expect(recorder.recording).toBeNull();
    expect(first.current).toBe(false);
    expect(player.step()).toBe(false);
    recorder.drop();
    const second = playStop({ ...STOPS.usual!, hands: 'none' }, recorder).recording;
    expect(second.current).toBe(true);
    recorder.drop();
    expect(recorder.recording).toBeNull();
  });

  it('sums up what happened', () => {
    const many = summarize(played('onAndOff', 'busy').recording);
    expect(many.jumps.map((t) => Math.round(t))).toEqual([5, 14, 24]);
    expect(many.hops.map((t) => Math.round(t))).toEqual([10, 20, 32]);
    expect(many.hood).toHaveLength(3);
    expect(many.stumble).toBeNull();
    expect(many.activity(0, 4)).toBe(0);
    expect(many.activity(many.hood[0]!.from, many.hood[0]!.to)).toBeGreaterThan(2);
    // What the player did with body alone needs no cleaning.
    const stumbled = summarize(playStop({ ...STOPS.stumbleEarly!, hands: 'none' }).recording);
    expect(stumbled.stumble).toBeCloseTo(0.6, 1);
    // The car stands at 4, and the stumble puts the jump off by a second.
    expect(stumbled.jumps[0]).toBeCloseTo(5, 1);
    const late = summarize(playStop({ ...STOPS.overrun!, hands: 'none' }).recording);
    expect(late.release - late.done).toBeGreaterThan(14.9);
    expect(summarize(playStop(STOPS.never!).recording)).toMatchObject({ jumps: [], hops: [], hood: [], release: 34 - STEP });
  });
});

describe('what a step is cut to', () => {
  const empty = () => ({ reset: false, squirts: [], wiping: false, aim: null, strokes: [] });
  /** A recorder and tools that only note what they are given. */
  function fed() {
    const got = { squirts: [] as number[], strokes: [] as number[][] };
    const tools = {
      state: { action: null, aim: null },
      clear() {},
      squirt: (at: { x: number }) => got.squirts.push(at.x),
      step: (...args: unknown[]) => {
        for (const [from, to] of args[3] as { x: number }[][]) got.strokes.push([from!.x, to!.x]);
      },
    } as unknown as Parameters<ReturnType<typeof createRecorder>['step']>[0];
    return { got, tools };
  }

  it('keeps the first and the last squirt, and a way that still ends where the finger is', () => {
    const { got, tools } = fed();
    const squirts = [1, 2, 3].map((x) => ({ x, y: 0 }));
    const strokes = Array.from({ length: 40 }, (_, i): [{ x: number; y: number }, { x: number; y: number }] => [{ x: i, y: 0 }, { x: i + 1, y: 0 }]);
    createRecorder().step(tools, { ...empty(), squirts, wiping: true, strokes }, null, 'stopped', STEP);
    expect(got.squirts).toEqual([1, 3]);
    expect(got.strokes.length).toBeLessThan(STROKE_POINTS);
    expect(got.strokes[0]).toEqual([0, 1]);
    expect(got.strokes.at(-1)![1]).toBe(40);
  });

  it('writes nothing more of a stop that was broken off', () => {
    const live = playStop({ ...STOPS.never!, hands: 'none' });
    const { tools } = fed();
    const recorder = createRecorder();
    recorder.start(live.recording.settings, live.before);
    recorder.drop();
    recorder.step(tools, empty(), null, 'over', STEP);
    expect(recorder.recording).toBeNull();
  });

});
