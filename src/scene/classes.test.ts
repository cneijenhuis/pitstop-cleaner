/*
 * The change of the class while the game runs, with the real car, box and crew, and a second class only for this.
 */
import { Mesh, Object3D, PerspectiveCamera, Scene, SkinnedMesh, Texture } from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { carShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { driverZone } from '../dirt/sight-zone.ts';
import { createScene } from '../scene.ts';
import { CLASSES } from './classes.ts';
import type { CarClass } from './classes.ts';
import { TEST_CLASS, TEST_SHAPE } from './test-class.ts';

const seen = vi.hoisted(() => ({ scene: null as unknown, env: null as unknown }));

vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap: { needsUpdate?: boolean } = {};
    info = { reset() {}, render: { calls: 0, triangles: 0 } };
    clear() {}
    clearDepth() {}
    setPixelRatio() {}
    setSize() {}
    render(scene: unknown) {
      seen.scene ??= scene;
    }
  },
}));
vi.mock('./pit/signs.ts', async (original) => ({ ...(await original<typeof import('./pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./tracks/lons/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/lons/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./crew-kit.ts', async (original) => ({ ...(await original<typeof import('./crew-kit.ts')>()), createCrewSheet: () => ({}) }));
vi.mock('./textures.ts', async (original) => ({ ...(await original<typeof import('./textures.ts')>()), createLiveryTexture: () => new Texture(), createRoughnessTexture: () => new Texture() }));
vi.mock('./lighting.ts', () => ({ applyLighting() {}, createEnvironment: () => (seen.env = new Texture()), createLightRig() {} }));
vi.mock('./hands.ts', () => ({ createHands: () => ({ scene: new Scene(), light() {}, camera: new PerspectiveCamera(), update() {}, use() {}, apply() {}, resize() {} }) }));
vi.mock('../camera/input.ts', () => ({ attachInput: () => () => {} }));

/** Every geometry, material, texture and skeleton below `root`, the reflection maps left out. */
function resources(root: Object3D): Set<object> {
  const out = new Set<object>();
  root.traverse((o) => {
    // The glare of the headlights belongs to the play, which moves it from car to car.
    if (!(o instanceof Mesh) || o.name === 'headlights') return;
    if (o instanceof SkinnedMesh) out.add(o.skeleton);
    out.add(o.geometry);
    for (const material of [o.material].flat() as MeshStandardMaterial[]) {
      out.add(material);
      for (const [name, value] of Object.entries(material)) if (name !== 'envMap' && value instanceof Texture) out.add(value);
    }
  });
  return out;
}

describe('a change of class while the game runs', () => {
  const classes: CarClass[] = [...CLASSES, TEST_CLASS];
  const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 }, undefined, { classes });
  game.render(1);
  const scene = seen.scene as Scene;
  const car = () => scene.getObjectByName('car')!;
  const all = () => {
    const found = resources(scene);
    return { geometries: [...found].filter((r) => (r as BufferGeometry).isBufferGeometry).length, total: found.size };
  };

  it('puts the other car and its glass in place, and back', () => {
    const lmp2Cells = driverZone().weight.slice();
    game.setClass('hypercar');
    game.render(1);
    expect(carShape()).toBe(TEST_SHAPE);
    expect(driverZone().weight).not.toEqual(lmp2Cells);
    game.setClass('lmp2');
    game.render(1);
    expect(carShape()).toBe(LMP2);
    expect(driverZone().weight).toEqual(lmp2Cells);
  });

  it('frees all of the former car and keeps no more after twenty changes than after two', () => {
    game.setClass('hypercar');
    game.setClass('lmp2');
    const first = all();
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const former = car();
      const wheels = scene.getObjectByName('car-wheels')!;
      const its = new Set([...resources(former), ...resources(wheels)]);
      const freed = new Set<object>();
      for (const r of its) {
        const thing = r as { addEventListener?(type: string, fn: () => void): void; dispose(): void };
        // A skeleton has no events.
        if (thing.addEventListener) thing.addEventListener('dispose', () => freed.add(r));
        else vi.spyOn(thing, 'dispose').mockImplementation(() => void freed.add(r));
      }
      const t = performance.now();
      game.setClass(i % 2 ? 'lmp2' : 'hypercar');
      times.push(performance.now() - t);
      game.render(1);
      expect(car()).not.toBe(former);
      expect([...its].filter((r) => !freed.has(r)).map((r) => r.constructor.name + " " + (r as { name?: string }).name)).toEqual([]);
    }
    expect(all()).toEqual(first);
    // Building only: the graphics chip's share is measured in a browser.
    expect([...times].sort((a, b) => a - b)[10]).toBeLessThan(1500);
    console.log('change of class, ms:', Math.round(Math.max(...times)), 'at most');
  }, 120000);

  it('keeps the former car and class if the other cannot be built', () => {
    const broken: CarClass = { shape: { ...TEST_SHAPE, id: 'gt3' }, build: () => { throw new Error('no car'); } };
    classes.push(broken);
    const former = car();
    expect(() => game.setClass('gt3')).toThrow('no car');
    expect(carShape()).toBe(LMP2);
    expect(car()).toBe(former);
    expect(former.parent).toBe(scene);
    classes.pop();
  });
});
