import { BufferGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InputTarget } from './camera/input.ts';
import { ARRIVE_TIME, LEAVE_TIME, RUN_ON } from './round/phase.ts';
import { CARD_GUARD } from './round/round.ts';
import { useShape } from './cars/current.ts';
import { GT3 } from './cars/gt3.ts';
import { LMP2 } from './cars/lmp2.ts';
import { createPlayer } from './replay/player.ts';
import { createScene } from './scene.ts';
import { lightingFor } from './scene/time-of-day.ts';
import type { LightingParams } from './scene/time-of-day.ts';
import { trackOf } from './scene/tracks/index.ts';
import type { Controls } from './tools/controls.ts';

const seen = vi.hoisted(() => ({ renderer: null as unknown as { shadowMap: { needsUpdate?: boolean } }, lit: vi.fn(), show: vi.fn(), maps: [] as { hours: number; side?: number; dispose(): void }[], reflect: vi.fn(), hands: null as unknown as { environment: unknown }, update: vi.fn(), use: vi.fn(), apply: vi.fn(), play: vi.fn(), player: null as unknown, mirrored: false, controls: null as unknown, results: (_: unknown) => {} }));

// Everything that needs WebGL or a canvas is replaced; the camera and the wiring are real.
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    constructor() {
      seen.renderer = this;
    }
    shadowMap: { needsUpdate?: boolean } = {};
    info = { reset() {}, render: { calls: 0, triangles: 0 } };
    clear() {}
    clearDepth() {}
    compile() {}
    setPixelRatio() {}
    setSize() {}
    render() {}
  },
}));
vi.mock('./camera/hud.ts', () => ({ createHud: () => ({ update() {}, dispose() {} }) }));
vi.mock('./ui/round-ui.ts', () => ({
  createRoundUi: (_: unknown, __: unknown, results: unknown) => {
    seen.results(results);
    return { update() {}, cover() {}, flash() {}, dispose() {} };
  },
}));
vi.mock('./scene/car.ts', () => ({
  buildCar: () => ({ group: new Group(), lampMaterial: new MeshStandardMaterial(), windscreen: new Mesh(new BufferGeometry(), new MeshStandardMaterial()), reflect: seen.reflect }),
}));
// With a crew, whose clothes the replay's cleaner wears.
vi.mock('./scene/pit.ts', () => ({ buildPit: () => ({ get mirrored() { return seen.mirrored; }, show: seen.show, ground: new MeshStandardMaterial(), group: new Object3D().add(Object.assign(new Mesh(undefined, new MeshStandardMaterial()), { name: 'crew' })) }) }));
vi.mock('./scene/play.ts', () => ({ createPlay: () => ({ step: seen.play, apply() {}, setCar() {}, shadowsChanged: false }) }));
vi.mock('./scene/lighting.ts', () => ({
  applyLighting: seen.lit,
  createEnvironment: (_: unknown, p: { time: number }, side: number) => {
    const map = { hours: p.time, side, dispose: vi.fn() };
    seen.maps.push(map);
    return map;
  },
  createLightRig() {},
}));
vi.mock('./camera/input.ts', () => ({
  attachInput: (_: unknown, player: unknown, controls: unknown) => {
    seen.player = player;
    seen.controls = controls;
    return () => {};
  },
}));
vi.mock('./scene/hands.ts', () => ({
  createHands: (environment: unknown) => ({ scene: (seen.hands = Object.assign(new Scene(), { environment }) as never), light: (_: unknown, map: unknown) => Object.assign(seen.hands, { environment: map }), camera: new PerspectiveCamera(), update: seen.update, use: seen.use, apply: seen.apply, resize() {} }),
}));

/** A scene whose car has arrived and stands: the next tap jumps on. */
function arrived(stop = 30, nextSeed?: () => number) {
  const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 }, undefined, { stop, nextSeed });
  const player = seen.player as InputTarget;
  const controls = seen.controls as Controls;
  const steps = (n: number) => {
    for (let i = 0; i < n; i++) game.update(1 / 60);
  };
  game.begin(7, 'normal');
  steps(ARRIVE_TIME * 60 + 1);
  return { game, player, controls, steps };
}

