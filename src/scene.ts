import {
  ACESFilmicToneMapping,
  Matrix4,
  PCFShadowMap,
  Scene,
  WebGLRenderer,
} from 'three';
import { CameraRig } from './camera/rig.ts';
import { createHud } from './camera/hud.ts';
import { mirrorPose } from './camera/pose.ts';
import type { Pose } from './camera/pose.ts';
import type { Side } from './sides.ts';
import { attachInput } from './camera/input.ts';
import { fovFor } from './camera/controller.ts';
import { generate } from './dirt/generate.ts';
import type { DirtParams } from './dirt/params.ts';
import { soil } from './dirt/generate.ts';
import { cleanedShares, copyDirt, coverage, quality } from './dirt/measure.ts';
import { driverZone } from './dirt/sight-zone.ts';
import { carShape, useShape } from './cars/current.ts';
import { LEVELS, levelOn } from './dirt/levels.ts';
import type { Level } from './dirt/levels.ts';
import { CARD_GUARD, DEFAULT_STOP, Round } from './round/round.ts';
import { RUN_ON } from './round/phase.ts';
import type { RoundMoment } from './round/phase.ts';
import { createStage } from './replay/stage.ts';
import { createRecorder } from './replay/recording.ts';
import { carLift, stopPlan } from './round/stop-plan.ts';
import type { InputTarget } from './camera/input.ts';
import { createRoundUi } from './ui/round-ui.ts';
import { driveOn } from './round/way.ts';
import type { TrackId } from './track/list.ts';
import type { CanvasSize } from './engine/sizing.ts';
import { CLASSES, classOf, disposeCar } from './scene/classes.ts';
import type { CarClass } from './scene/classes.ts';
import type { ClassId } from './cars/shape.ts';
import { createHands } from './scene/hands.ts';
import { applyLighting, createEnvironment, createLightRig } from './scene/lighting.ts';
import { buildPit } from './scene/pit.ts';
import { trackOf } from './scene/tracks/index.ts';
import { carPlace, newPlace } from './scene/drive.ts';
import { createPlay } from './scene/play.ts';
import { DUSK, lightAt } from './scene/time-of-day.ts';
import { addDirt } from './scene/windscreen-material.ts';
import { Controls } from './tools/controls.ts';
import { glassSegments, screenToGlass } from './tools/glass-hit.ts';
import type { ScreenPoint, ScreenView } from './tools/glass-hit.ts';
import { Tools } from './tools/tools.ts';
import { glassCenter, glassOutline } from './scene/windscreen.ts';

/** Strength of the lamps' light on the lane at dusk (see `pit/ground.ts`). */
const LANE_LAMPS = 14;

