import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraController } from './camera/controller.ts';
import { createScene } from './scene.ts';

const seen = vi.hoisted(() => ({ update: vi.fn(), apply: vi.fn(), controller: null as unknown }));

// Everything that needs WebGL or a canvas is replaced; the camera and the wiring are real.
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap = {};
    info = { reset() {}, render: { calls: 0, triangles: 0 } };
    clear() {}
    clearDepth() {}
    render() {}
  },
}));
vi.mock('./scene/car.ts', () => ({
  buildCar: () => ({ group: new Group(), windscreen: new Mesh(new BufferGeometry(), new MeshStandardMaterial()), reflect() {} }),
}));
vi.mock('./scene/pit.ts', () => ({ buildPit: () => ({ group: new Object3D() }) }));
vi.mock('./scene/lighting.ts', () => ({ applyLighting() {}, createEnvironment: () => null, createLightRig() {} }));
vi.mock('./camera/input.ts', () => ({
  attachInput: (_: unknown, controller: unknown) => {
    seen.controller = controller;
    return () => {};
  },
}));
vi.mock('./scene/hands.ts', () => ({
  createHands: () => ({ scene: new Scene(), camera: new PerspectiveCamera(), update: seen.update, apply: seen.apply }),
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
    expect(seen.apply).toHaveBeenLastCalledWith(0.25);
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