describe('scene wiring of the hands', () => {
  beforeEach(() => vi.clearAllMocks());

  it('tells the hands when the player jumps and lands, and where the view points', () => {
    const { player, steps } = arrived();
    const step = () => {
      steps(1);
      return seen.update.mock.lastCall as [t: number, dt: number, yaw: number, pitch: number, jumping: boolean];
    };
    expect(step()[4]).toBe(false);
    player.tap();
    const [, dt, , , jumping] = step();
    expect(jumping).toBe(true);
    expect(dt).toBeCloseTo(1 / 60);
    for (let i = 0; i < 70; i++) step();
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
    const scene = arrived();
    scene.game.resize({ width: 390, height: 844, aspect: 390 / 844, pixelRatio: 1 });
    const dirt = () => scene.game.grid.dust.reduce((s, v) => s + v, 0);
    return { ...scene, dirt };
  }

  it('sprays and wipes what the finger points at on the hood', () => {
    const { game, player, controls, steps, dirt } = start();
    game.resize({ width: 390, height: 844, aspect: 390 / 844, pixelRatio: 1 });
    player.tap();
    steps(70);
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
    controls.select('cloth');
    controls.press(1, { x: 140, y: 420 });
    controls.move(1, { x: 260, y: 420 });
    steps(1);
    expect(game.tools.action).toBe('wipe');
    expect(dirt()).toBeLessThan(before - 5);
  });

  it('tells the hands which tool is active on the hood, and none elsewhere', () => {
    const { game, player, controls, steps } = start();
    steps(1);
    expect(seen.use).toHaveBeenLastCalledWith(expect.closeTo(1 / 60), null, game.tools);
    player.tap();
    steps(70);
    expect(seen.use).toHaveBeenLastCalledWith(expect.closeTo(1 / 60), 'spray', game.tools);
    controls.select('cloth');
    steps(1);
    expect(seen.use).toHaveBeenLastCalledWith(expect.closeTo(1 / 60), 'cloth', game.tools);
  });

  it('leaves the dirt alone standing and jumping, and needs a new press after the landing', () => {
    const { player, controls, steps, dirt, game } = start();
    const before = dirt();
    controls.press(1, { x: 140, y: 420 });
    controls.move(1, { x: 260, y: 420 });
    steps(1);
    player.tap();
    controls.press(2, { x: 140, y: 420 });
    steps(70);
    controls.move(2, { x: 260, y: 420 });
    steps(1);
    expect(dirt()).toBe(before);
    expect(game.tools.action).toBeNull();
    expect(game.activeTool).toBe('spray');
  });
});

describe('scene wiring of the round', () => {
  const size = { width: 390, height: 844, aspect: 390 / 844, pixelRatio: 1 };

  /** One stop of `scene` with a stroke on the glass: spray, hop on, wipe, stay past the end. */
  function play(scene: ReturnType<typeof arrived>) {
    const { game, player, controls, steps } = scene;
    game.resize(size);
    player.tap();
    steps(70);
    controls.mouse({ x: 195, y: 420 }, 2);
    controls.mouse({ x: 195, y: 420 }, 0);
    steps(30);
    controls.select('cloth');
    controls.press(1, { x: 140, y: 420 });
    for (let i = 0; i < 30; i++) {
      controls.move(1, { x: i % 2 ? 140 : 260, y: 420 });
      steps(1);
    }
    controls.lift(1, false);
    player.hopOff();
    steps(11 * 60);
  }

  it('records the stop as it is played, so that a replay ends with the same windscreen and record', () => {
    const scene = arrived(10);
    expect(scene.game.recording).toBeNull();
    play(scene);
    const { game } = scene;
    expect(game.record!.coverage).toBeGreaterThan(0);
    const player = createPlayer(game.recording!);
    player.seek(Infinity);
    for (const field of ['dust', 'bugs', 'rubber', 'smear', 'fluid'] as const) expect(player.grid[field], field).toEqual(game.grid[field]);
    expect(player.record).toEqual(game.record);
    // The next stop takes the room.
    game.idle();
    expect(game.recording).toBeNull();
  });

  it('shows the car and the crew the moment of every step', () => {
    seen.play.mockClear();
    const { steps } = arrived(10);
    const calls = seen.play.mock.calls.length;
    steps(60);
    expect(seen.play.mock.calls.length).toBe(calls + 60);
    expect(seen.play.mock.lastCall![0]).toBeCloseTo(1 / 60);
    expect(seen.play.mock.lastCall![1]).toMatchObject({ phase: 'stopped', stop: 10 });
  });

  it('records the stop and starts the next one with a fresh windscreen in the same grid', () => {
    let seed = 100;
    const scene = arrived(10, () => seed++);
    const { game, player, controls, steps } = scene;
    const grid = game.grid;
    const fresh = [...grid.dust];
    play(scene);
    controls.select('spray');
    expect(game.round.phase).toBe('over');
    expect(game.record?.coverage).toBeGreaterThan(0);
    expect(game.record?.hoodTime).toBeGreaterThan(0);
    for (let round = 0; round < 20; round++) {
      steps(LEAVE_TIME * 60 + 30);
      player.confirm();
      // The next car is on its way at once.
      expect(game.round.phase).toBe('arriving');
      expect(game.grid).toBe(grid);
      const expected = createScene({} as HTMLCanvasElement, { seed: 100 + round, dirtiness: 0.6 }).grid;
      for (const field of ['dust', 'bugs', 'rubber', 'smear', 'fluid', 'soak', 'strokeX', 'strokeY'] as const) {
        expect(grid[field]).toEqual(expected[field]);
      }
      expect(grid.startDirt).toBe(expected.startDirt);
      expect(grid.dust).not.toEqual(fresh);
      expect(game.activeTool).toBe('spray');
      expect(game.tools).toMatchObject({ action: null, aim: null, wetness: 0, grime: 0, speed: 0 });
      steps((ARRIVE_TIME + 10) * 60 + 2);
    }
  });

  it('records the sight zone and the rest of the glass by themselves', () => {
    const scene = arrived(10);
    play(scene);
    const { zoneCoverage, restCoverage, coverage } = scene.game.record!;
    for (const share of [zoneCoverage, restCoverage]) expect(share >= 0 && share <= 1).toBe(true);
    // The stroke went across below the driver's eyes: it took dirt from around the zone.
    expect(restCoverage).toBeGreaterThan(zoneCoverage);
    expect(coverage).toBeGreaterThan(0);
  });

  it('lifts the view and the hands of a player on the hood with the car', () => {
    const scene = arrived(10);
    const { game, player, steps } = scene;
    game.resize(size);
    player.tap();
    /** The hands' view of the car's coordinates: the same however high the car stands. */
    const view = () => {
      game.render(1);
      return [...(seen.apply.mock.lastCall![1] as Matrix4).elements];
    };
    steps(3 * 60);
    const up = view();
    // Down again before the crew is done.
    steps(Math.round(6.8 * 60));
    const down = view();
    up.forEach((v, i) => expect(v).toBeCloseTo(down[i]!, 1.6));
  });

  it('comes out the same twice, from the same settings and inputs', () => {
    const run = () => {
      const scene = arrived(10);
      play(scene);
      return { record: scene.game.record, smear: [...scene.game.grid.smear], fluid: [...scene.game.grid.fluid], dust: [...scene.game.grid.dust] };
    };
    const first = run();
    expect(run()).toEqual(first);
    // And again in the same scene: with the seed fixed, the second stop is the first one.
    const scene = arrived(10);
    play(scene);
    scene.steps(LEAVE_TIME * 60 + 30);
    scene.player.confirm();
    scene.steps(ARRIVE_TIME * 60 + 1);
    play(scene);
    expect({ record: scene.game.record, smear: [...scene.game.grid.smear], fluid: [...scene.game.grid.fluid], dust: [...scene.game.grid.dust] }).toEqual(first);
  });
});

describe('watching the replay', () => {
  it('is refused while the results are new, and shows it in full after that', () => {
    const made = { ui: null as unknown as { watch(): void; watching(): boolean } };
    seen.results = (results) => {
      made.ui = results as typeof made.ui;
    };
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 }, {} as HTMLElement, { stop: 10 });
    game.begin(7, 'normal');
    while (game.round.phase !== 'over') game.update(1 / 60);
    made.ui.watch();
    expect([game.round.t < CARD_GUARD, made.ui.watching()]).toEqual([true, false]);
    while (game.round.t < CARD_GUARD) game.update(1 / 60);
    made.ui.watch();
    expect(made.ui.watching()).toBe(true);
  });
});