/** How loud the replay is behind the results, beside a stop. */
const BEHIND = 0.33;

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
  /** `stop`: seconds the crew works. `nextSeed`: the windscreen of the following stop. `best` and `menu`: the
   * results' new best and their way back. `race`: not null while the stop is one of a race, which then decides
   * what follows it. */
  options: {
    stop?: number;
    nextSeed?: () => number;
    best?: (points: number) => boolean;
    menu?: () => void;
    race?: () => { title: string; last: boolean; onward(): void } | null;
    /** For tests: the box of every track on the left of the car, its scenery roughly mirrored. */
    mirror?: boolean;
    /** For tests: the classes there are, in place of those offered. */
    classes?: readonly CarClass[];
  } = {},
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
  let track: TrackId = 'lons';
  const sceneryOf = (id: TrackId) => (options.mirror ? { ...trackOf(id), mirrored: true } : trackOf(id));
  driveOn(trackOf(track).lane);
  const pit = buildPit(sceneryOf(track));
  const classes = options.classes ?? CLASSES;
  let car = classOf(carShape().id, classes).build();
  scene.add(pit.group, car.group);
  const play = createPlay(car, pit);

  const hands = createHands(null);
  const rig = createLightRig(scene, pit.lampMaterial);
  /** One map of reflections for each time of day and side that has been shown, and for each light that only one track has. */
  const environments = new Map<string, ReturnType<typeof createEnvironment>>();
  let hour = NaN;
  /** -1 where the box of the track is on the left of the car. All that is planned is mirrored by it on the way out. */
  let side: Side = pit.mirrored ? -1 : 1;
  /** Lights the box, and all that moves in it, for a time of day. */
  function light(hours: number): void {
    const own = trackOf(track).hours?.some((k) => k.time === hours);
    const params = lightAt(hours, trackOf(track).hours);
    applyLighting(params, rig, scene, renderer, side);
    const key = `${side} ${own ? track : ''} ${hours}`;
    let env = environments.get(key);
    if (env === undefined) environments.set(key, (env = createEnvironment(renderer, params, side)));
    scene.environment = env;
    car.reflect(env);
    pit.ground.color.setHex(0xa2a2a2).multiplyScalar(params.ground);
    pit.ground.lightMapIntensity = LANE_LAMPS * params.paint.lamps;
    car.lampMaterial.color.setScalar(params.headlights);
    play.headlights = params.headlights;
    play.tail = params.tail;
    hands.light(params, env);
    renderer.shadowMap.needsUpdate = true;
    hour = hours;
  }
  light(DUSK);

  const grid = generate(dirt.seed, dirt.dirtiness);
  /** The windscreen as it came in, for the results. */
  const before = copyDirt(grid);
  let zone = driverZone();
  const drawnDirt = addDirt(car.windscreen.material, grid);

  // A lost context loses what was drawn into the maps of reflections: make the hour's anew.
  const restored = () => {
    environments.forEach((map) => map.dispose());
    environments.clear();
    light(hour);
  };
  canvas.addEventListener?.('webglcontextrestored', restored);
  const camRig = new CameraRig({ outline: glassOutline(), center: glassCenter() });
  camRig.side = side;
  const mirrored: Pose = { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 };
  const controls = new Controls();
  const tools = new Tools(grid);
  const recorder = createRecorder();
  const stage = createStage(scene, pit, play, grid);
  /** The windscreen as the stop left it, for the results: the replay draws on the real one. */
  const left = copyDirt(grid);
  let kept = false;
  /** The replay is watched without the results. */
  let full = false;
  let fullRun = 0;
  let calm = false;
  let cuts = Math.floor(Math.random() * 2 ** 31);
  /** A new replay of the stop just over, if there is one. */
  const replay = (): boolean => {
    const { recording } = recorder;
    if (!recording?.current) return false;
    stage.start(recording, (cuts += 101));
    return true;
  };
  const endReplay = () => {
    stage.stop();
    renderer.shadowMap.needsUpdate = true;
  };
  /** Back from the full view: the replay goes on behind the results, except where motion is unwanted. */
  const back = () => {
    if (!full) return;
    full = false;
    if (calm) endReplay();
  };
  /** How long a stop takes now: as the address says, else as the class of the car there is. */
  const stopTime = (): number => options.stop ?? carShape().stop ?? DEFAULT_STOP;
  const round = new Round({ stop: stopTime(), dirtiness: dirt.dirtiness, seed: dirt.seed }, () => ({
    coverage: coverage(grid),
    quality: quality(grid),
    ...cleanedShares(before, grid, zone.inside),
  }));
  let plan = stopPlan(round.settings.stop, round.settings.seed);
  /** How high the car stands, now and one step earlier. */
  let lift = 0;
  let prevLift = 0;
  const carAt = newPlace();
  /** Takes the car's coordinates, in which the glass, the hands and the tools live, to the camera's. */
  const carView = new Matrix4();
  const raised = new Matrix4();
  /** While true the round takes nothing from the player. */
  let paused = false;
  /** The same pit box, ready again: a windscreen in the same grid and textures, the player beside the car. */
  function prepare(seed: number, level: Level): void {
    stage.stop();
    full = kept = false;
    // The crew and wheels first see the last stop over, which clears away what a broken-off one left.
    recorder.drop();
    play.step(0, { phase: 'over', t: RUN_ON, stop: round.settings.stop, seed: round.settings.seed });
    play.apply(1);
    round.reset({ seed, level, stop: stopTime() });
    plan = stopPlan(round.settings.stop, seed);
    const { bugs, grip } = levelOn(LEVELS[level], carShape().dirt);
    soil(grid, seed, round.settings.dirtiness, bugs);
    copyDirt(grid, before);
    camRig.controller.reset();
    lift = prevLift = 0;
    tools.reset();
    tools.grip = grip;
    controls.release();
    controls.select('spray');
    renderer.shadowMap.needsUpdate = true;
  }
  /** A new round, and the car is on its way. */
  function begin(seed: number, level: Level): void {
    prepare(seed, level);
    round.start();
    recorder.start(round.settings, before);
    ui?.cover();
  }
  const current = (): Level => round.settings.level ?? 'normal';
  /** The results' buttons, refused until the screen has been up for a moment. */
  const leave = () => round.phase === 'over' && round.moment.t >= CARD_GUARD;
  const nextStop = () => {
    if (!leave()) return;
    const race = options.race?.();
    if (race) race.onward();
    else begin((options.nextSeed ?? (() => dirt.seed))(), current());
  };
  const player: InputTarget = {
    get currentPhase() {
      return camRig.controller.currentPhase;
    },
    // Lifting a thumb that rested on the screen is no attempt to jump at a car still driving in.
    tap: (slow) => {
      if (paused || (slow && round.phase === 'arriving')) return;
      recorder.jump();
      round.jump();
    },
    hopOff: () => {
      if (paused) return;
      recorder.hopOff();
      round.hopOff();
    },
    confirm: () => {
      if (!paused && !full) nextStop();
    },
    drag: (dx, dy, width) => {
      // The controller looks about in the plan: there right is left, if the box is.
      if (!paused) camRig.controller.drag(side * dx, dy, width);
    },
  };
  const detach = attachInput(canvas, player, controls);
  let size = { width: 1, height: 1, fovY: fovFor(1) };
  // The pose of the last step, head bob included: what the picture shows, to within a fraction of a step.
  const screen = (): ScreenView => ({ pose: side > 0 ? camRig.controller.view : mirrorPose(camRig.controller.view, mirrored), ...size });
  const hud = overlay && createHud(overlay, controls, player, (at: ScreenPoint) => screenToGlass(screen(), at) !== null);
  const ui =
    overlay &&
    createRoundUi(overlay, round, {
      before,
      after: left,
      get zone() {
        return zone;
      },
      next: nextStop,
      race: () => options.race?.() ?? null,
      same: () => {
        if (leave() && !options.race?.()) begin(round.settings.seed, current());
      },
      menu: () => {
        if (leave()) options.menu?.();
      },
      best: options.best ?? (() => false),
      watch: () => {
        if (!leave() || !replay()) return;
        full = true;
        fullRun = 0;
        ui?.flash();
      },
      watching: () => full,
      back,
    });

  /** Hands the tools what the player did since the last step, on the glass. */
  function useTools(dt: number): void {
    if (camRig.controller.currentPhase !== 'hood') controls.release();
    const { action, at, moves, squirts, reset } = controls.take();
    const view = screen();
    // The cloth is aimed without the sway of the head, which would rub it to and fro under a finger that lies still.
    const held = { ...view, pose: camRig.controller.still };
    const input = {
      reset,
      // A press beside the glass is no squirt, and keeps no other one waiting.
      squirts: squirts.flatMap((point) => screenToGlass(view, point) ?? []),
      wiping: action === 'wipe',
      aim: at && screenToGlass(held, at),
      // Both ends of a move are aimed with one pose, so head bob alone never moves the cloth.
      strokes: moves.flatMap(([from, to]) => glassSegments(held, from, to)),
    };
    const { currentPhase } = camRig.controller;
    recorder.step(tools, input, currentPhase === 'hood' ? (controls.bottleHeld ? 'spray' : controls.active) : null, round.phase, dt);
    // The finger is held on the place where the cloth was put.
    const under = input.aim;
    const tan = Math.tan((size.fovY * Math.PI) / 360);
    const finger = at && { x: ((at.x * 2 - size.width) / size.height) * tan, y: (1 - (at.y / size.height) * 2) * tan };
    camRig.controller.work({ action: tools.state.action, aim: tools.state.aim, finger, under });
  }

  /** What is heard: the stop from where the player is, or the replay from where its camera is. */
  const heard: { tools: Tools['state']; moment: RoundMoment; yaw: number; ear?: { x: number; z: number }; level: number } = {
    tools: tools.state,
    moment: round.moment,
    yaw: 0,
    level: 1,
  };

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
    /** The box is on the left of the car: what is heard changes ears. */
    get mirrored() {
      return side < 0;
    },
    /** Where the view points (radians, in the plan): for sounds that come from a side. */
    get yaw() {
      return camRig.controller.view.yaw;
    },
    /** What the finished stop came to, and null before that. */
    get record() {
      return round.record;
    },
    /** The inputs of the last stop, once the car has left: for its replay. */
    get recording() {
      return recorder.recording;
    },
    /** For browser checks: the shot of the replay that is shown, and the time in it. */
    get replay() {
      return stage.playing ? { ...stage.show!.shot, time: stage.time, runs: stage.show!.runs, full } : null;
    },
    /** For the sounds, after each step. */
    get heard() {
      const shown = stage.playing ? stage.show!.player : null;
      heard.tools = shown ? shown.tools : tools.state;
      heard.moment = shown ? shown.moment : round.moment;
      heard.yaw = shown ? stage.yaw : camRig.controller.view.yaw;
      heard.ear = shown ? stage.ear : undefined;
      // Behind the results it keeps in the background.
      heard.level = shown && !full ? BEHIND : 1;
      return heard;
    },
    /** Whether the view stays where it is when the car leaves (reduced motion). */
    set calm(value: boolean) {
      camRig.controller.calm = value;
      calm = value;
      if (value && !full && stage.running) endReplay();
    },
    /** The player's inputs, as the screen and the keys give them. */
    player,
    begin,
    /** The light of a time of day (hours, 0 to 24). To be called before a new round, not while one runs: it takes a moment. */
    setTime(hours: number): void {
      if (hours === hour) return;
      light(hours);
    },
    /**
     * Another track in place of the one there, with its box empty and ready; the hour stays. To be called in the menu or
     * before a new round: it takes a moment, and ends a round or a replay that runs. A track that cannot be built throws, and nothing changes.
     */
    setTrack(id: TrackId): void {
      if (id === track) return;
      const next = sceneryOf(id);
      // First, as it may fail: everything else goes on as it was then.
      pit.show(next);
      stage.stop();
      const turned = pit.mirrored ? -1 : 1;
      const relit = turned !== side || !!(next.hours ?? trackOf(track).hours);
      side = camRig.side = turned;
      track = id;
      if (relit) light(hour);
      driveOn(next.lane);
      prepare(round.settings.seed, current());
      ui?.cover();
    },
    /**
     * The car of another class in place of the one there, with its box empty and ready. To be called in the menu or
     * before a new round, like `setTrack`. The new car is built before the former one is disposed of; a car that cannot
     * be built throws, and nothing changes.
     */
    setClass(id: ClassId): void {
      const was = carShape();
      const next = classOf(id, classes);
      if (next.shape.id === was.id) return;
      let made: ReturnType<CarClass['build']>;
      let sight: ReturnType<typeof driverZone>;
      try {
        useShape(next.shape);
        made = next.build();
        sight = driverZone();
      } catch (error) {
        useShape(was);
        throw error;
      }
      stage.stop();
      const former = car;
      scene.remove(former.group);
      car = made;
      scene.add(car.group);
      play.setCar(car);
      drawnDirt.onto(car.windscreen.material);
      zone = sight;
      grid.weight = sight.weight;
      camRig.frame({ outline: glassOutline(), center: glassCenter() });
      // Where the hands rest also depends on the car.
      hands.resize(size.width / size.height, size.fovY);
      // Its reflections and lamps, as the hour has them.
      light(hour);
      prepare(round.settings.seed, current());
      // The new car's programs now, in this dark moment, not when it first shows; and before the former car lets go of
      // its own, so that those the two share are not built again.
      renderer.compile(scene, camRig.camera);
      disposeCar(former);
      ui?.cover();
    },
    /** Fetches what the car of a class needs before `setClass`; null if all is there. Without a class: of all of them. */
    fetchClass(id?: ClassId): Promise<unknown> | null {
      if (id) return classOf(id, classes).load?.() ?? null;
      return Promise.allSettled(classes.map((c) => c.load?.()));
    },
    /** The empty box, as behind the menu. */
    idle(): void {
      prepare(round.settings.seed, current());
    },
    /** The windscreen of this round. */
    get seed() {
      return round.settings.seed;
    },
    /** Pausing drops every pointer and key, so that no stroke goes on by itself. */
    set paused(value: boolean) {
      if (value === paused) return;
      paused = value;
      controls.release();
    },
    get activeTool() {
      return controls.bottleHeld ? 'spray' : controls.active;
    },
    update(dt: number) {
      time += dt;
      round.step(dt);
      const moment = round.moment;
      carPlace(moment, plan, carAt);
      camRig.controller.watch(moment.phase, moment.t, carAt);
      camRig.controller.follow(round.stance);
      prevLift = lift;
      lift = carLift(moment, plan);
      if (moment.phase === 'over' && !kept) {
        kept = true;
        copyDirt(grid, left);
      }
      // Once the car is gone the replay begins by itself, behind the results.
      if (ui && !stage.running && !calm && moment.phase === 'over' && moment.t >= RUN_ON) replay();
      const playing = stage.playing;
      const replaying = stage.step(dt);
      if (replaying && !playing) ui?.flash();
      if (!replaying) play.step(dt, moment);
      camRig.update(dt);
      if (replaying) {
        stage.apply(1, size.width / size.height, calm);
        if (full) {
          fullRun ||= stage.show!.runs + 1;
          // Watched to the end.
          if (stage.show!.runs >= fullRun) back();
        }
        return;
      }
      useTools(dt);
      const { view, currentPhase } = camRig.controller;
      hands.update(time, dt, side * view.yaw, view.pitch, currentPhase === 'jumping');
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
      if (stage.playing) stage.apply(alpha, size.width / size.height, calm);
      hud?.update(size.width, size.height, size.fovY);
      ui?.update();
      renderer.info.reset();
      renderer.clear();
      if (stage.playing) renderer.render(scene, stage.camera);
      else {
        renderer.render(scene, camRig.camera);
        renderer.clearDepth();
        renderer.render(hands.scene, hands.camera);
      }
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
      canvas.removeEventListener?.('webglcontextrestored', restored);
      hud?.dispose();
      ui?.dispose();
    },
  };
}
