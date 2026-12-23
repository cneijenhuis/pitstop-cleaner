import {
  ACESFilmicToneMapping,
  Matrix4,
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
import { soil } from './dirt/generate.ts';
import { cleanedShares, copyDirt, coverage, quality } from './dirt/measure.ts';
import { driverZone } from './dirt/sight-zone.ts';
import { DEFAULT_STOP, Round } from './round/round.ts';
import { carLift, stopPlan } from './round/stop-plan.ts';
import type { InputTarget } from './camera/input.ts';
import { createRoundUi } from './ui/round-ui.ts';
import type { CanvasSize } from './engine/sizing.ts';
import { buildCar } from './scene/car.ts';
import { createHands } from './scene/hands.ts';
import { applyLighting, createEnvironment, createLightRig } from './scene/lighting.ts';
import { buildPit } from './scene/pit.ts';
import { carPlace } from './scene/drive.ts';
import { createPlay } from './scene/play.ts';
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
export function createScene(
  canvas: HTMLCanvasElement,
  dirt: DirtParams,
  overlay?: HTMLElement,
  /** `stop`: seconds the crew works. `nextSeed`: the windscreen of the following stop. */
  options: { stop?: number; nextSeed?: () => number } = {},
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Rendered only when something with a shadow has moved (see `play.shadowsChanged`).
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
  const play = createPlay(car, pit);

  const params = duskLighting();
  const rig = createLightRig(scene, pit.lampMaterial);
  applyLighting(params, rig, scene, renderer);
  const env = createEnvironment(renderer, params);
  scene.environment = env;
  car.reflect(env);

  const grid = generate(dirt.seed, dirt.dirtiness);
  /** The windscreen as it came in, for the results. */
  const before = copyDirt(grid);
  const zone = driverZone();
  const drawnDirt = addDirt(car.windscreen.material, grid);

  const hands = createHands(env);
  const camRig = new CameraRig({ outline: glassOutline(), center: glassCenter() });
  const controls = new Controls();
  const tools = new Tools(grid);
  const round = new Round({ stop: options.stop ?? DEFAULT_STOP, dirtiness: dirt.dirtiness, seed: dirt.seed }, () => ({
    coverage: coverage(grid),
    quality: quality(grid),
    ...cleanedShares(before, grid, zone.inside),
  }));
  const plan = stopPlan(round.settings.stop);
  /** How high the car stands, now and one step earlier. */
  let lift = 0;
  let prevLift = 0;
  const arriving = { visible: false, z: 0, pitch: 0, lift: 0 };
  /** Takes the car's coordinates, in which the glass, the hands and the tools live, to the camera's. */
  const carView = new Matrix4();
  const raised = new Matrix4();
  /** The results' buttons: the same pit box, a windscreen in the same grid and textures. */
  function restart(seed: number): void {
    if (!round.next(seed)) return;
    soil(grid, round.settings.seed, round.settings.dirtiness);
    copyDirt(grid, before);
    camRig.controller.reset();
    lift = prevLift = 0;
    tools.reset();
    controls.release();
    controls.select('cloth');
    ui?.cover();
  }
  const nextStop = () => restart((options.nextSeed ?? (() => dirt.seed))());
  const player: InputTarget = {
    get currentPhase() {
      return camRig.controller.currentPhase;
    },
    // Before the start a tap starts the round, and is never also a jump.
    // Lifting a thumb that rested on the screen is no attempt to jump at a car still driving in.
    tap: (slow) => {
      if (round.phase === 'ready') round.start();
      else if (!slow || round.phase !== 'arriving') round.jump();
    },
    hopOff: () => round.hopOff(),
    confirm: nextStop,
    drag: (dx, dy, width) => camRig.controller.drag(dx, dy, width),
  };
  const detach = attachInput(canvas, player, controls);
  let size = { width: 1, height: 1, fovY: fovFor(1) };
  // The pose of the last step, head bob included: what the picture shows, to within a fraction of a step.
  const screen = (): ScreenView => ({ pose: camRig.controller.view, ...size });
  const hud = overlay && createHud(overlay, controls, player, (at: ScreenPoint) => screenToGlass(screen(), at) !== null);
  const ui =
    overlay && createRoundUi(overlay, round, { before, after: grid, zone, next: nextStop, same: () => restart(round.settings.seed) });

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
    /** Where the round stands: all that the car, the crew and the sounds need. */
    get round() {
      return round.moment;
    },
    /** Where the view points (radians): for sounds that come from a side. */
    get yaw() {
      return camRig.controller.view.yaw;
    },
    /** What the finished stop came to, and null before that. */
    get record() {
      return round.record;
    },
    /** The player's inputs, as the screen and the keys give them. */
    player,
    get activeTool() {
      return controls.bottleHeld ? 'spray' : controls.active;
    },
    update(dt: number) {
      time += dt;
      round.step(dt);
      const moment = round.moment;
      camRig.controller.watch(moment.phase === 'arriving' ? carPlace(moment, plan, arriving).z : 0, moment.t);
      camRig.controller.follow(round.stance);
      prevLift = lift;
      lift = carLift(moment, plan);
      play.step(dt, moment);
      camRig.update(dt);
      useTools(dt);
      const { view, currentPhase } = camRig.controller;
      hands.update(time, dt, view.yaw, view.pitch, currentPhase === 'jumping');
      hands.use(dt, currentPhase === 'hood' ? this.activeTool : null, tools.state);
    },
    render(alpha: number) {
      const height = prevLift + (lift - prevLift) * alpha;
      play.apply(alpha);
      if (play.shadowsChanged) renderer.shadowMap.needsUpdate = true;
      camRig.apply(alpha, height);
      camRig.camera.updateMatrixWorld();
      carView.copy(camRig.camera.matrixWorldInverse).multiply(raised.makeTranslation(0, height, 0));
      hands.apply(alpha, carView);
      drawnDirt.update();
      hud?.update(size.width, size.height, size.fovY);
      ui?.update();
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
      ui?.dispose();
    },
  };
}