describe('same again and next stop', () => {
  it('keeps the windscreen for one and takes a new one for the other', () => {
    const made = { ui: null as unknown as { next(): void; same(): void; before: { dust: Float32Array }; after: unknown } };
    let seed = 100;
    seen.results = (results) => {
      made.ui = results as typeof made.ui;
    };
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 }, {} as HTMLElement, { stop: 10, nextSeed: () => seed++ });
    const steps = (n: number) => {
      for (let i = 0; i < n; i++) game.update(1 / 60);
    };
    const toResults = () => {
      // The buttons have started the round already; only the first needs it.
      if (game.round.phase === 'ready') game.begin(game.seed, 'normal');
      steps((ARRIVE_TIME + 10 + LEAVE_TIME) * 60 + 40);
      expect(game.round.phase).toBe('over');
    };
    const first = [...game.grid.dust];
    toResults();
    // The results have their own copy of the glass as it was left: a replay draws on the real one.
    expect(made.ui.after).not.toBe(game.grid);
    expect([...(made.ui.after as { dust: Float32Array }).dust]).toEqual([...game.grid.dust]);
    game.grid.set('dust', 0, 0);
    made.ui.same();
    expect(game.round.phase).toBe('arriving');
    expect([...game.grid.dust]).toEqual(first);
    expect([...made.ui.before.dust]).toEqual(first);
    toResults();
    made.ui.next();
    expect([...game.grid.dust]).not.toEqual(first);
    expect([...made.ui.before.dust]).toEqual([...game.grid.dust]);
    // Same again after that: the new one, not the first.
    const second = [...game.grid.dust];
    toResults();
    made.ui.same();
    expect([...game.grid.dust]).toEqual(second);
  });
});

