import { Matrix4, Mesh, SkinnedMesh, Texture, Vector3 } from 'three';
import { MeshStandardMaterial } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { standingPose } from '../camera/pose.ts';
import { hoodPoseFor } from '../camera/controller.ts';
import { jumpPose } from '../camera/jump.ts';
import { STEP } from '../engine/loop.ts';
import { Round } from '../round/round.ts';
import { HOP_OFF, JUMP } from '../replay/recording.ts';
import { createPlayer } from '../replay/player.ts';
import { STOPS } from '../replay/stops.ts';
import type { Script } from '../replay/stops.ts';
import type { Recording } from '../replay/recording.ts';
import { SPRAY_RADIUS } from '../tools/values.ts';
import type { RoundMoment } from '../round/phase.ts';
import { carShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { buildCurrentCar } from './current-car.ts';
import type { Car } from './car.ts';
import { createCleaner } from './cleaner.ts';
import type { Cleaner } from './cleaner.ts';
import { PLACE, cleanerMoves, newFigure, settle } from './cleaner-moves.ts';
import type { CleanerMoves } from './cleaner-moves.ts';
import { KNEE_PAD, aimBottle, bottleFrame, handOnBottle, handOnCloth, hoodTop, kneel, newBottle, newHand, newTrunk, reachFor, setHand } from './cleaner-pose.ts';
import { calm, hectic, recordStop } from './cleaner-stops.ts';
import type { Hands } from './cleaner-stops.ts';
import { KNEEL, STAND, cleanerTrack } from './cleaner-track.ts';
import { BODY_BONES, CHANNELS, CHEST, FINGERS, FOOT, FOREARM, HEAD, JOINT, PALM, PELVIS, SHIN, THIGH, TIPS, TOES, UPPER_ARM, poseBody } from './crew-body.ts';
import { BOARD, FIGURES, SIGN } from './crew.ts';
import { newSurface, surfaceAt } from './glass-surface.ts';
import { buildPit } from './pit.ts';
import { lons } from './tracks/lons/index.ts';
import type { PitScene } from './pit.ts';
import { GLASS_UV_SIZE, glassCenter, glassOutline, isOnVisibleGlass } from './windscreen.ts';
import { createPlay } from './play.ts';
import type { Play } from './play.ts';

// Drawn on a canvas, which does not exist here.
vi.mock('./hand-textures.ts', () => ({ clothTextures: () => ({}), gloveTextures: () => ({}) }));
vi.mock('./textures.ts', async (original) => ({
  ...(await original<typeof import('./textures.ts')>()),
  createLiveryTexture: () => new Texture(),
  createRoughnessTexture: () => new Texture(),
}));
vi.mock('./pit/signs.ts', async (original) => ({ ...(await original<typeof import('./pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./crew-kit.ts', async (original) => ({ ...(await original<typeof import('./crew-kit.ts')>()), createCrewSheet: () => ({}) }));
vi.mock('./tracks/lons/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/lons/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./tracks/spank/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/spank/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./tracks/neubuerger/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/neubuerger/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./tracks/nightona/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/nightona/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./tracks/loosail/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/loosail/ground.ts')>()), createLaneTexture: () => new Texture() }));

type V = [number, number, number];
const apart = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const GRIP = JOINT.wrist - JOINT.palm;

/**
 * A larger glass is a longer way for the hands, in the same time: by so much more they may hurry, or be late, but by a
 * tenth at the most. The speed of the arm is the same in every class. The GT3, the taller car, has a glass a quarter
 * wider (1.41 m at half height, the LMP2's 1.13 m) on a hood 23 cm higher, and is given that quarter.
 */
const FURTHER = (): number => carShape().id === 'gt3' ? 1.25 : Math.min(1.1, Math.max(carShape().glass.radius / LMP2.glass.radius, carShape().glass.length / LMP2.glass.length));
/** To play a stop takes most of the time here: each only once. */
const kept = new Map<string, Recording>();
function played(script: Script, hands: Hands) {
  const key = JSON.stringify(script) + hands.name;
  if (!kept.has(key)) kept.set(key, recordStop(script, hands)!);
  const recording = kept.get(key)!;
  return { recording, moves: cleanerMoves(cleanerTrack(recording)) };
}
const newBones = () => Array.from({ length: BODY_BONES }, () => new Array<number>(16).fill(0));

/** Bones alone, without a mesh: whatever the figure does at a step. */
function skeleton(moves: CleanerMoves) {
  const figure = newFigure();
  const bones = newBones();
  const at = (b: number): V => [bones[b]![12]!, bones[b]![13]!, bones[b]![14]!];
  return {
    figure,
    bones,
    at,
    palm: (s: 0 | 1): V => {
      const w = bones[PALM + s]!;
      return [w[12]! - w[4]! * GRIP, w[13]! - w[5]! * GRIP, w[14]! - w[6]! * GRIP];
    },
    show(step: number) {
      moves.poseAt(step, figure);
      poseBody(bones, 0, figure.channels, figure.x, figure.z, figure.yaw, 1);
      settle(figure, bones);
      for (const b of bones) b[13] = b[13]! + figure.floor;
    },
  };
}

/** Two minutes are covered by the others. */
const KINDS = Object.entries(STOPS).filter(([name]) => name !== 'long');
const spot = newSurface();


describe('the moves that are kept', () => {
  it('are worked out anew for the other side, though the stop is the same', () => {
    const cleaner = createCleaner(new MeshStandardMaterial());
    const { recording } = played(STOPS.usual!, calm);
    const kept = (mirrored?: boolean) => {
      cleaner.prepare(recording, mirrored);
      return cleaner.moves;
    };
    const usual = kept(false);
    expect(kept(false)).toBe(usual);
    const left = kept(true);
    expect(left).not.toBe(usual);
    // Left as it is when a step only asks for the stop.
    expect(kept()).toBe(left);
    expect(kept(false)).not.toBe(left);
  });
});

describe('the cleaner on the hood', () => {
  it('reaches the whole glass with both hands, knees on the hood', () => {
    const p = new Float64Array(CHANNELS);
    const trunk = newTrunk();
    const bones = newBones();
    const hand = newHand();
    const bottle = newBottle();
    const frame = new Float64Array(12);
    for (let x = 60; x <= 820; x += 40) for (let y = 40; y <= 500; y += 40) for (const spray of [0, 1]) {
      if (!isOnVisibleGlass(x / (GLASS_UV_SIZE.u * 1000), y / (GLASS_UV_SIZE.v * 1000))) continue;
      reachFor({ x, y }, spray, trunk);
      const floor = kneel(p, trunk);
      if (spray) {
        aimBottle({ x, y }, bottle);
        bottleFrame(bottle, frame);
        handOnBottle(frame, hand);
      } else handOnCloth({ x, y }, 0, hand);
      setHand(p, spray ? 0 : 1, hand, floor, spray ? 0.85 : 0.2);
      poseBody(bones, 0, p, 0, 0, 0, 1);
      const w = bones[PALM + (spray ? 0 : 1)]!;
      const far = Math.hypot(w[12]! - w[4]! * GRIP - hand.x, w[13]! - w[5]! * GRIP + floor - hand.y, w[14]! - w[6]! * GRIP - hand.z);
      expect(far, `${spray ? 'spray' : 'wipe'} at ${x}, ${y}`).toBeLessThan(0.02);
      for (const s of [0, 1]) {
        const k = bones[SHIN + s]!;
        expect(Math.abs(k[13]! + floor - hoodTop(k[12]!, k[14]!) - KNEE_PAD), `knee at ${x}, ${y}`).toBeLessThan(0.006);
      }
    }
  });

  it('has the cloth where the player wiped, and the bottle pointing where he sprayed', { timeout: 40000 }, () => {
    for (const [hands, level, usual, most] of [[calm, 'normal', 0.004, 0.04], [hectic, 'hard', 0.035, 0.4]] as const) for (const [name, script] of KINDS) {
      if (name === 'never') continue;
      const { recording, moves } = played({ ...script, level }, hands);
      const s = skeleton(moves);
      const aim = { x: 0, y: 0 };
      let [sum, count, near] = [0, 0, 0];
      for (let i = 1; i <= recording.steps; i++) {
        const action = recording.action(i - 1);
        if (!action || !recording.aim(i - 1, aim)) continue;
        s.show(i);
        const { now, nozzle, bottle } = s.figure;
        // The first strokes and the last may fall into the end of a jump.
        if (now.way < KNEEL - 0.001 || now[action === 'wipe' ? 'cloth' : 'bottle'] < 0.999) continue;
        if (action === 'wipe') {
          surfaceAt(aim.x, aim.y, 43, spot);
          const miss = apart(s.palm(1), [spot.px, spot.py, spot.pz]);
          sum += miss;
          count++;
          if (miss < 0.06) near++;
          expect(miss, `${name} ${level} wipe at ${i}`).toBeLessThan(most * FURTHER());
        } else {
          surfaceAt(now.wetX, now.wetY, 0, spot);
          const [dx, dy, dz] = [spot.px - nozzle.x, spot.py - nozzle.y, spot.pz - nozzle.z];
          const far = Math.hypot(dx, dy, dz);
          const off = Math.acos(Math.min(1, (dx * bottle[3]! + dy * bottle[4]! + dz * bottle[5]!) / far));
          expect(Math.tan(off) * far, `${name} ${level} squirt at ${i}`).toBeLessThan(SPRAY_RADIUS / 1000);
          expect(far).toBeGreaterThan(0.18);
          expect(far).toBeLessThan(0.36);
        }
      }
      if (!count) continue;
      // Strokes as hectic as these leave the kneeler further behind on the wide glass of the GT3: a tenth more on the mean,
      // and three in four near where the others have four in five. In calm strokes it is as close as in any class.
      const behind = carShape().id === 'gt3' && hands === hectic;
      expect(sum / count, `${name} ${level}`).toBeLessThan(usual * FURTHER() * (behind ? 1.15 : 1));
      expect(near / count, `${name} ${level}`).toBeGreaterThan(behind ? 0.75 : 0.8);
    }
  });

  it('pulls the lever with every squirt', () => {
    const { recording, moves } = played(STOPS.usual!, calm);
    const figure = newFigure();
    let squirts = 0;
    let last = 99;
    for (let i = 1; i <= recording.steps; i++) {
      const { squirt } = moves.poseAt(i, figure);
      if (squirt < last) {
        squirts++;
        expect(moves.poseAt(i + 3, figure).pull).toBeGreaterThan(0.9);
        expect(moves.poseAt(i - 12, figure).pull).toBeLessThan(0.1);
      }
      last = squirt;
    }
    expect(squirts).toBeGreaterThan(6);
  });

  it('moves no faster than a person, calm or hectic, in every kind of stop', { timeout: 40000 }, () => {
    const PARTS = new Map([[HEAD, 3.2], [CHEST, 2.2], [PELVIS, 1.6], [SHIN, 2.2], [SHIN + 1, 2.2], [FOOT, 2.2], [FOOT + 1, 2.2], [FOREARM, 8], [FOREARM + 1, 8]]);
    const LEAP = new Map([[SHIN, 12.5], [SHIN + 1, 12.5], [FOREARM, 12.5], [FOREARM + 1, 12.5]]);
    for (const [hands, level] of [[calm, 'normal'], [hectic, 'hard']] as const) for (const [name, script] of KINDS) {
      const { moves } = played({ ...script, level }, hands);
      const s = skeleton(moves);
      const before = new Map<number, V>();
      const check = (part: number, p: V, most: number, i: number) => {
        const from = before.get(part);
        if (from) expect(apart(p, from) * 60, `${name} ${level} part ${part} at ${i}`).toBeLessThan(most);
        before.set(part, p);
      };
      for (let i = 1; i <= moves.track.steps; i++) {
        s.show(i);
        // A leap is quicker than any work.
        const aboard = s.figure.now.way > KNEEL - 0.001;
        for (const [b, most] of PARTS) check(b, s.at(b), (aboard ? most : LEAP.get(b) ?? 9.5) * FURTHER(), i);
        for (const side of [0, 1] as const) check(100 + side, s.palm(side), (aboard ? 7.5 : 10) * FURTHER(), i);
      }
    }
  });

  it('kneels on the hood, neither in it nor above it, and lifts one knee at a time', { timeout: 20000 }, () => {
    for (const hands of [calm, hectic]) {
      const { moves } = played(STOPS.usual!, hands);
      const s = skeleton(moves);
      let shifts = 0;
      for (let i = 1; i < moves.track.steps; i++) {
        s.show(i);
        const { now } = s.figure;
        if (now.way < KNEEL - 0.001) continue;
        expect(Math.min(now.liftL, now.liftR)).toBe(0);
        if (Math.max(now.liftL, now.liftR) > 0.021) shifts++;
        for (const side of [0, 1]) {
          const [x, y, z] = s.at(SHIN + side);
          const gap = y - hoodTop(x, z) - KNEE_PAD;
          expect(gap, `knee ${side} at ${i}`).toBeGreaterThan(-0.004);
          expect(gap, `knee ${side} at ${i}`).toBeLessThan(0.03);
          const toes = s.at(TOES + side);
          expect(toes[1] - hoodTop(toes[0], toes[2]), `toes ${side} at ${i}`).toBeGreaterThan(-0.01);
          expect(toes[1] - hoodTop(toes[0], toes[2]), `toes ${side} at ${i}`).toBeLessThan(0.08);
        }
      }
      expect(shifts).toBeGreaterThan(5);
    }
  });

  it('bends its knees the right way and stretches nothing', () => {
    const { moves } = played({ ...STOPS.onAndOff!, level: 'hard' }, hectic);
    const s = skeleton(moves);
    for (let i = 1; i < moves.track.steps; i++) {
      s.show(i);
      for (const side of [0, 1]) {
        expect(apart(s.at(UPPER_ARM + side), s.at(FOREARM + side))).toBeCloseTo(JOINT.shoulder[1] - JOINT.elbow, 2);
        expect(apart(s.at(THIGH + side), s.at(SHIN + side))).toBeCloseTo(JOINT.hip - JOINT.knee, 2);
        // The knee lies ahead of the line from hip to ankle, as he faces.
        const [hip, knee, ankle] = [s.at(THIGH + side), s.at(SHIN + side), s.at(FOOT + side)];
        const [sin, cos] = [Math.sin(s.figure.yaw), Math.cos(s.figure.yaw)];
        const u = (hip[1] - knee[1]) / Math.max(0.05, hip[1] - ankle[1]);
        const ahead = (knee[0] - hip[0] - (ankle[0] - hip[0]) * u) * sin + (knee[2] - hip[2] - (ankle[2] - hip[2]) * u) * cos;
        expect(ahead, `knee ${side} at ${i}`).toBeGreaterThan(-0.03);
      }
    }
  });
});

describe('the cleaner on his way', () => {
  it('waits beside the car, is on the hood soon after the jump and off it when the car goes, then steps back', { timeout: 40000 }, () => {
    for (const [name, script] of KINDS) {
      const { moves } = played(script, calm);
      const { track } = moves;
      const s = skeleton(moves);
      s.show(1);
      expect(Math.hypot(s.figure.x - PLACE.x, s.figure.z - PLACE.z)).toBeLessThan(0.01);
      if (name === 'never') expect(track.leapt).toBeGreaterThan(track.steps);
      else {
        s.show(track.leapt + 1.35 * 60);
        expect(s.figure.now.way, name).toBeCloseTo(KNEEL, 3);
      }
      for (let i = track.left + 60; i < track.steps; i += 5) {
        s.show(i);
        expect(s.figure.now.way, name).toBeCloseTo(STAND, 3);
      }
      expect(s.figure.x).toBeGreaterThan(PLACE.x + 0.3);
      expect(Math.sin(s.figure.yaw)).toBeLessThan(-0.8);
    }
  });

  it('goes up to the car in two steps and hops on low, his head about where the eyes of the player were', { timeout: 40000 }, () => {
    const pose = { outline: glassOutline(), center: glassCenter() };
    for (const name of ['usual', 'onAndOff', 'stumbleLate', 'late']) {
      const script = STOPS[name];
      if (!script) continue;
      const { recording, moves } = played(script, calm);
      const s = skeleton(moves);
      s.show(1);
      const standing = s.at(HEAD)[1];
      const round = new Round(recording.settings, () => ({ coverage: 0, quality: 0, zoneCoverage: 0, restCoverage: 0 }));
      round.start();
      let legs = 0;
      for (let i = 0; i < recording.steps; i++) {
        const events = recording.events(i);
        if (events & JUMP) round.jump();
        if (events & HOP_OFF) round.hopOff();
        round.step(STEP);
        const { stance } = round;
        if (stance.at !== 'jumping') continue;
        legs++;
        s.show(i + 1);
        const [x, y, z] = s.at(HEAD);
        const what = `${name} at ${i}`;
        // The hop onto the hood of the GT3, 23 cm higher, goes higher too.
        expect(y + s.figure.lift, what).toBeLessThan(standing + (carShape().id === 'gt3' ? 0.42 : 0.35));
        // On an upright phone the player stands a little further away.
        const ends = [standingPose(1), hoodPoseFor(pose, 390 / 844)] as const;
        const { position } = stance.to === 'hood' ? jumpPose(ends[0], ends[1], stance.progress) : jumpPose(ends[1], ends[0], stance.progress);
        // The player steps far back from the taller glass of the GT3 to have it all in view, up to 1.8 m from it (the
        // LMP2: 1 m). Nobody wipes from there: the kneeler stays within reach of it, and so up to 80 cm ahead of those eyes.
        expect(Math.hypot(x - position.x, z - position.z), what).toBeLessThan(carShape().id === 'gt3' ? 0.85 : 0.6);
      }
      expect(legs).toBeGreaterThan(30);
    }
  });

  it('stumbles towards the car, catches himself, and does nothing like that otherwise', () => {
    const at = (script: Script) => {
      const { moves } = played(script, calm);
      const s = skeleton(moves);
      const from = moves.track.stumbled < 0 ? 30 : moves.track.stumbled;
      let [low, far] = [9, 0];
      s.show(from);
      const start = s.at(HEAD);
      for (let i = from; i < from + 36; i++) {
        s.show(i);
        const head = s.at(HEAD);
        low = Math.min(low, head[1]);
        far = Math.max(far, Math.hypot(head[0] - start[0], head[2] - start[2]));
      }
      return { drop: start[1] - low, far };
    };
    for (const name of ['stumbleEarly', 'stumbleLate']) {
      const { drop, far } = at(STOPS[name]!);
      expect(drop, name).toBeGreaterThan(0.25);
      expect(far, name).toBeGreaterThan(0.4);
    }
    expect(at(STOPS.usual!).drop).toBeLessThan(0.02);
  });

  it('shows the same at a moment, whatever was shown before', () => {
    const { moves } = played(STOPS.onAndOff!, hectic);
    const [a, b] = [skeleton(moves), skeleton(moves)];
    const steps = [700, 60.5, 1500, 320.25, 1201, 2100];
    const first = steps.map((i) => (a.show(i), JSON.stringify(a.bones)));
    [...steps].reverse().forEach((i, k) => {
      b.show(i);
      expect(JSON.stringify(b.bones)).toBe(first[steps.length - 1 - k]);
    });
  });
});

/** Jumps early and late, and off again long before, while and after the board goes up. */
const BOARD_STOPS: Record<string, Script> = {
  quick: { jumps: [4.5], hops: [14, 30] },
  '20/5': { stop: 20, seed: 5, jumps: [4.5, 14], hops: [10, 23.5] },
  '20/5 late': { stop: 20, seed: 5, jumps: [5.3], hops: [26] },
  '30/1': { stop: 30, seed: 1, jumps: [5], hops: [29.3] },
  '32.5/7': { stop: 32.5, seed: 7, jumps: [4.3, 20], hops: [16, 36.2] },
  '27/2': { stop: 27, seed: 2, jumps: [6.5], hops: [30.6] },
  '45/13': { stop: 45, seed: 13, jumps: [4.7, 24, 40], hops: [18, 33] },
  onAndOff: STOPS.onAndOff!,
  stumbleEarly: STOPS.stumbleEarly!,
};

describe('the cleaner beside car and crew', () => {
  let car: Car;
  let pit: PitScene;
  let play: Play;
  let crew: SkinnedMesh;
  let cleaner: Cleaner;
  /** The same with the box on the left of the car. */
  let left: { play: Play; crew: SkinnedMesh; cleaner: Cleaner };
  beforeAll(() => {
    car = buildCurrentCar();
    pit = buildPit(lons);
    play = createPlay(car, pit);
    crew = pit.group.getObjectByName('crew') as SkinnedMesh;
    cleaner = createCleaner(crew.material as MeshStandardMaterial);
    const other = buildPit({ ...lons, mirrored: true });
    const people = other.group.getObjectByName('crew') as SkinnedMesh | undefined;
    const play2 = createPlay(buildCurrentCar(), other);
    const there = people ?? (other.group.getObjectByName('crew') as SkinnedMesh);
    left = { play: play2, crew: there, cleaner: createCleaner(there.material as MeshStandardMaterial) };
    left.cleaner.group.scale.x = -1;
  });

  /** Vertices that are drawn, as shown now, with the number of their bone. */
  function vertices(mesh: SkinnedMesh, every: number): [Vector3, number][] {
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index!;
    const { count } = mesh.geometry.drawRange;
    const seen = new Set<number>();
    for (let k = 0; k < Math.min(count, index.count); k++) seen.add(index.getX(k));
    return [...seen].filter((_, k) => k % every === 0).map((i) => {
      const v = new Vector3().fromBufferAttribute(position, i);
      mesh.applyBoneTransform(i, v);
      return [v, mesh.geometry.getAttribute('skinIndex').getX(i)];
    });
  }

  it('is not there while playing, and costs one draw call and about 6,000 triangles in the replay', () => {
    expect(cleaner.visible).toBe(false);
    expect(cleaner.group.visible).toBe(false);
    cleaner.visible = true;
    cleaner.pose(played(STOPS.usual!, calm).moves, 100);
    let drawn = 0;
    cleaner.group.traverseVisible((o) => {
      if (o instanceof Mesh) drawn++;
    });
    expect(drawn).toBe(1);
    const { drawRange, index } = cleaner.mesh.geometry;
    expect(drawRange.count / 3).toBeLessThan(6500);
    expect((index!.count - drawRange.count) / 3).toBeLessThan(1500);
    cleaner.visible = false;
  });

  it('follows a player, moves evenly between two steps, and is at once where a cut leads', () => {
    const { recording, moves } = played(STOPS.usual!, calm);
    const player = createPlayer(recording);
    const palm = () => cleaner.bones[PALM + 1]!.slice(12, 15).map((v) => v.toFixed(6)).join();
    const expected = (step: number) => (cleaner.pose(moves, step), palm());
    const shown = (alpha: number) => (cleaner.apply(alpha), palm());
    cleaner.prepare(recording);
    for (let i = 0; i < 720; i++) {
      player.step();
      cleaner.step(1 / 60, player);
    }
    expect(shown(0.5)).toBe(expected(719.5));
    expect(shown(1)).toBe(expected(720));
    player.seek(1500);
    cleaner.step(1 / 60, player);
    cleaner.cut();
    expect(shown(0.2)).toBe(expected(1500));
  });

  it('wipes with a hand that stays on this side of the glass, thumb and all', () => {
    const { moves } = played({ ...STOPS.onAndOff!, level: 'hard' }, calm);
    const q = newSurface();
    let [least, seen] = [9, 0];
    for (let step = Math.floor(moves.track.leapt); step < moves.track.steps; step += 15) {
      cleaner.pose(moves, step);
      const { now, lift } = cleaner.figure;
      if (now.way < KNEEL - 0.001 || now.cloth < 0.999 || now.hover > 0.001) continue;
      seen++;
      for (const [p, bone] of vertices(cleaner.mesh, 1)) {
        if (![PALM + 1, FINGERS + 1, TIPS + 1].includes(bone)) continue;
        // The place on the glass right under it.
        let [x, y] = [now.clothX, now.clothY];
        for (let n = 0; n < 6; n++) {
          surfaceAt(x, y, 0, q);
          const [dx, dy, dz] = [p.x - q.px, p.y - lift - q.py, p.z - q.pz];
          x += 1000 * (dx * (q.uy * q.nz - q.uz * q.ny) + dy * (q.uz * q.nx - q.ux * q.nz) + dz * (q.ux * q.ny - q.uy * q.nx));
          y += 1000 * (dx * q.ux + dy * q.uy + dz * q.uz);
        }
        surfaceAt(x, y, 0, q);
        least = Math.min(least, (p.x - q.px) * q.nx + (p.y - lift - q.py) * q.ny + (p.z - q.pz) * q.nz);
      }
    }
    expect(seen).toBeGreaterThan(5);
    expect(least).toBeGreaterThan(0.004);
  });

  it('puts nothing into the car: hood, glass, sides and roof', { timeout: 30000 }, () => {
    // The top of the car on a grid of 1.5 cm.
    const CELL = 0.015;
    const [w, h] = [140, 180];
    const top = new Float32Array(w * h).fill(-9);
    const cell = (x: number, z: number) => [Math.floor((x + 1.05) / CELL), Math.floor((z + 2.45) / CELL)] as const;
    const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
    const [a, b, c] = corners;
    for (const name of ['car-body', 'windscreen']) {
      const { geometry } = car.group.getObjectByName(name) as Mesh;
      const position = geometry.getAttribute('position');
      const { index } = geometry;
      for (let k = 0; k < (index ?? position).count; k += 3) {
        corners.forEach((v, n) => v.fromBufferAttribute(position, index ? index.getX(k + n) : k + n));
        const [i0, j0] = cell(Math.min(a.x, b.x, c.x), Math.min(a.z, b.z, c.z));
        const [i1, j1] = cell(Math.max(a.x, b.x, c.x), Math.max(a.z, b.z, c.z));
        const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        if (Math.abs(area) < 1e-9) continue;
        for (let j = Math.max(0, j0); j <= Math.min(h - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(w - 1, i1); i++) {
          const [x, z] = [(i + 0.5) * CELL - 1.05, (j + 0.5) * CELL - 2.45];
          const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
          const v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
          if (u >= 0 && v >= 0 && u + v <= 1) top[j * w + i] = Math.max(top[j * w + i]!, a.y + u * (b.y - a.y) + v * (c.y - a.y));
        }
      }
    }
    // Fingers press into the cloth and over the edge of the glass; in a rush a hand that is late cuts a corner, a few centimetres deep.
    const worst = new Map<string, [number, string]>();
    for (const hands of [calm, hectic]) {
      const { moves } = played({ ...STOPS.onAndOff!, level: 'hard' }, hands);
      for (let step = Math.floor(moves.track.leapt) - 20; step < moves.track.steps; step += 7) {
        cleaner.pose(moves, step);
        if (cleaner.figure.now.way <= STAND + 0.001) continue;
        for (const [p, bone] of vertices(cleaner.mesh, 3)) {
          const [i, j] = cell(p.x, p.z);
          if (i < 0 || j < 0 || i >= w || j >= h) continue;
          const y = top[j * w + i]!;
          // Beside the car, and under its flanks, is no matter of its top.
          if (y < 0 || p.y < y - 0.25) continue;
          const over = p.y - cleaner.figure.lift - y;
          const key = `${hands.name} bone ${bone}${cleaner.figure.now.way > KNEEL - 0.001 ? '' : ' on the way'}`;
          if (over < (worst.get(key)?.[0] ?? (hands === calm ? -0.022 : -0.04))) worst.set(key, [over, `at ${step}: ${p.toArray().map((n) => n.toFixed(2)).join(' ')}`]);
        }
      }
    }
    expect([...worst]).toEqual([]);
  });

  it('keeps clear of the crew and what they carry, and lets them pass', { timeout: 60000 }, () => {
    const moment: RoundMoment = { phase: 'arriving', t: 0, stop: 30 };
    for (const name of ['usual', 'short', 'onAndOff', 'stumbleLate', 'stumbleEarly']) {
      const { moves } = played(STOPS[name]!, calm);
      for (let step = 200; step < moves.track.steps; step += 6) {
        cleaner.pose(moves, step);
        const { way } = cleaner.figure.now;
        // On the hood and beside the car little changes from one moment to the next.
        if ((way > KNEEL - 0.001 || way < STAND + 0.001) && step % 60 !== 20) continue;
        play.step(1 / 60, moves.track.moment(step, moment));
        play.apply(1);
        const mine = vertices(cleaner.mesh, 9);
        const [low, high] = [new Vector3(9, 9, 9), new Vector3(-9, -9, -9)];
        for (const [p] of mine) (low.min(p), high.max(p));
        low.addScalar(-0.05);
        high.addScalar(0.05);
        for (const mesh of [crew, car.wheels.mesh]) for (const [q, bone] of vertices(mesh, 5)) {
          if (q.x < low.x || q.x > high.x || q.z < low.z || q.z > high.z || q.y < low.y || q.y > high.y) continue;
          let least = 9;
          let who = 0;
          let where = '';
          for (const [p, own] of mine) {
            const d = p.distanceToSquared(q);
            if (d < least) [least, who, where] = [d, own, p.toArray().map((n) => n.toFixed(2)).join(' ')];
          }
          expect(Math.sqrt(least), `${name}: bone ${who} and ${mesh === crew ? 'crew' : 'wheel'} ${bone} at ${step}, ${where}`).toBeGreaterThan(mesh === crew && bone < FIGURES * BODY_BONES ? 0.03 : 0.012);
        }
      }
    }
  });

  /**
   * The board is a thin plate without a vertex in its middle, and its pole a long tube: measured as what they are, as
   * they lie in the frame of its bone. How far the cleaner keeps from them on his way, and where it was least.
   */
  function besideBoard(script: Script, mirrored: boolean): { least: number; where: string } {
    const { recording } = played(script, calm);
    const box = mirrored ? left : { play, crew, cleaner };
    const moves = cleanerMoves(cleanerTrack(recording, mirrored));
    const player = createPlayer(recording);
    const toBoard = new Matrix4();
    const p = new Vector3();
    let [least, where] = [9, ''];
    while (player.step()) {
      box.play.step(STEP, player.moment);
      box.cleaner.pose(moves, player.index);
      const { way } = box.cleaner.figure.now;
      if (way > KNEEL - 0.001 || way < STAND + 0.001) continue;
      box.play.apply(1);
      box.crew.updateWorldMatrix(true, false);
      box.cleaner.group.updateWorldMatrix(true, true);
      toBoard.fromArray(box.crew.skeleton.bones[BOARD]!.matrixWorld.elements).premultiply(box.crew.matrixWorld).invert().multiply(box.cleaner.mesh.matrixWorld);
      for (const [v, bone] of vertices(box.cleaner.mesh, 2)) {
        p.copy(v).applyMatrix4(toBoard);
        const inside = (y0: number, y1: number, half: number) => Math.hypot(Math.max(0, Math.abs(p.x) - 0.007), Math.max(0, y0 - p.y, p.y - y1), Math.max(0, Math.abs(p.z - SIGN) - half));
        for (const [part, d] of [
          ['board', inside(-0.255, 0.13, 0.24)], ['arrow', inside(-0.71, -0.255, 0.2)],
          ['pole', Math.hypot(p.x, p.y, Math.max(0, -0.43 - p.z, p.z - 1.26)) - 0.021],
        ] as const) if (d < least) [least, where] = [d, `${part} and bone ${bone} at ${player.index}, way ${way.toFixed(2)}`];
      }
    }
    return { least, where };
  }

  it.each([false, true])('never touches the board of the car controller nor its pole, box on the left: %s', { timeout: 120_000 }, (mirrored) => {
    const close: string[] = [];
    for (const [name, script] of Object.entries(BOARD_STOPS)) {
      const { least, where } = besideBoard(script, mirrored);
      if (least < 0.03) close.push(`${name}: ${(least * 100).toFixed(1)} cm, ${where}`);
    }
    expect(close).toEqual([]);
  });
});
