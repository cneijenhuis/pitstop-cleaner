import { describe, expect, it, vi } from 'vitest';
import { generate } from '../dirt/generate.ts';
import { CELL_COUNT, CELL_MM, DirtGrid, GLASS_CELLS, GRID_W, cellAt, cellCentre } from '../dirt/grid.ts';
import { coverage, markStart } from '../dirt/measure.ts';
import type { GlassPoint } from './glass-hit.ts';
import { CARELESS_STOP, GOOD_STOP, PUMP_PERIOD, play, rows } from './scripted-stop.ts';
import { Tools } from './tools.ts';
import { CLOTH_SPEED, SQUIRT_GAP, SQUIRT_TIME } from './values.ts';
import { underCloth, wipe } from './wipe.ts';

// The scripted stops play many seconds of game; slow build machines need the room.
vi.setConfig({ testTimeout: 60_000 });

const DT = 1 / 60;
const SEEDS = [1, 2, 3, 7, 11, 23];
const DIRT = ['dust', 'bugs', 'rubber'] as const;
/** A patch in the middle of the glass, and a stroke across it. */
const MID = { x: 440, y: 260 };
const FROM = { x: 250, y: 260 };
const TO = { x: 630, y: 260 };

const steps = (seconds: number) => Math.round(seconds / DT);

/** A grid with the same amount of dirt everywhere. */
function evenly(dust = 0.5, bugs = 0.5, rubber = 0.5): DirtGrid {
  const grid = new DirtGrid(new Float32Array(176 * 106).fill(1));
  for (const c of GLASS_CELLS) {
    grid.set('dust', c, dust);
    grid.set('bugs', c, bugs);
    grid.set('rubber', c, rubber);
  }
  markStart(grid);
  return grid;
}

/** Makes the whole glass fully wet, as if it had just been sprayed. */
const drench = (grid: DirtGrid) => {
  for (const c of GLASS_CELLS) grid.set('fluid', c, 1);
};
const wait = (tools: Tools, seconds: number) => {
  for (let i = 0; i < steps(seconds); i++) tools.step(DT, false);
};
/** A stroke in one long step, which is time enough for the arm. */
const wipeOnce = (tools: Tools, from: GlassPoint = FROM, to: GlassPoint = TO) => tools.step(1, true, to, [[from, to]]);
/** Cells a straight stroke from FROM to TO covers over a full cloth length, away from the corners. */
const lane = Array.from(GLASS_CELLS).filter((c) => {
  const [x, y] = cellCentre(c);
  return x > FROM.x + 75 && x < TO.x - 75 && Math.abs(y - FROM.y) < 75;
});
const sum = (grid: DirtGrid, field: (typeof DIRT)[number] | 'smear' | 'fluid', cells: number[] = lane) =>
  cells.reduce((s, c) => s + grid[field][c]!, 0);

/** Steps until no squirt is left; the number of steps that sprayed. */
function pump(tools: Tools, dt = DT): number {
  let sprayed = 0;
  for (let i = 0; i < 1000; i++) {
    tools.step(dt, false);
    if (tools.state.action === 'spray') sprayed++;
    else if (i > 0.5 / dt) break;
  }
  return sprayed;
}
/** One squirt at `at`, sprayed to the end. */
const squirt = (tools: Tools, at: GlassPoint, dt = DT) => {
  tools.squirt(at);
  return pump(tools, dt);
};
/** What each step reports: 's' spraying, 'w' wiping, '-' neither. */
const trace = (tools: Tools, steps: number, wiping = false) =>
  Array.from({ length: steps }, () => {
    tools.step(DT, wiping);
    return tools.state.action?.[0] ?? '-';
  }).join('');

