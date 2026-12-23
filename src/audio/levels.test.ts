import { describe, expect, it } from 'vitest';
import { generate } from '../dirt/generate.ts';
import { DirtGrid, GLASS_CELLS } from '../dirt/grid.ts';
import { Tools } from '../tools/tools.ts';
import type { ToolState } from '../tools/tools.ts';
import { FULL_SPEED, SILENT, STILL_SPEED, SoundState, soundLevels } from './levels.ts';

const DT = 1 / 60;
const tools = (over: Partial<ToolState> = {}): ToolState => ({
  action: 'wipe',
  aim: null,
  direction: { x: 1, y: 0 },
  speed: 400,
  dryness: 0,
  wetness: 0,
  grime: 0,
  ...over,
});
const wet = { wetness: 1 };
const dry = { dryness: 1, grime: 0.2 };
const moving = { speed: 400, path: 100, turns: 0, damp: 0 };

describe('sound levels', () => {
  it('is silent with no tool, and while the cloth rests', () => {
    expect(soundLevels(tools({ action: null }), moving)).toEqual(SILENT);
    expect(soundLevels(tools(wet), { ...moving, speed: 0 })).toEqual(SILENT);
    expect(soundLevels(tools(dry), { ...moving, speed: STILL_SPEED })).toEqual(SILENT);
  });

  it('hisses for the spray, moving or not, and for nothing else', () => {
    expect(soundLevels(tools({ action: 'spray' }), { ...moving, speed: 0 })).toEqual({ ...SILENT, hiss: 1 });
  });

  it('rubs softly and squeaks on wet glass, scratches over dry dirt', () => {
    const onWet = soundLevels(tools(wet), moving);
    const onDry = soundLevels(tools(dry), moving);
    expect(onWet.rub).toBeGreaterThan(0.3);
    expect(onWet.squeak).toBeGreaterThan(0.3);
    expect(onWet.scratch).toBe(0);
    expect(onDry.scratch).toBeGreaterThan(0.3);
    expect([onDry.rub, onDry.squeak]).toEqual([0, 0]);
    expect(onDry.scratchHz).toBeGreaterThan(2 * onWet.rubHz);
  });

  it('does not squeak on dry glass, and does not scratch where no dirt is met', () => {
    const clean = soundLevels(tools({ dryness: 1 }), moving);
    expect([clean.squeak, clean.scratch]).toEqual([0, 0]);
    expect(clean.rub).toBeGreaterThan(0);
  });

  it('grows and rises with speed, and stays below 2 kHz when squeaking', () => {
    let last = soundLevels(tools(wet), { ...moving, speed: STILL_SPEED + 10 });
    for (let speed = 150; speed <= FULL_SPEED * 4; speed += 150) {
      const next = soundLevels(tools(wet), { ...moving, speed, turns: 1 });
      expect(next.rub).toBeGreaterThanOrEqual(last.rub);
      expect(next.squeakHz).toBeGreaterThanOrEqual(last.squeakHz);
      expect(next.squeakHz).toBeLessThan(2000);
      expect(next.rub).toBeLessThanOrEqual(1);
      last = next;
    }
  });

  it('squeaks only for a part of the way', () => {
    let on = 0;
    for (let path = 0; path < 2000; path += 10) if (soundLevels(tools(wet), { ...moving, path }).squeak > 0) on++;
    expect(on / 200).toBeGreaterThan(0.25);
    expect(on / 200).toBeLessThan(0.6);
  });
});

describe('sound over time', () => {
  it('holds over a step without a pointer report, and falls silent within 0.1 s of rest', () => {
    const s = new SoundState();
    s.step(DT, tools());
    expect(s.step(DT, tools({ speed: 0 })).rub).toBeGreaterThan(0);
    let steps = 1;
    while (s.step(DT, tools({ speed: 0 })).rub > 0) steps++;
    expect((steps + 1) * DT).toBeLessThan(0.06);
  });

  it('keeps scratching over a step without a pointer report', () => {
    const s = new SoundState();
    const moving = s.step(DT, tools(dry));
    const between = s.step(DT, tools({ dryness: 1, speed: 0, grime: 0 }));
    expect([between.rub, between.scratch]).toEqual([moving.rub, moving.scratch]);
  });

  it('stops at once with the tool', () => {
    const s = new SoundState();
    s.step(DT, tools());
    expect(s.step(DT, tools({ action: null, speed: 0 }))).toEqual(SILENT);
    expect(s.step(DT, tools({ speed: 0 }))).toEqual(SILENT);
  });

  it('keeps squeaking for a while with the cloth that took up the fluid', () => {
    const s = new SoundState();
    s.step(DT, tools(wet));
    const squeaks = (seconds: number) => {
      let n = 0;
      for (let i = 0; i < seconds * 60; i++) if (s.step(DT, tools()).squeak > 0) n++;
      return n;
    };
    expect(squeaks(1.5)).toBeGreaterThan(0);
    squeaks(2);
    expect(squeaks(2)).toBe(0);
  });

  it('squeaks anew at another pitch after a turn', () => {
    const s = new SoundState();
    const run = (x: number, steps: number) => {
      let out = SILENT;
      for (let i = 0; i < steps; i++) out = s.step(DT, tools({ ...wet, direction: { x, y: 0 } }));
      return out;
    };
    const there = run(1, 40);
    expect(there.squeak).toBe(0);
    const back = run(-1, 6);
    expect(back.squeak).toBeGreaterThan(0);
    const again = run(1, 6);
    expect(again.squeakHz).not.toBe(back.squeakHz);
  });
});

describe('with the real tools', () => {
  const stroke = (grid: DirtGrid) => {
    const t = new Tools(grid);
    t.step(DT, 'wipe', null, [[{ x: 340, y: 265 }, { x: 350, y: 265 }]]);
    return soundLevels(t.state, moving);
  };

  it('tells a dry wipe from a soaked one', () => {
    const dirty = generate(7, 0.8);
    const soaked = generate(7, 0.8);
    for (const c of GLASS_CELLS) {
      soaked.set('fluid', c, 1);
      soaked.set('soak', c, 1);
    }
    const [a, b] = [stroke(dirty), stroke(soaked)];
    expect(a.scratch).toBeGreaterThan(0.5);
    expect(a.squeak).toBe(0);
    expect(b.scratch).toBeLessThan(0.05);
    expect(b.squeak).toBeGreaterThan(0.3);
  });
});
