/*
 * The change of the class while the game runs, with the real cars, box and crew, every class.
 */
import { readFileSync } from 'node:fs';
import { Mesh, Object3D, PerspectiveCamera, Scene, ShaderLib, SkinnedMesh, Texture } from 'three';
import { CameraRig } from '../camera/rig.ts';
import { generate } from '../dirt/generate.ts';
import { GLASS_CELLS } from '../dirt/grid.ts';
import { LEVELS, levelOn } from '../dirt/levels.ts';
import { Tools } from '../tools/tools.ts';
import { DUSK, lightingFor } from './time-of-day.ts';
import { createDirtTextures } from './windscreen-material.ts';
import { glassCenter, glassOutline } from './windscreen.ts';
import type { BufferGeometry, DataTexture, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { carShape } from '../cars/current.ts';
import { OFFERED } from '../cars/list.ts';
import { HYPERCAR } from '../cars/hypercar.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { driverZone } from '../dirt/sight-zone.ts';
import { createScene } from '../scene.ts';
import { buildCar } from './car.ts';
import { CLASSES } from './classes.ts';
import { buildGt3 } from './gt3/car.ts';
import { keepGt3 } from './gt3/data.ts';
import { GT3 } from '../cars/gt3.ts';
import { buildHypercar } from './hypercar/car.ts';
import type { CarClass } from './classes.ts';

const seen = vi.hoisted(() => ({ scene: null as unknown }));
const renderer = vi.hoisted(() => ({ compile: () => {} }));

vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap: { needsUpdate?: boolean } = {};
    info = { reset() {}, render: { calls: 0, triangles: 0 } };
    clear() {}
    clearDepth() {}
    compile() {
      renderer.compile();
    }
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
vi.mock('./gt3/livery.ts', async (original) => ({ ...(await original<object>()), createGt3Livery: () => new Texture(), createGt3Roughness: () => new Texture() }));
vi.mock('./hypercar/livery.ts', async (original) => ({ ...(await original<object>()), createHyperLivery: () => new Texture(), createHyperRoughness: () => new Texture() }));
vi.mock('./lighting.ts', () => ({ applyLighting() {}, createEnvironment: () => new Texture(), createLightRig() {} }));
vi.mock('./hands.ts', () => ({ createHands: () => ({ scene: new Scene(), light() {}, camera: new PerspectiveCamera(), update() {}, use() {}, apply() {}, resize() {} }) }));
vi.mock('../camera/input.ts', () => ({ attachInput: () => () => {} }));

// The GT3's body, which the game has fetched before it changes to that class.
const body = readFileSync('src/scene/gt3/body.bin');
keepGt3(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer);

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

/** Processor time this test file has had (ms): unlike the clock, it stands still while other programs have the machine. */
const busy = () => {
  const { user, system } = (globalThis as unknown as { process: { cpuUsage(): { user: number; system: number } } }).process.cpuUsage();
  return (user + system) / 1000;
};

describe('a change of class while the game runs', () => {
  const classes: CarClass[] = [...CLASSES];
  const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 }, undefined, { classes });
  game.render(1);
  const scene = seen.scene as Scene;
  const car = () => scene.getObjectByName('car')!;
  const all = () => {
    const found = resources(scene);
    return { geometries: [...found].filter((r) => (r as BufferGeometry).isBufferGeometry).length, total: found.size };
  };

  it('has a car for every class that is offered', () => {
    expect(CLASSES.map((c) => c.shape.id)).toEqual(OFFERED);
    // Each its own car, not another one's under its name.
    expect(CLASSES.map((c) => c.build)).toEqual([buildGt3, buildCar, buildHypercar]);
  });

  it('puts the other car and its glass in place, and back', () => {
    const lmp2Cells = driverZone().weight.slice();
    game.setClass('hypercar');
    game.render(1);
    expect(carShape()).toBe(HYPERCAR);
    expect(driverZone().weight).not.toEqual(lmp2Cells);
    game.setClass('lmp2');
    game.render(1);
    expect(carShape()).toBe(LMP2);
    expect(driverZone().weight).toEqual(lmp2Cells);
  });

  it('puts the GT3 in place, and back', () => {
    const lmp2Cells = driverZone().weight.slice();
    game.setClass('gt3');
    game.render(1);
    expect(carShape()).toBe(GT3);
    expect(driverZone().weight).not.toEqual(lmp2Cells);
    game.setClass('lmp2');
    game.render(1);
    expect(driverZone().weight).toEqual(lmp2Cells);
  });

  it('frees all of the former car and keeps no more after twenty-one changes than after three', () => {
    game.setClass('gt3');
    game.setClass('hypercar');
    game.setClass('lmp2');
    const first = all();
    const times: number[] = [];
    for (let i = 0; i < 21; i++) {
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
      const t = busy();
      game.setClass((['gt3', 'hypercar', 'lmp2'] as const)[i % 3]!);
      times.push(busy() - t);
      game.render(1);
      expect(car()).not.toBe(former);
      expect([...its].filter((r) => !freed.has(r)).map((r) => r.constructor.name + " " + (r as { name?: string }).name)).toEqual([]);
    }
    expect(all()).toEqual(first);
    // Building only: the graphics chip's share is measured in a browser.
    expect([...times].sort((a, b) => a - b)[10]).toBeLessThan(1500);
    console.log('change of class, ms:', Math.round(Math.max(...times)), 'at most');
  }, 120000);

  /** The box of another class, then back: what the change has to carry over, one thing at a time. */
  const windscreen = () => scene.getObjectByName('windscreen') as Mesh;
  const glass = () => windscreen().material as MeshStandardMaterial;
  /** The textures the glass is drawn with, as the shader gets them. */
  const drawn = () => {
    const shader = { uniforms: {} as Record<string, { value: DataTexture }>, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    glass().onBeforeCompile(shader as never, {} as never);
    return (['dirtCells', 'dirtWet'] as const).map((name) => shader.uniforms[name]!.value.image.data as Uint8Array);
  };
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.update(1 / 60);
    game.render(1);
  };

  it('weighs the glass, frames the player and spreads the dirt as the new class has it', () => {
    const framed = vi.spyOn(CameraRig.prototype, 'frame');
    const reset = vi.spyOn(Tools.prototype, 'reset');
    game.setClass('hypercar');
    expect(game.grid.weight).toEqual(driverZone().weight);
    expect(framed.mock.lastCall).toEqual([{ outline: glassOutline(), center: glassCenter() }]);
    const { bugs, grip } = levelOn(LEVELS.normal, HYPERCAR.dirt);
    expect(game.grid.bugs).toEqual(generate(7, 0.6, driverZone(), bugs).bugs);
    expect((reset.mock.contexts.at(-1) as Tools).grip).toEqual(grip);
    game.setClass('lmp2');
    expect(game.grid.weight).toEqual(driverZone().weight);
    expect(game.grid.bugs).toEqual(generate(7, 0.6, driverZone()).bugs);
    vi.restoreAllMocks();
  });

  it('draws the dirt on each glass by a program of its own, with nothing left over from the former one', () => {
    const lmp2 = glass().customProgramCacheKey();
    game.setClass('hypercar');
    expect(glass().customProgramCacheKey()).not.toBe(lmp2);
    game.render(1);
    game.setClass('lmp2');
    game.render(1);
    expect(glass().customProgramCacheKey()).toBe(lmp2);
    const fresh = createDirtTextures(game.grid);
    drawn().forEach((data, i) => expect(data).toEqual((i ? fresh.wet : fresh.dirt).image.data));
  });

  it('gives the new car the light of the hour, before the former one is disposed of', () => {
    game.setTime(23);
    const compiled = vi.fn();
    const former = car().getObjectByName('car-body') as Mesh;
    former.geometry.addEventListener('dispose', () => compiled('disposed'));
    renderer.compile = () => compiled('compiled');
    game.setClass('hypercar');
    // Its programs first, so that those the two cars share stay.
    expect(compiled.mock.calls).toEqual([['compiled'], ['disposed']]);
    const lamps = car().getObjectByName('car-lamps') as Mesh;
    expect((lamps.material as MeshBasicMaterial).color.r).toBeCloseTo(lightingFor(23).headlights, 6);
    const inside = car().getObjectByName('cockpit-interior') as Mesh;
    expect((inside.material as MeshStandardMaterial).envMap).toBe(scene.environment);
    renderer.compile = () => {};
    game.setClass('lmp2');
    game.setTime(DUSK);
  });

  it('counts the sight zone of the new class in the results', () => {
    game.setClass('hypercar');
    game.begin(7, 'normal');
    // All of the zone clean, all the rest as it was.
    const { inside } = driverZone();
    for (const c of GLASS_CELLS) if (inside[c]) for (const field of ['dust', 'bugs', 'rubber', 'smear'] as const) game.grid.set(field, c, 0);
    run(40);
    expect(game.record?.zoneCoverage).toBe(1);
    expect(game.record?.restCoverage).toBe(0);
    game.setClass('lmp2');
  }, 60000);

  it('has the crew handle the wheels of the new car', () => {
    game.setClass('hypercar');
    game.begin(7, 'normal');
    run(4 + 29);
    scene.updateMatrixWorld(true);
    const wheels = scene.getObjectByName('car-wheels') as SkinnedMesh;
    // The four that were taken off lie towards the garages, not where the car has them.
    for (let k = 0; k < 4; k++) expect(wheels.skeleton.bones[k]!.matrixWorld.elements[12], `wheel ${k}`).toBeGreaterThan(1.8);
    game.setClass('lmp2');
  }, 60000);

  it('keeps the former car and class if the other cannot be built', () => {
    const broken: CarClass = { shape: { ...GT3 }, build: () => { throw new Error('no car'); } };
    const whole = classes.splice(0, classes.length, broken, ...CLASSES.filter((c) => c.shape.id !== 'gt3'));
    const former = car();
    expect(() => game.setClass('gt3')).toThrow('no car');
    expect(carShape()).toBe(LMP2);
    expect(car()).toBe(former);
    expect(former.parent).toBe(scene);
    classes.splice(0, classes.length, ...whole);
  });
});
