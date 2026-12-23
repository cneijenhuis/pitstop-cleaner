import { describe, expect, it, vi } from 'vitest';
import { generate } from '../dirt/generate.ts';
import { CELL_COUNT, CELL_MM, DirtGrid, GLASS_CELLS, GRID_W, cellAt, cellCentre } from '../dirt/grid.ts';
import { coverage, markStart } from '../dirt/measure.ts';
import type { GlassPoint } from './glass-hit.ts';
import { CARELESS_STOP, GOOD_STOP, play, rows } from './scripted-stop.ts';
import { Tools } from './tools.ts';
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
  for (let i = 0; i < steps(seconds); i++) tools.step(DT, null, null);
};
const wipeOnce = (tools: Tools, from: GlassPoint = FROM, to: GlassPoint = TO) => tools.step(DT, 'wipe', to, [[from, to]]);
/** Cells a straight stroke from FROM to TO covers over a full cloth length, away from the corners. */
const lane = Array.from(GLASS_CELLS).filter((c) => {
  const [x, y] = cellCentre(c);
  return x > FROM.x + 75 && x < TO.x - 75 && Math.abs(y - FROM.y) < 75;
});
const sum = (grid: DirtGrid, field: (typeof DIRT)[number] | 'smear' | 'fluid', cells: number[] = lane) =>
  cells.reduce((s, c) => s + grid[field][c]!, 0);

describe('spray', () => {
  const at = cellAt(MID.x, MID.y);

  it('wets a round patch of 14 to 20 cm, strongest in the middle, and removes nothing', () => {
    const grid = generate(3, 0.6);
    const tools = new Tools(grid);
    for (let i = 0; i < steps(0.1); i++) tools.step(DT, 'spray', MID);
    const short = grid.fluid[at]!;
    const wet = Array.from(GLASS_CELLS).filter((c) => grid.fluid[c]! > 0);
    const width = Math.max(...wet.map((c) => cellCentre(c)[0])) - Math.min(...wet.map((c) => cellCentre(c)[0]));
    expect(width).toBeGreaterThan(140);
    expect(width).toBeLessThanOrEqual(200);
    expect(grid.fluid[cellAt(MID.x + 70, MID.y)]!).toBeLessThan(short);
    for (let i = 0; i < steps(0.4); i++) tools.step(DT, 'spray', MID);
    expect(short).toBeGreaterThan(0);
    expect(grid.fluid[at]!).toBeGreaterThan(short);
    expect(coverage(grid)).toBe(0);
  });

  it('makes the middle fully wet after 0.3 to 0.5 seconds', () => {
    const grid = evenly();
    const tools = new Tools(grid);
    for (let i = 0; i < steps(0.3) - 1; i++) tools.step(DT, 'spray', MID);
    expect(grid.fluid[at]!).toBeLessThan(1);
    for (let i = 0; i < steps(0.2) + 1; i++) tools.step(DT, 'spray', MID);
    expect(grid.fluid[at]!).toBe(1);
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
  it('cleans along the whole path without gaps, however fast', () => {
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
          tools.step(DT, 'wipe', point(Math.min(0.5, step * DT)), strokes);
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
    new Tools(many).step(DT, 'wipe', TO, pieces);
    for (const field of ['dust', 'bugs', 'rubber', 'smear'] as const) {
      for (const c of GLASS_CELLS) expect(many[field][c]!).toBeCloseTo(one[field][c]!, 4);
    }
  });
});

describe('a dab', () => {
  it('cleans like 40 mm of path, along the last stroke', () => {
    const [dabbed, stroked] = [evenly(), evenly()];
    new Tools(dabbed).step(DT, 'wipe', null, [[MID, { ...MID }]]);
    new Tools(stroked).step(DT, 'wipe', null, [[{ x: MID.x - 20, y: MID.y }, { x: MID.x + 20, y: MID.y }]]);
    for (const field of DIRT) expect(dabbed[field]).toEqual(stroked[field]);
    expect(dabbed.dust[cellAt(MID.x, MID.y)]!).toBeLessThan(0.5);
  });
});

describe('what the tools report', () => {
  it('gives action, aim, direction, speed and how dry the dirt under the cloth is', () => {
    const dry = new Tools(evenly());
    dry.step(DT, 'wipe', TO, [[FROM, TO]]);
    expect(dry.state.action).toBe('wipe');
    expect(dry.state.aim).toEqual(TO);
    expect(dry.state.direction).toEqual({ x: 1, y: 0 });
    expect(dry.state.speed).toBeCloseTo(380 / DT, 6);
    expect(dry.state.dryness).toBe(1);
    const grid = evenly();
    drench(grid);
    const soaked = new Tools(grid);
    wait(soaked, 2.5);
    wipeOnce(soaked);
    expect(soaked.state.dryness).toBeCloseTo(0, 6);
    soaked.step(DT, null, null);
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
  it('a good stop reaches coverage 0.9 and quality 0.95 in 25 seconds', () => {
    for (const seed of SEEDS) {
      const result = play(generate(seed, 0.6), GOOD_STOP);
      expect(result.coverage).toBeGreaterThanOrEqual(0.9);
      expect(result.quality).toBeGreaterThanOrEqual(0.95);
    }
  });

  it('wiping without spraying for as long costs at least 0.3 of quality', () => {
    for (const seed of SEEDS) {
      const good = play(generate(seed, 0.6), GOOD_STOP);
      const careless = play(generate(seed, 0.6), CARELESS_STOP);
      expect(good.quality - careless.quality).toBeGreaterThanOrEqual(0.3);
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
    tools.step(1 / 60, 'wipe', null, pieces);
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
    tools.step(1 / 60, 'wipe', null, [[{ x: MID.x - 250, y: MID.y - 100 }, { x: MID.x - 250, y: MID.y + 100 }]]);
    const c = cellAt(MID.x, MID.y);
    tools.step(1 / 60, 'wipe', null, [[MID, { ...MID }]]);
    expect(grid.strokeX[c]!).toBeLessThan(0.1);
  });
});

describe('what the sound hears of a wipe', () => {
  const stroke: [GlassPoint, GlassPoint][] = [[MID, { x: MID.x + 20, y: MID.y }]];

  it('reports the fluid ahead of the cloth and the dirt it meets', () => {
    const tools = new Tools(evenly());
    tools.step(DT, 'wipe', null, stroke);
    expect(tools.state.wetness).toBe(0);
    expect(tools.state.grime).toBeGreaterThan(0.05);
    expect(tools.state.grime).toBeLessThan(2);
    const soaked = evenly();
    for (const c of GLASS_CELLS) soaked.set('fluid', c, 1);
    const wetTools = new Tools(soaked);
    wetTools.step(DT, 'wipe', null, stroke);
    expect(wetTools.state.wetness).toBeCloseTo(1, 1);
    wetTools.step(DT, 'wipe', null, []);
    expect([wetTools.state.wetness, wetTools.state.grime]).toEqual([0, 0]);
  });

  it('meets nothing on clean glass', () => {
    const tools = new Tools(new DirtGrid(new Float32Array(CELL_COUNT).fill(1)));
    tools.step(DT, 'wipe', null, stroke);
    expect(tools.state.grime).toBe(0);
  });
});
