import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  Scene,
  WebGLRenderer,
} from 'three';
import { CameraRig } from './camera/rig.ts';
import { createHud } from './camera/hud.ts';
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
import { Controls } from './tools/controls.ts';
import { glassSegments, screenToGlass } from './tools/glass-hit.ts';
import type { ScreenPoint, ScreenView } from './tools/glass-hit.ts';
import { Tools } from './tools/tools.ts';
import { glassCenter, glassOutline } from './scene/windscreen.ts';

export interface RenderStats {
  calls: number;
  triangles: number;
}

/**
 * The pit box at dusk with the first-person camera and hands, and a windscreen as dirty as `dirt` says.
 * The tool buttons go into `overlay`.
 */
export function createScene(canvas: HTMLCanvasElement, dirt: DirtParams, overlay?: HTMLElement) {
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
  const controls = new Controls();
  const tools = new Tools(grid);
  const detach = attachInput(canvas, camRig.controller, controls);
  let size = { width: 1, height: 1, fovY: fovFor(1) };
  // The pose of the last step, head bob included: what the picture shows, to within a fraction of a step.
  const screen = (): ScreenView => ({ pose: camRig.controller.view, ...size });
  const hud = overlay && createHud(overlay, controls, camRig.controller, (at: ScreenPoint) => screenToGlass(screen(), at) !== null);

  /** Hands the tools what the player did since the last step, on the glass. */
  function useTools(dt: number): void {
    if (camRig.controller.currentPhase !== 'hood') controls.release();
    const { action, at, moves, squirts, reset } = controls.take();
    const view = screen();
    if (reset) tools.clear();
    for (const point of squirts) {
      // A press beside the glass is no squirt, and keeps no other one waiting.
      const hit = screenToGlass(view, point);
      if (hit) tools.squirt(hit);
    }
    // Both ends of a move are aimed with one pose, so head bob alone never moves the cloth.
    const strokes = moves.flatMap(([from, to]) => glassSegments(view, from, to));
    tools.step(dt, action === 'wipe', at && screenToGlass(view, at), strokes);
  }

  let time = 0;
  let stats: RenderStats = { calls: 0, triangles: 0 };

  return {
    /** The dirt on the windscreen. Tools change it with `set` and `add`; the next frame shows it. */
    grid,
    /** What the tools are doing, for the look, the sound and the hands. */
    tools: tools.state,
    /** The tool a finger on the glass uses now: the chosen one, or the bottle while it is held. */
    get activeTool() {
      return controls.bottleHeld ? 'spray' : controls.active;
    },
    update(dt: number) {
      time += dt;
      camRig.update(dt);
      useTools(dt);
      const { view, currentPhase } = camRig.controller;
      hands.update(time, dt, view.yaw, view.pitch, currentPhase === 'jumping');
      hands.use(dt, currentPhase === 'hood' ? this.activeTool : null, tools.state);
    },
    render(alpha: number) {
      camRig.apply(alpha);
      camRig.camera.updateMatrixWorld();
      hands.apply(alpha, camRig.camera.matrixWorldInverse);
      drawnDirt.update();
      hud?.update(size.width, size.height, size.fovY);
      renderer.info.reset();
      renderer.clear();
      renderer.render(scene, camRig.camera);
      renderer.clearDepth();
      renderer.render(hands.scene, hands.camera);
      stats = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    },
    resize(next: CanvasSize) {
      renderer.setPixelRatio(next.pixelRatio);
      renderer.setSize(next.width, next.height, false);
      // Screen points held by the controls mean other places on a canvas of another size.
      if (next.width !== size.width || next.height !== size.height) controls.release();
      camRig.setAspect(next.aspect);
      size = { width: next.width, height: next.height, fovY: fovFor(next.aspect) };
      hands.resize(next.aspect, size.fovY);
    },
    stats(): RenderStats {
      return stats;
    },
    dispose() {
      detach();
      hud?.dispose();
    },
  };
}