describe('scene wiring of the screens', () => {
  const size = { width: 390, height: 844, aspect: 390 / 844, pixelRatio: 1 };

  it('takes nothing from a paused player and lets no stroke go on by itself', () => {
    const { game, player, controls, steps } = arrived();
    game.resize(size);
    player.tap();
    steps(70);
    controls.select('cloth');
    controls.press(1, { x: 140, y: 420 });
    steps(1);
    expect(game.tools.action).toBe('wipe');
    game.paused = true;
    const before = [...game.grid.dust];
    player.hopOff();
    player.confirm();
    game.paused = false;
    controls.move(1, { x: 260, y: 420 });
    steps(70);
    expect(game.tools.action).toBeNull();
    expect([...game.grid.dust]).toEqual(before);
    // Still on the hood: a new touch wipes.
    controls.press(2, { x: 140, y: 420 });
    steps(1);
    expect(game.tools.action).toBe('wipe');
  });

  it('leaves a stop for the empty box, and starts it again as it was or harder', () => {
    const { game, player, controls, steps } = arrived();
    game.resize(size);
    const fresh = [...game.grid.dust];
    player.tap();
    steps(70);
    controls.press(1, { x: 140, y: 420 });
    controls.move(1, { x: 260, y: 420 });
    steps(1);
    seen.play.mockClear();
    game.idle();
    // The crew, the wheels and a car still driving on are cleared away first.
    expect(seen.play.mock.calls[0]![1]).toMatchObject({ phase: 'over', t: RUN_ON });
    expect(game.round.phase).toBe('ready');
    expect([...game.grid.dust]).toEqual(fresh);
    game.begin(game.seed, 'normal');
    expect(game.round).toMatchObject({ phase: 'arriving', t: 0 });
    expect([...game.grid.dust]).toEqual(fresh);
    const bugs = () => game.grid.bugs.reduce((s, v) => s + v, 0);
    const normal = bugs();
    game.begin(game.seed, 'hard');
    expect(bugs()).toBeGreaterThan(1.5 * normal);
  });
});

describe('the tool at the start of a stop', () => {
  const size = { width: 390, height: 844, aspect: 390 / 844, pixelRatio: 1 };

  it('is the bottle for every stop, however it starts, and stays on jumping back on', () => {
    const { game, player, controls, steps } = arrived();
    game.resize(size);
    player.tap();
    steps(70);
    // The first tap on the glass sprays.
    controls.press(1, { x: 195, y: 420 });
    controls.lift(1);
    steps(1);
    expect(game.tools.action).toBe('spray');
    controls.select('cloth');
    player.hopOff();
    steps(70);
    player.tap();
    steps(70);
    expect(game.activeTool).toBe('cloth');
    for (const again of [() => game.begin(game.seed, 'normal'), () => game.begin(game.seed + 1, 'hard'), () => game.idle()]) {
      controls.select('cloth');
      again();
      expect(game.activeTool).toBe('spray');
    }
  });
});

