import { BufferGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraController } from './camera/controller.ts';
import { createScene } from './scene.ts';
import type { Controls } from './tools/controls.ts';

const seen = vi.hoisted(() => ({ update: vi.fn(), use: vi.fn(), apply: vi.fn(), controller: null as unknown, controls: null as unknown }));

// Everything that needs WebGL or a canvas is replaced; the camera and the wiring are real.
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap = {};
    info = { reset() {}, render: { calls: 0, triangles: 0 } };
    clear() {}
    clearDepth() {}
    setPixelRatio() {}
    setSize() {}
    render() {}
  },
}));
vi.mock('./scene/car.ts', () => ({
  buildCar: () => ({ group: new Group(), windscreen: new Mesh(new BufferGeometry(), new MeshStandardMaterial()), reflect() {} }),
}));
vi.mock('./scene/pit.ts', () => ({ buildPit: () => ({ group: new Object3D() }) }));
vi.mock('./scene/lighting.ts', () => ({ applyLighting() {}, createEnvironment: () => null, createLightRig() {} }));
vi.mock('./camera/input.ts', () => ({
  attachInput: (_: unknown, controller: unknown, controls: unknown) => {
    seen.controller = controller;
    seen.controls = controls;
    return () => {};
  },
}));
vi.mock('./scene/hands.ts', () => ({
  createHands: () => ({ scene: new Scene(), camera: new PerspectiveCamera(), update: seen.update, use: seen.use, apply: seen.apply, resize() {} }),
}));

describe('scene wiring of the hands', () => {
  beforeEach(() => vi.clearAllMocks());

  it('tells the hands when the player jumps and lands, and where the view points', () => {
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 });
    const controller = seen.controller as CameraController;
    const step = () => {
      game.update(1 / 60);
      return seen.update.mock.lastCall as [t: number, dt: number, yaw: number, pitch: number, jumping: boolean];
    };
    expect(step()[4]).toBe(false);
    controller.toggle();
    const [, dt, yaw, pitch, jumping] = step();
    expect(jumping).toBe(true);
    expect(dt).toBeCloseTo(1 / 60);
    expect([yaw, pitch]).toEqual([controller.view.yaw, controller.view.pitch]);
    for (let i = 0; i < 60; i++) step();
    expect(step()[4]).toBe(false);
  });

  it('draws the hands between the fixed steps, like the camera', () => {
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 });
    game.update(1 / 60);
    game.render(0.25);
    expect(seen.apply).toHaveBeenLastCalledWith(0.25, expect.any(Matrix4));
  });
});

describe('scene wiring of the dirt', () => {
  it('hands out the windscreen that the seed and the dirtiness choose', () => {
    const scene = (seed: number, dirtiness: number) => createScene({} as HTMLCanvasElement, { seed, dirtiness }).grid;
    const grid = scene(7, 0.6);
    expect(grid.startDirt).toBeGreaterThan(0);
    expect(scene(7, 0.6).bugs).toEqual(grid.bugs);
    expect(scene(8, 0.6).bugs).not.toEqual(grid.bugs);
    expect(scene(7, 0).startDirt).toBe(0);
  });
});

describe('scene wiring of the tools', () => {
  function start() {
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 });
    game.resize({ width: 390, height: 844, aspect: 390 / 844, pixelRatio: 1 });
    const controller = seen.controller as CameraController;
    const controls = seen.controls as Controls;
    const steps = (n: number) => {
      for (let i = 0; i < n; i++) game.update(1 / 60);
    };
    const dirt = () => game.grid.dust.reduce((s, v) => s + v, 0);
    return { game, controller, controls, steps, dirt };
  }

  it('sprays and wipes what the finger points at on the hood', () => {
    const { game, controller, controls, steps, dirt } = start();
    game.resize({ width: 390, height: 844, aspect: 390 / 844, pixelRatio: 1 });
    controller.toggle();
    steps(60);
    controls.mouse({ x: 195, y: 420 }, 2);
    steps(1);
    expect(game.tools.action).toBe('spray');
    // Held on: one squirt and no more.
    steps(30);
    expect(game.tools.action).toBeNull();
    expect(game.grid.fluid.some((v) => v === 1)).toBe(true);
    controls.mouse({ x: 195, y: 420 }, 0);
    // A press beside the glass gives nothing and keeps no other waiting; blur ends what is under way.
    controls.mouse({ x: 2, y: 2 }, 2);
    controls.mouse({ x: 2, y: 2 }, 0);
    controls.mouse({ x: 195, y: 420 }, 2);
    controls.mouse({ x: 195, y: 420 }, 0);
    steps(1);
    expect(game.tools.action).toBe('spray');
    controls.mouse({ x: 195, y: 420 }, 2);
    controls.mouse({ x: 195, y: 420 }, 0);
    steps(1);
    controls.blur();
    steps(1);
    expect(game.tools.action).toBeNull();
    steps(20);
    expect(game.tools.action).toBeNull();
    const before = dirt();
    controls.press(1, { x: 140, y: 420 });
    controls.move(1, { x: 260, y: 420 });
    steps(1);
    expect(game.tools.action).toBe('wipe');
    expect(dirt()).toBeLessThan(before - 5);
  });

  it('tells the hands which tool is active on the hood, and none elsewhere', () => {
    const { game, controller, controls, steps } = start();
    steps(1);
    expect(seen.use).toHaveBeenLastCalledWith(expect.closeTo(1 / 60), null, game.tools);
    controller.toggle();
    steps(60);
    expect(seen.use).toHaveBeenLastCalledWith(expect.closeTo(1 / 60), 'cloth', game.tools);
    controls.select('spray');
    steps(1);
    expect(seen.use).toHaveBeenLastCalledWith(expect.closeTo(1 / 60), 'spray', game.tools);
  });

  it('leaves the dirt alone standing and jumping, and needs a new press after the landing', () => {
    const { controller, controls, steps, dirt, game } = start();
    const before = dirt();
    controls.press(1, { x: 140, y: 420 });
    controls.move(1, { x: 260, y: 420 });
    steps(1);
    controller.toggle();
    controls.press(2, { x: 140, y: 420 });
    steps(60);
    controls.move(2, { x: 260, y: 420 });
    steps(1);
    expect(dirt()).toBe(before);
    expect(game.tools.action).toBeNull();
    expect(game.activeTool).toBe('cloth');
  });
});
