import { Matrix4, Points, ShaderMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CELL_COUNT, DirtGrid } from '../dirt/grid.ts';
import { Tools } from '../tools/tools.ts';
import { createHands } from './hands.ts';

// The canvas textures need a DOM.
vi.mock('./hand-textures.ts', () => ({ clothTextures: () => ({}), gloveTextures: () => ({}) }));

const DT = 1 / 60;

describe('the bottle hand at work', () => {
  it('pulls the trigger and puffs mist once for each squirt, and stays raised in between', () => {
    const hands = createHands(null);
    const tools = new Tools(new DirtGrid(new Float32Array(CELL_COUNT).fill(1)));
    const trigger = hands.scene.getObjectByName('trigger')!;
    const mist = hands.scene.getObjectsByProperty('type', 'Points')[0] as Points<never, ShaderMaterial>;
    const pulls: number[] = [];
    const ages: number[] = [];
    // Four taps, two a second.
    for (let i = 0; i < 120; i++) {
      if (i % 30 === 0) tools.squirt({ x: 440, y: 260 });
      tools.step(DT, false);
      hands.use(DT, 'spray', tools.state);
      hands.apply(1, new Matrix4());
      pulls.push(-trigger.rotation.z);
      ages.push(mist.visible ? mist.material.uniforms.age!.value : Infinity);
    }
    const full = Math.max(...pulls);
    expect(full).toBeGreaterThan(0);
    for (let tap = 0; tap < 4; tap++) {
      const own = pulls.slice(tap * 30, (tap + 1) * 30);
      expect(Math.max(...own)).toBe(full);
      expect(own.at(-1)).toBeCloseTo(0, 6);
      // A new puff with each.
      expect(ages[tap * 30]).toBe(0);
      expect(ages[tap * 30 + 8]).toBeGreaterThan(0.1);
    }
    // It waits longer than the cloth does for the next tap, then goes back.
    const wait = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        tools.step(DT, false);
        hands.use(DT, 'spray', tools.state);
      }
      hands.apply(1, new Matrix4());
      return hands.left.position.clone();
    };
    const up = hands.left.position.clone();
    expect(wait(0.1).distanceTo(up)).toBeLessThan(0.01);
    expect(wait(0.8).distanceTo(up)).toBeGreaterThan(0.05);
    expect(mist.visible).toBe(false);
  });
});