describe('a stop of a race', () => {
  it('leaves what follows it to the race, by the button and by the key, and starts nothing again', () => {
    const made = { ui: null as unknown as { next(): void; same(): void } };
    seen.results = (results) => (made.ui = results as typeof made.ui);
    const onward = vi.fn();
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 }, {} as HTMLElement, { stop: 20, race: () => ({ title: '', last: false, onward }) });
    const player = seen.player as InputTarget;
    game.begin(7, 'normal');
    for (let i = 0; i < 60 * 45; i++) game.update(1 / 60);
    expect(game.round.phase).toBe('over');
    made.ui.same();
    expect([game.round.phase, onward.mock.calls.length]).toEqual(['over', 0]);
    made.ui.next();
    player.confirm();
    expect([game.round.phase, onward.mock.calls.length]).toEqual(['over', 2]);
    seen.results = () => {};
  });
});

describe('the hour of the light', () => {
  const make = (canvas = {}) => {
    seen.maps.length = 0;
    const game = createScene(canvas as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 });
    seen.lit.mockClear();
    seen.reflect.mockClear();
    return game;
  };
  const shown = () => [seen.reflect.mock.lastCall![0], seen.hands.environment];

  it('starts at dusk, and the same hour again does nothing', () => {
    const game = make();
    expect(seen.maps.map((m) => m.hours)).toEqual([20.5]);
    seen.renderer.shadowMap.needsUpdate = false;
    game.setTime(20.5);
    expect([seen.lit.mock.calls.length, seen.reflect.mock.calls.length, seen.renderer.shadowMap.needsUpdate]).toEqual([0, 0, false]);
  });

  it('gives car and hands the reflections of the hour, made once each, and redraws the shadows', () => {
    const game = make();
    const hours = [18, 1.5, 18, 20.5];
    for (const [i, hour] of hours.entries()) {
      seen.renderer.shadowMap.needsUpdate = false;
      game.setTime(hour);
      const map = seen.maps.find((m) => m.hours === hour);
      expect(shown()).toEqual([map, map]);
      expect(shown()[0]).toBe(map);
      expect(shown()[1]).toBe(map);
      expect([seen.lit.mock.calls.length, seen.renderer.shadowMap.needsUpdate]).toEqual([i + 1, true]);
    }
    expect(seen.maps.map((m) => m.hours)).toEqual([20.5, 18, 1.5]);
  });

  it('makes the reflections anew when a lost context is restored', () => {
    const canvas = new EventTarget();
    const game = make(canvas);
    game.setTime(18);
    const old = [...seen.maps];
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(old.every((m) => vi.mocked(m.dispose).mock.calls.length === 1)).toBe(true);
    expect(seen.maps.at(-1)!.hours).toBe(18);
    expect(shown()[0]).toBe(seen.maps.at(-1));
    expect(shown()[1]).toBe(seen.maps.at(-1));
  });
});

describe('the track', () => {
  it('is Me Lons at first; another one empties the box, keeps the hour, and the same one again does nothing', () => {
    const { game, steps } = arrived(3);
    seen.show.mockClear();
    game.setTrack('lons');
    expect([seen.show.mock.calls.length, game.round.phase]).toEqual([0, 'stopped']);
    seen.lit.mockClear();
    seen.renderer.shadowMap.needsUpdate = false;
    game.setTrack('spank');
    expect(seen.show.mock.calls.map(([track]) => track.id)).toEqual(['spank']);
    expect([game.round.phase, game.replay, seen.lit.mock.calls.length, seen.renderer.shadowMap.needsUpdate]).toEqual(['ready', null, 0, true]);
    // A replay ends with the track it was played on, and does not come back.
    game.setTrack('lons');
    game.begin(7, 'normal');
    steps(20 * 60);
    expect(game.round.phase).toBe('over');
    game.setTrack('spank');
    steps(5 * 60);
    expect([game.round.phase, game.replay]).toEqual(['ready', null]);
    game.setTrack('lons');
  });

  it('changes nothing if the other one cannot be built', () => {
    const { game } = arrived(3);
    seen.show.mockImplementationOnce(() => {
      throw new Error('no');
    });
    expect(() => game.setTrack('spank')).toThrow('no');
    expect(game.round.phase).toBe('stopped');
    seen.show.mockClear();
    // The one there is still Me Lons, and the other can be tried again.
    game.setTrack('lons');
    expect(seen.show).not.toHaveBeenCalled();
    game.setTrack('spank');
    expect(game.round.phase).toBe('ready');
    game.setTrack('lons');
  });
});