describe('spray', () => {
  const at = cellAt(MID.x, MID.y);

  it('wets a round patch of 20 to 30 cm, full in the middle, with one squirt, and removes nothing', () => {
    const grid = generate(3, 0.6);
    squirt(new Tools(grid), MID);
    const wet = Array.from(GLASS_CELLS).filter((c) => grid.fluid[c]! > 0);
    const xs = wet.map((c) => cellCentre(c)[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(200);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(300);
    expect(grid.fluid[at]!).toBe(1);
    expect(grid.fluid[cellAt(MID.x + 100, MID.y)]!).toBeLessThan(0.6);
    expect(coverage(grid)).toBe(0);
  });

  it('lasts 0.1 to 0.2 seconds and reports its point meanwhile', () => {
    const tools = new Tools(evenly());
    tools.squirt(MID);
    tools.step(DT, false);
    expect(tools.state).toMatchObject({ action: 'spray', aim: MID, speed: 0 });
    const seconds = (1 + pump(tools)) * DT;
    expect(seconds).toBeGreaterThanOrEqual(0.1);
    expect(seconds).toBeLessThanOrEqual(0.2);
    expect(tools.state).toMatchObject({ action: null, aim: null });
  });

  it('gives the same however long the steps are', () => {
    const [fine, ...rest] = [1 / 240, 1 / 60, 1 / 30, 0.07, 1].map((dt) => {
      const grid = evenly();
      squirt(new Tools(grid), MID, dt);
      return grid;
    }) as [DirtGrid, ...DirtGrid[]];
    for (const other of rest) for (const c of GLASS_CELLS) expect(other.fluid[c]!).toBeCloseTo(fine.fluid[c]!, 5);
  });

  it('keeps one press that comes too soon, the latest, and sprays it after a gap', () => {
    const grid = evenly();
    const tools = new Tools(grid);
    const [a, b, c] = [150, 440, 730].map((x) => ({ x, y: 260 })) as [GlassPoint, GlassPoint, GlassPoint];
    tools.squirt(a);
    tools.squirt(b);
    tools.squirt(c);
    expect(trace(tools, 45)).toBe('s'.repeat(9) + '-'.repeat(21) + 's'.repeat(9) + '-'.repeat(6));
    expect([a, b, c].map((p) => grid.fluid[cellAt(p.x, p.y)]!)).toEqual([1, 0, 1]);
  });

  it('keeps the pause also for a press right after a squirt', () => {
    const tools = new Tools(evenly());
    tools.squirt(MID);
    trace(tools, 9);
    tools.squirt(MID);
    expect(trace(tools, 24)).toBe('-'.repeat(21) + 'sss');
  });

  it('sprays four points tapped within two seconds, each at its own', () => {
    const grid = evenly();
    const tools = new Tools(grid);
    const points = [130, 330, 550, 750].map((x) => ({ x, y: 260 }));
    for (const p of points) {
      tools.squirt(p);
      trace(tools, steps(0.5));
    }
    for (const p of points) expect(grid.fluid[cellAt(p.x, p.y)]!).toBe(1);
  });

  it('forgets what is under way and waiting when cleared', () => {
    const tools = new Tools(evenly());
    tools.squirt(MID);
    trace(tools, 2);
    tools.squirt(FROM);
    tools.clear();
    expect(trace(tools, 20)).toBe('-'.repeat(20));
    expect(squirt(tools, MID)).toBe(9);
  });

  it('interrupts a wipe only for the squirt, and wipes the way of that time afterwards, once', () => {
    const [broken, whole] = [evenly(), evenly()];
    const tools = new Tools(broken);
    const at = (i: number) => ({ x: 200 + i * 10, y: 100 });
    const actions: string[] = [];
    for (let i = 0; i < 40; i++) {
      // A squirt far from the cloth's way, so that both grids differ only there.
      if (i === 10) tools.squirt({ x: 440, y: 420 });
      tools.step(DT, true, at(i + 1), [[at(i), at(i + 1)]]);
      actions.push(tools.state.action![0]!);
      // Also when the way of the squirt is caught up in one step: the sound follows the speed.
      if (tools.state.action === 'wipe') expect(tools.state.speed).toBeCloseTo(600, 3);
    }
    expect(actions.join('')).toBe('w'.repeat(10) + 's'.repeat(9) + 'w'.repeat(21));
    const other = new Tools(whole);
    for (let i = 0; i < 40; i++) other.step(DT, true, at(i + 1), [[at(i), at(i + 1)]]);
    for (const field of DIRT) for (const c of GLASS_CELLS) expect(broken[field][c]!).toBeCloseTo(whole[field][c]!, 5);
  });

  it('still wipes the deferred way when the cloth is lifted during the squirt', () => {
    const grid = evenly();
    const tools = new Tools(grid);
    tools.squirt({ x: 440, y: 420 });
    tools.step(DT, true, TO, [[FROM, TO]]);
    expect(sum(grid, 'dust')).toBeCloseTo(0.5 * lane.length, 3);
    trace(tools, 12);
    expect(sum(grid, 'dust')).toBeLessThan(0.47 * lane.length);
  });
});

describe('soaking', () => {
  it('loosens dust within 0.3 s, rubber within 1 s and bugs within 2.5 s, and keeps the fluid', () => {
    for (const [seconds, need] of [[0.3, 0.12], [1, 0.4], [2.5, 1]] as const) {
      const grid = evenly();
      drench(grid);
      wait(new Tools(grid), seconds);
      for (const c of lane) expect(grid.soak[c]!).toBeGreaterThanOrEqual(need - 1e-4);
      for (const c of lane) expect(grid.fluid[c]!).toBe(1);
    }
  });

  it('takes longer with less fluid', () => {
    const grid = evenly();
    for (const c of GLASS_CELLS) grid.set('fluid', c, 0.5);
    wait(new Tools(grid), 1);
    expect(grid.soak[lane[0]!]!).toBeCloseTo(0.2, 4);
  });

  it('needs patience for bugs: after half a second the dust goes and most bugs stay', () => {
    const grid = evenly();
    drench(grid);
    const tools = new Tools(grid);
    wait(tools, 0.5);
    const before = [sum(grid, 'dust'), sum(grid, 'bugs')];
    wipeOnce(tools);
    expect(sum(grid, 'dust') / before[0]!).toBeLessThan(0.05);
    expect(sum(grid, 'bugs') / before[1]!).toBeGreaterThan(0.5);
  });

  it('takes at least 95% of everything under the cloth after 2.5 s, without smears', () => {
    const grid = evenly();
    drench(grid);
    for (const c of lane) grid.set('smear', c, 0.5);
    const tools = new Tools(grid);
    wait(tools, 2.5);
    wipeOnce(tools);
    for (const field of DIRT) expect(sum(grid, field) / (lane.length * 0.5)).toBeLessThan(0.05);
    expect(sum(grid, 'smear')).toBe(0);
    expect(sum(grid, 'fluid')).toBe(0);
  });

  it('clears the soak once the cloth has taken the fluid and moved on', () => {
    const grid = evenly();
    drench(grid);
    const tools = new Tools(grid);
    wait(tools, 1);
    wipeOnce(tools);
    wait(tools, 0.1);
    for (const c of lane) expect(grid.soak[c]!).toBe(0);
  });
});

describe('wiping', () => {
  it('cleans along the whole path without gaps, however long the steps are', () => {
    const grid = evenly();
    drench(grid);
    const tools = new Tools(grid);
    wait(tools, 2.5);
    // 70 cm in a single step.
    wipeOnce(tools, { x: 90, y: 260 }, { x: 790, y: 260 });
    for (let x = 95; x < 790; x += CELL_MM.u) expect(grid.bugs[cellAt(x, 262)]!).toBeLessThan(0.2);
  });

  it('is a cloth 18 to 22 cm wide, long side across the stroke', () => {
    for (const [from, to, across] of [[FROM, TO, 'y'], [{ x: 440, y: 120 }, { x: 440, y: 400 }, 'x']] as const) {
      const grid = evenly();
      wipeOnce(new Tools(grid), from, to);
      const touched = Array.from(GLASS_CELLS)
        .filter((c) => grid.dust[c]! < 0.5)
        .map((c) => cellCentre(c)[across === 'x' ? 0 : 1]);
      const width = Math.max(...touched) - Math.min(...touched) + CELL_MM.u;
      expect(width).toBeGreaterThanOrEqual(180);
      expect(width).toBeLessThanOrEqual(220);
    }
  });

  it('takes only part of dry dirt, dust most and bugs least, and smears in proportion', () => {
    // Little enough that the smear stays below its limit of 1.
    const grid = evenly(0.2, 0.2, 0.2);
    wipeOnce(new Tools(grid));
    const [dust, rubber, bugs] = (['dust', 'rubber', 'bugs'] as const).map((f) => 1 - sum(grid, f) / (lane.length * 0.2));
    expect(dust).toBeCloseTo(0.35, 2);
    expect(rubber).toBeCloseTo(0.25, 2);
    expect(bugs).toBeCloseTo(0.1, 2);
    const little = evenly(0.04, 0.04, 0.04);
    wipeOnce(new Tools(little));
    expect(sum(little, 'smear')).toBeGreaterThan(0);
    expect(sum(grid, 'smear') / sum(little, 'smear')).toBeCloseTo(5, 1);
  });

  it('wiping a dry dirty windscreen once gives coverage 0.25 to 0.6 and quality below 0.7', () => {
    const path = rows(170);
    let length = 0;
    for (let i = 1; i < path.length; i++) length += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
    for (const seed of SEEDS) {
      const once = play(generate(seed, 0.6), [{ action: 'wipe', path }], length / 500);
      expect(once.coverage).toBeGreaterThanOrEqual(0.25);
      expect(once.coverage).toBeLessThanOrEqual(0.6);
      expect(once.quality).toBeLessThan(0.7);
    }
  });

  it('repairs a smear by spraying and wiping again, but not by wiping dry', () => {
    const grid = evenly(0.15, 0.15, 0.15);
    const tools = new Tools(grid);
    wipeOnce(tools);
    const smeared = sum(grid, 'smear');
    expect(smeared).toBeGreaterThan(0);
    wipeOnce(tools, TO, FROM);
    expect(sum(grid, 'smear')).toBeGreaterThan(smeared);
    drench(grid);
    const again = new Tools(grid);
    wait(again, 2.5);
    wipeOnce(again);
    expect(sum(grid, 'smear')).toBe(0);
  });

  it('leaves the same at 30 and at 120 input events per second, within 2%', () => {
    // A curved stroke over half a second, over dry and soaking glass.
    const point = (t: number) => ({ x: 250 + 700 * t, y: 260 + 500 * t * (0.5 - t) });
    for (const soakFor of [0, 0.6]) {
      const [slow, fast] = [30, 120].map((rate) => {
        const grid = generate(7, 0.6);
        if (soakFor) drench(grid);
        const tools = new Tools(grid);
        wait(tools, soakFor);
        let done = 0;
        for (let step = 1; step <= 30; step++) {
          const strokes: [GlassPoint, GlassPoint][] = [];
          while ((done + 1) / rate <= step * DT + 1e-9 && (done + 1) / rate <= 0.5 + 1e-9) {
            strokes.push([point(done / rate), point((done + 1) / rate)]);
            done++;
          }
          tools.step(DT, true, point(Math.min(0.5, step * DT)), strokes);
        }
        return grid;
      }) as [DirtGrid, DirtGrid];
      for (const field of ['dust', 'bugs', 'rubber', 'smear', 'fluid'] as const) {
        const cells = Array.from(GLASS_CELLS);
        const total = sum(slow, field, cells);
        const apart = cells.reduce((s, c) => s + Math.abs(slow[field][c]! - fast[field][c]!), 0);
        expect(apart).toBeLessThanOrEqual(0.02 * total);
      }
    }
  });

  it('adds up exactly: one long piece or many short ones', () => {
    const [one, many] = [evenly(), evenly()];
    for (const grid of [one, many]) for (const c of lane) grid.set('soak', c, 0.3);
    wipeOnce(new Tools(one));
    const pieces = Array.from({ length: 97 }, (_, i): [GlassPoint, GlassPoint] => [
      { x: FROM.x + ((TO.x - FROM.x) * i) / 97, y: FROM.y },
      { x: FROM.x + ((TO.x - FROM.x) * (i + 1)) / 97, y: FROM.y },
    ]);
    new Tools(many).step(1, true, TO, pieces);
    for (const field of ['dust', 'bugs', 'rubber', 'smear'] as const) {
      for (const c of GLASS_CELLS) expect(many[field][c]!).toBeCloseTo(one[field][c]!, 4);
    }
  });
});

describe('the speed of the arm', () => {
  const at = (x: number, y = 260): GlassPoint => ({ x, y });
  /** Where the cloth is after each of `count` steps with a finger that has come to rest. */
  const follow = (tools: Tools, count: number, aim: GlassPoint | null) =>
    Array.from({ length: count }, () => {
      tools.step(DT, true, aim);
      return tools.state.aim;
    });

  it('keeps up exactly with a finger that is slower', () => {
    const tools = new Tools(evenly());
    for (let i = 0; i < 30; i++) {
      tools.step(DT, true, at(200 + (i + 1) * 12), [[at(200 + i * 12), at(200 + (i + 1) * 12)]]);
      expect(tools.state.aim).toEqual(at(200 + (i + 1) * 12));
    }
    expect(tools.state.speed).toBeCloseTo(720, 6);
  });

  it('falls behind a quicker one, no faster than it can, and arrives where the finger waits', () => {
    const grid = evenly();
    const tools = new Tools(grid);
    tools.step(DT, true, TO, [[FROM, FROM], [FROM, TO]]);
    expect(tools.state.aim!.x).toBeCloseTo(FROM.x + CLOTH_SPEED * DT, 6);
    expect(tools.state.speed).toBeCloseTo(CLOTH_SPEED, 6);
    expect(grid.dust[cellAt(TO.x, TO.y)]!).toBeCloseTo(0.5, 6);
    const way = follow(tools, 40, TO);
    for (let i = 1; i < way.length; i++) expect(way[i]!.x - way[i - 1]!.x).toBeLessThanOrEqual(CLOTH_SPEED * DT + 1e-6);
    expect(way.at(-1)).toEqual(TO);
    expect(tools.state.speed).toBe(0);
    expect(grid.dust[cellAt(TO.x - 5, TO.y)]!).toBeLessThan(0.4);
  });

  it('goes straight to the finger once it is behind, so that hectic wiping cleans little', () => {
    const tools = new Tools(evenly());
    const xs: number[] = [];
    for (let i = 0; i < 90; i++) {
      // To and fro over 50 cm ten times a second.
      const [from, to] = i % 6 < 3 ? [at(200 + (i % 6) * 167), at(200 + ((i % 6) + 1) * 167)] : [at(701 - ((i % 6) - 3) * 167), at(701 - ((i % 6) - 2) * 167)];
      tools.step(DT, true, to, [[from, to]]);
      if (i > 60) xs.push(tools.state.aim!.x);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(120);
  });

  it('stops where it is when it is lifted, and starts anew at the next press', () => {
    const grid = evenly();
    const tools = new Tools(grid);
    tools.step(DT, true, TO, [[FROM, FROM], [FROM, TO]]);
    tools.step(DT, false);
    const left = sum(grid, 'dust');
    wait(tools, 1);
    expect(sum(grid, 'dust')).toBe(left);
    tools.step(DT, true, MID, [[MID, { ...MID }]]);
    expect(tools.state.aim).toEqual(MID);
  });

  it('does not go on after a squirt with a stroke that was lifted before', () => {
    const grid = evenly();
    const tools = new Tools(grid);
    tools.step(DT, true, TO, [[FROM, FROM], [FROM, TO]]);
    const left = sum(grid, 'dust');
    squirt(tools, { x: 440, y: 480 });
    expect(sum(grid, 'dust')).toBe(left);
  });

  it('goes the rest of its way when the finger leaves the glass, and on where it comes back', () => {
    const tools = new Tools(evenly());
    tools.step(DT, true, null, [[at(600), at(600)], [at(600), at(700)]]);
    expect(follow(tools, 20, null)[5]!.x).toBeCloseTo(600 + CLOTH_SPEED * DT * 7, 4);
    expect(tools.state.aim).toBeNull();
    tools.step(DT, true, at(695, 400), [[at(700, 400), at(695, 400)]]);
    expect(tools.state.aim).toEqual(at(695, 400));
  });
});

describe('a dab', () => {
  it('cleans like 40 mm of path, along the last stroke', () => {
    const [dabbed, stroked] = [evenly(), evenly()];
    new Tools(dabbed).step(DT, true, null, [[MID, { ...MID }]]);
    new Tools(stroked).step(1, true, null, [[{ x: MID.x - 20, y: MID.y }, { x: MID.x + 20, y: MID.y }]]);
    for (const field of DIRT) expect(dabbed[field]).toEqual(stroked[field]);
    expect(dabbed.dust[cellAt(MID.x, MID.y)]!).toBeLessThan(0.5);
  });
});

describe('what the tools report', () => {
  it('gives action, aim, direction, speed and how dry the dirt under the cloth is', () => {
    const dry = new Tools(evenly());
    wipeOnce(dry);
    expect(dry.state.action).toBe('wipe');
    expect(dry.state.aim).toEqual(TO);
    expect(dry.state.direction).toEqual({ x: 1, y: 0 });
    expect(dry.state.speed).toBeCloseTo(380, 6);
    expect(dry.state.dryness).toBe(1);
    const grid = evenly();
    drench(grid);
    const soaked = new Tools(grid);
    wait(soaked, 2.5);
    wipeOnce(soaked);
    expect(soaked.state.dryness).toBeCloseTo(0, 6);
    soaked.step(DT, false);
    expect(soaked.state).toMatchObject({ action: null, aim: null, speed: 0 });
  });

  it('knows what lies under the cloth', () => {
    const along = { x: 1, y: 0 };
    expect(underCloth(MID, along, MID.x + 69, MID.y)).toBe(true);
    expect(underCloth(MID, along, MID.x + 71, MID.y)).toBe(false);
    expect(underCloth(MID, along, MID.x, MID.y + 99)).toBe(true);
    expect(underCloth(MID, along, MID.x, MID.y + 101)).toBe(false);
  });
});

describe('achievable in a stop', () => {
  /** The good stop of each windscreen, played once for the tests that ask. */
  const goods = new Map<number, ReturnType<typeof play>>();
  const good = (seed: number) => {
    const kept = goods.get(seed) ?? play(generate(seed, 0.6), GOOD_STOP);
    goods.set(seed, kept);
    return kept;
  };

  it('pumps at most twice a second, and about 15 squirts cover the glass', () => {
    const [{ path }] = GOOD_STOP as [(typeof GOOD_STOP)[number]];
    expect(PUMP_PERIOD).toBeGreaterThanOrEqual(SQUIRT_TIME + SQUIRT_GAP);
    expect(path.length).toBeLessThanOrEqual(15);
    const grid = evenly();
    const tools = new Tools(grid);
    for (const p of path) squirt(tools, p);
    const wet = Array.from(GLASS_CELLS).filter((c) => grid.fluid[c]! > 0.5);
    expect(wet.length / GLASS_CELLS.length).toBeGreaterThan(0.95);
  });

  it('a good stop reaches coverage 0.9 and quality 0.95 in 25 seconds', () => {
    for (const seed of SEEDS) {
      const result = good(seed);
      expect(result.coverage).toBeGreaterThanOrEqual(0.9);
      expect(result.quality).toBeGreaterThanOrEqual(0.95);
    }
  });

  it('wiping without spraying for as long costs at least 0.3 of quality', () => {
    for (const seed of SEEDS) {
      const careless = play(generate(seed, 0.6), CARELESS_STOP);
      expect(good(seed).quality - careless.quality).toBeGreaterThanOrEqual(0.3);
    }
  });
});

describe('direction of a smear', () => {
  const cell = 50 * GRID_W + 88;
  const [x, y] = cellCentre(cell);
  const smeared = (...ways: [number, number][]) => {
    const grid = generate(7, 1);
    for (const [dx, dy] of ways) wipe(grid, { x: x - 120 * dx, y: y - 120 * dy }, { x: x + 120 * dx, y: y + 120 * dy });
    return [grid.strokeX[cell]!, grid.strokeY[cell]!];
  };

  it('is that of the stroke, the same there and back', () => {
    expect(smeared([1, 0])[0]).toBeCloseTo(1, 2);
    expect(smeared([0, 1])[0]).toBeCloseTo(0, 1);
    expect(smeared([0, -1])[0]).toBeCloseTo(0, 1);
    expect(smeared([Math.SQRT1_2, Math.SQRT1_2])[1]).toBeCloseTo(1, 1);
    expect(smeared([Math.SQRT1_2, -Math.SQRT1_2])[1]).toBeCloseTo(0, 1);
  });

  it('follows the newest stroke where two cross', () => {
    expect(smeared([1, 0], [0, 1])[0]).toBeLessThan(0.5);
    expect(smeared([0, 1], [1, 0])[0]).toBeGreaterThan(0.5);
  });

  it('follows a curve, piece by piece', () => {
    const grid = generate(7, 1);
    const tools = new Tools(grid);
    const on = (a: number) => ({ x: MID.x - 200 + 250 * Math.cos(a), y: MID.y - 200 + 250 * Math.sin(a) });
    const pieces: [GlassPoint, GlassPoint][] = [];
    for (let i = 0; i < 12; i++) pieces.push([on((i * Math.PI) / 24), on(((i + 1) * Math.PI) / 24)]);
    tools.step(1, true, null, pieces);
    for (const a of [Math.PI / 8, Math.PI / 4, (3 * Math.PI) / 8]) {
      const c = cellAt(on(a).x, on(a).y);
      // Twice the angle of the tangent.
      const angle = Math.atan2(2 * grid.strokeY[c]! - 1, 2 * grid.strokeX[c]! - 1);
      const off = Math.atan2(Math.sin(angle - 2 * a - Math.PI), Math.cos(angle - 2 * a - Math.PI)) / 2;
      expect(Math.abs(off)).toBeLessThan(Math.PI / 8);
    }
  });

  it('keeps the latest direction for a press that does not move', () => {
    const grid = generate(7, 1);
    const tools = new Tools(grid);
    tools.step(1, true, null, [[{ x: MID.x - 250, y: MID.y - 100 }, { x: MID.x - 250, y: MID.y + 100 }]]);
    const c = cellAt(MID.x, MID.y);
    tools.step(1 / 60, true, null, [[MID, { ...MID }]]);
    expect(grid.strokeX[c]!).toBeLessThan(0.1);
  });
});

describe('what the sound hears of a wipe', () => {
  const stroke: [GlassPoint, GlassPoint][] = [[MID, { x: MID.x + 10, y: MID.y }]];

  it('reports the fluid ahead of the cloth and the dirt it meets', () => {
    const tools = new Tools(evenly());
    tools.step(DT, true, null, stroke);
    expect(tools.state.wetness).toBe(0);
    expect(tools.state.grime).toBeGreaterThan(0.05);
    expect(tools.state.grime).toBeLessThan(2);
    const soaked = evenly();
    for (const c of GLASS_CELLS) soaked.set('fluid', c, 1);
    const wetTools = new Tools(soaked);
    wetTools.step(DT, true, null, stroke);
    expect(wetTools.state.wetness).toBeCloseTo(1, 1);
    wetTools.step(DT, true, null, []);
    expect([wetTools.state.wetness, wetTools.state.grime]).toEqual([0, 0]);
  });

  it('meets nothing on clean glass', () => {
    const tools = new Tools(new DirtGrid(new Float32Array(CELL_COUNT).fill(1)));
    tools.step(DT, true, null, stroke);
    expect(tools.state.grime).toBe(0);
  });
});
