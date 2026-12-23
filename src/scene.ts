import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  Scene,
  WebGLRenderer,
} from 'three';
import { CameraRig } from './camera/rig.ts';
import { attachInput } from './camera/input.ts';
import { fovFor } from './camera/controller.ts';
import { generate } from './dirt/generate.ts';
import type { DirtParams } from './dirt/params.ts';
import type { CanvasSize } from './engine/sizing.ts';
import { buildCar } from './scene/car.ts';
import { createHands } from './scene/hands.ts';
import { applyLighting, createEnvironment, createLightRig } from './scene/lighting.ts';
import { buildPit } from './scene/pit.ts';
import { duskLighting } from './scene/time-of-day.ts';
import { addDirt } from './scene/windscreen-material.ts';
import { glassCenter, glassOutline } from './scene/windscreen.ts';

export interface RenderStats {
  calls: number;
  triangles: number;
}

/** The pit box at dusk with the first-person camera and hands, and a windscreen as dirty as `dirt` says. */
export function createScene(canvas: HTMLCanvasElement, dirt: DirtParams) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // The shadow casters never move: render the shadow map once instead of every frame.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.autoClear = false;
  // Two passes per frame (world, hands): count draw calls across both.
  renderer.info.autoReset = false;

  const scene = new Scene();
  const pit = buildPit();
  const car = buildCar();
  scene.add(pit.group, car.group);

  const params = duskLighting();
  const rig = createLightRig(scene, pit.lampMaterial);
  applyLighting(params, rig, scene, renderer);
  const env = createEnvironment(renderer, params);
  scene.environment = env;
  car.reflect(env);

  const grid = generate(dirt.seed, dirt.dirtiness);
  const drawnDirt = addDirt(car.windscreen.material, grid);

  const hands = createHands(env);
  const camRig = new CameraRig({ outline: glassOutline(), center: glassCenter() });
  const detach = attachInput(canvas, camRig.controller);

  let time = 0;
  let stats: RenderStats = { calls: 0, triangles: 0 };

  return {
    /** The dirt on the windscreen. Tools change it with `set` and `add`; the next frame shows it. */
    grid,
    update(dt: number) {
      time += dt;
      camRig.update(dt);
      const { view, currentPhase } = camRig.controller;
      hands.update(time, dt, view.yaw, view.pitch, currentPhase === 'jumping');
    },
    render(alpha: number) {
      camRig.apply(alpha);
      hands.apply(alpha);
      drawnDirt.update();
      renderer.info.reset();
      renderer.clear();
      renderer.render(scene, camRig.camera);
      renderer.clearDepth();
      renderer.render(hands.scene, hands.camera);
      stats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    },
    resize(size: CanvasSize) {
      renderer.setPixelRatio(size.pixelRatio);
      renderer.setSize(size.width, size.height, false);
      camRig.setAspect(size.aspect);
      hands.resize(size.aspect, fovFor(size.aspect));
    },
    stats(): RenderStats {
      return stats;
    },
    dispose() {
      detach();
    },
  };
}