describe('a box on the left of the car', () => {
  it('turns a drag about for the plan, so that the view follows the finger', () => {
    const yaws = [false, true].map((mirrored) => {
      seen.mirrored = mirrored;
      const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 });
      expect(game.mirrored).toBe(mirrored);
      const before = game.yaw;
      (seen.player as InputTarget).drag(40, 0, 400);
      game.update(1 / 60);
      return game.yaw - before;
    });
    seen.mirrored = false;
    expect(yaws[0]).not.toBe(0);
    expect(yaws[1]).toBeCloseTo(-yaws[0]!);
  });

  it('tells the hands where the view really points', () => {
    seen.mirrored = true;
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 });
    (seen.player as InputTarget).drag(40, 0, 400);
    game.update(1 / 60);
    seen.mirrored = false;
    expect(game.yaw).not.toBe(0);
    expect(seen.update.mock.lastCall![2]).toBeCloseTo(-game.yaw);
  });

  it('lights the box and its reflections anew when the other track has it on the other side', () => {
    seen.mirrored = false;
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 });
    seen.lit.mockClear();
    seen.maps.length = 0;
    seen.show.mockImplementationOnce(() => (seen.mirrored = true));
    game.setTrack('spank');
    expect(seen.lit.mock.lastCall![4]).toBe(-1);
    // The same hour, but the lamps are on the other side.
    expect(seen.maps.map((m) => [m.hours, m.side])).toEqual([[20.5, -1]]);
    seen.show.mockImplementationOnce(() => (seen.mirrored = false));
    game.setTrack('lons');
    expect(seen.lit.mock.lastCall![4]).toBe(1);
    expect(seen.maps).toHaveLength(1);
  });
});

describe('a track with lights of its own', () => {
  it('is lit by them, and the next one at the same hour by those of all tracks again', () => {
    const [, , dusk] = trackOf('loosail').hours!;
    const lit = () => (seen.lit.mock.lastCall as LightingParams[])[0]!;
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 });
    game.setTime(dusk!.time);
    seen.lit.mockClear();
    seen.maps.length = 0;
    game.setTrack('loosail');
    expect(lit()).toEqual(dusk);
    game.setTrack('lons');
    expect(lit()).toEqual(lightingFor(dusk!.time));
    expect(seen.maps).toHaveLength(1);
  });
});

describe('the same finger on either side', () => {
  it('touches the very same place of the glass, however the head sways', () => {
    const [usual, left] = [false, true].map((mirrored) => {
      seen.mirrored = mirrored;
      const { game, player, controls, steps } = arrived();
      game.resize({ width: 390, height: 844, aspect: 390 / 844, pixelRatio: 1 });
      player.tap();
      steps(70);
      return [0, 1, 2, 3].map(() => {
        steps(37);
        controls.press(1, { x: 140, y: 420 });
        steps(1);
        controls.move(1, { x: 250, y: 430 });
        steps(1);
        const { aim } = game.tools;
        const at = aim && { x: aim.x, y: aim.y };
        controls.lift(1, false);
        return at;
      });
    });
    seen.mirrored = false;
    expect(usual!.every((at) => at !== null)).toBe(true);
    expect(left).toEqual(usual);
  });
});

describe('the length of a stop', () => {
  const car = () => ({ group: new Group(), lampMaterial: new MeshStandardMaterial(), windscreen: new Mesh(new BufferGeometry(), new MeshStandardMaterial()), wheels: { mesh: new Object3D() }, reflect: seen.reflect }) as never;
  const classes = [{ shape: GT3, build: car }, { shape: LMP2, build: car }];
  /** The length of the stop that car and crew are shown, once one has begun. */
  const length = (game: ReturnType<typeof createScene>) => {
    game.begin(7, 'normal');
    game.update(1 / 60);
    return seen.play.mock.lastCall![1].stop as number;
  };

  it('is that of the class there is when the stop begins, also after a change of class', () => {
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 }, undefined, { classes });
    try {
      expect(length(game)).toBe(30);
      game.setClass('gt3');
      expect(length(game)).toBe(32.5);
      game.setClass('lmp2');
      expect(length(game)).toBe(30);
    } finally {
      useShape(LMP2);
    }
  });

  it('is what the address says, for every class', () => {
    const game = createScene({} as HTMLCanvasElement, { seed: 7, dirtiness: 0.6 }, undefined, { classes, stop: 45 });
    try {
      game.setClass('gt3');
      expect(length(game)).toBe(45);
    } finally {
      useShape(LMP2);
    }
  });
});
