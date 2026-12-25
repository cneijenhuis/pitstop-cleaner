/*
 * A box on the left of the car. The stop is planned as ever, and what comes of the plan is mirrored on the way out.
 * That every point of crew and wheels, and every place of the car, is the mirror image of the usual one at the same
 * moment is what makes all that is checked for the usual side (no sliding, room between crew, car and player) hold on
 * the other too.
 */
import { Mesh, Scene, Texture, Vector3 } from 'three';
import type { BufferGeometry, Object3D, SkinnedMesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CameraRig } from '../camera/rig.ts';
import { glassCenter, glassOutline } from './windscreen.ts';
import { generate } from '../dirt/generate.ts';
import { createStage } from '../replay/stage.ts';
import { CAMERAS } from '../replay/angles.ts';
import { createRecorder } from '../replay/recording.ts';
import { Round } from '../round/round.ts';
import { STEP } from '../engine/loop.ts';
import { Tools } from '../tools/tools.ts';
import { buildCurrentCar } from './current-car.ts';
import { surfaceAt, newSurface } from './glass-surface.ts';
import { buildPit } from './pit.ts';
import { createPlay } from './play.ts';
import { trackOf } from './tracks/index.ts';
import type { RoundMoment } from '../round/phase.ts';

// Drawn on canvases, which do not exist here.
vi.mock('./pit/signs.ts', async (original) => ({ ...(await original<typeof import('./pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./tracks/lons/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/lons/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./crew-kit.ts', async (original) => ({ ...(await original<typeof import('./crew-kit.ts')>()), createCrewSheet: () => ({}) }));
vi.mock('./textures.ts', async (original) => ({
  ...(await original<typeof import('./textures.ts')>()),
  createLiveryTexture: () => new Texture(),
  createRoughnessTexture: () => new Texture(),
}));

const STOP = 12;

function world(mirrored: boolean) {
  const scene = new Scene();
  const pit = buildPit({ ...trackOf('lons'), mirrored });
  const car = buildCurrentCar();
  scene.add(pit.group, car.group);
  const play = createPlay(car, pit);
  return { scene, pit, car, play };
}

/** Places of a fair share of the points of a skinned mesh, as they are drawn. */
function drawn(mesh: SkinnedMesh): Vector3[] {
  const n = (mesh.geometry as BufferGeometry).getAttribute('position').count;
  return Array.from({ length: Math.floor(n / 37) }, (_, i) => mesh.getVertexPosition(i * 37, new Vector3()).applyMatrix4(mesh.matrixWorld));
}

const skinned = (root: Object3D, name: string) => root.getObjectByName(name) as SkinnedMesh;
const apart = (a: Vector3, b: Vector3) => Math.hypot(a.x + b.x, a.y - b.y, a.z - b.z);

describe('a box on the left of the car', () => {
  const usual = world(false);
  const left = world(true);

  it('has crew, wheels and car where the mirror has them, all through a stop', () => {
    const moments: RoundMoment[] = [];
    for (let t = 0; t < 4; t += 0.5) moments.push({ phase: 'arriving', t, stop: STOP });
    for (let t = 0; t < STOP + 4; t += 0.5) moments.push({ phase: 'stopped', t, stop: STOP });
    for (let t = 0; t < 4; t += 0.5) moments.push({ phase: 'leaving', t, stop: STOP });
    let worst = 0;
    for (const moment of moments) {
      for (const w of [usual, left]) {
        w.play.step(STEP, moment);
        w.play.apply(1);
        w.scene.updateMatrixWorld(true);
      }
      for (const name of ['crew', 'car-wheels']) {
        const [a, b] = [drawn(skinned(usual.scene, name)), drawn(skinned(left.scene, name))];
        for (let i = 0; i < a.length; i++) worst = Math.max(worst, apart(a[i]!, b[i]!));
      }
      const [a, b] = [usual.car.group, left.car.group];
      expect(b.visible).toBe(a.visible);
      expect([b.position.x, b.position.y, b.position.z, b.rotation.x, b.rotation.y]).toEqual([-a.position.x, a.position.y, a.position.z, a.rotation.x, -a.rotation.y].map((v) => expect.closeTo(v, 9)));
      // The car is itself, not its mirror image: the driver stays in his seat.
      expect(b.matrixWorld.determinant()).toBeGreaterThan(0);
    }
    expect(worst).toBeLessThan(1e-6);
  }, 60_000);

  it('lays its signs on backwards, so that they read in the mirror, and asks for the ground painted so', () => {
    const uv = (w: ReturnType<typeof world>) => Array.from((w.pit.group.getObjectByName('surroundings') as Mesh).geometry.getAttribute('uv').array);
    const [a, b] = [uv(usual), uv(left)];
    expect(b).toHaveLength(a.length);
    expect(b).not.toEqual(a);
    const asked: unknown[] = [];
    buildPit({ ...trackOf('lons'), mirrored: true, lanePicture: (mirrored) => (asked.push(mirrored), new Texture()) });
    expect(asked).toEqual([true]);
  }, 60_000);

  it('has its second fuel filler only there', () => {
    expect([usual.car.farPort.visible, left.car.farPort.visible]).toEqual([false, true]);
  });

  it('turns the faces of all that is mirrored the right way out, by the sign of its matrix', () => {
    for (const w of [usual, left]) {
      w.scene.updateMatrixWorld(true);
      const signs = new Set<number>();
      w.pit.group.traverse((o) => o instanceof Mesh && signs.add(Math.sign(o.matrixWorld.determinant())));
      expect([...signs]).toEqual([w === left ? -1 : 1]);
    }
  });

  it('puts the player in the mirrored place, looking the mirrored way', () => {
    const glass = { outline: glassOutline(), center: glassCenter() };
    const [a, b] = [new CameraRig(glass), new CameraRig(glass)];
    b.side = -1;
    for (const rig of [a, b]) {
      rig.setAspect(0.46);
      rig.apply(1);
      rig.camera.updateMatrixWorld();
    }
    expect(b.camera.position.x).toBeCloseTo(-a.camera.position.x);
    const [u, v] = [a.camera.getWorldDirection(new Vector3()), b.camera.getWorldDirection(new Vector3())];
    expect(apart(u, v)).toBeLessThan(1e-9);
  });

  it('keeps the replay\'s cleaner on the very places of the glass that were worked', () => {
    const recorder = createRecorder();
    const tools = new Tools(generate(3, 0.6));
    const round = new Round({ stop: STOP, dirtiness: 0.6, seed: 3 }, () => ({ coverage: 0, quality: 0, zoneCoverage: 0, restCoverage: 0 }));
    round.start();
    recorder.start(round.settings, generate(3, 0.6));
    let jumped = false;
    /** Well to one side of the middle, so that a mirrored place would be 0.4 m off. */
    const aim = { x: 220, y: 260 };
    for (let i = 0; round.phase !== 'over' && i < 3000; i++) {
      if (!jumped && round.phase === 'stopped') {
        recorder.jump();
        round.jump();
        jumped = true;
      }
      round.step(STEP);
      const at = round.stance.at === 'hood';
      const stroke = { x: aim.x + 40 * Math.sin(i / 20), y: aim.y };
      const input = { reset: false, squirts: [], wiping: at, aim: at ? stroke : null, strokes: [] };
      recorder.step(tools, input, at ? 'cloth' : null, round.phase, STEP);
    }
    const cameras: number[] = [];
    for (const w of [usual, left]) {
      const stage = createStage(w.scene, w.pit, w.play, generate(3, 0.6), () => 0);
      stage.start(recorder.recording!, 5);
      for (let i = 0; i < 3; i++) stage.step(STEP);
      const cloth = skinned(w.scene, 'cleaner');
      const group = cloth.parent!;
      expect(group.scale.x).toBe(w === left ? -1 : 1);
      // On until the cloth has been at work for a while.
      for (let i = 0; i < 60 * 8; i++) stage.step(STEP);
      stage.apply(1, 1, false);
      w.scene.updateMatrixWorld(true);
      cameras.push(stage.camera.position.x);
      // The sounds are placed by the plan, and change ears at the end.
      expect(stage.ear.x).toBeCloseTo(w === left ? -cameras[1]! : cameras[0]!);
      // The middle of the cloth's nine bones.
      const bone = cloth.skeleton.bones.length - 5;
      const middle = new Vector3().setFromMatrixPosition(cloth.skeleton.bones[bone]!.matrixWorld).applyMatrix4(cloth.matrixWorld);
      const on = newSurface();
      surfaceAt(aim.x, aim.y, 0, on);
      expect(Math.abs(middle.x - on.px)).toBeLessThan(0.1);
      expect(Math.abs(middle.z - on.pz)).toBeLessThan(0.1);
    }
    expect(cameras[1]).toBeCloseTo(-cameras[0]!);

    // Through several cuts: every camera is mirrored and looks the mirrored way, but the one in the car stays in its seat.
    const inside = new Set<boolean>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const [a, b] = [usual, left].map((w) => {
        const stage = createStage(w.scene, w.pit, w.play, generate(3, 0.6), () => 0);
        stage.start(recorder.recording!, seed);
        const shots: { angle: string; at: Vector3; to: Vector3 }[] = [];
        for (let i = 0; i < 60 * 30; i++) {
          stage.step(STEP);
          if (i < 3 || i % 30) continue;
          stage.apply(1, 1, false);
          shots.push({ angle: stage.show!.shot.angle, at: stage.camera.position.clone(), to: stage.camera.getWorldDirection(new Vector3()) });
        }
        return shots;
      });
      a!.forEach((u, i) => {
        const v = b![i]!;
        expect(v.angle).toBe(u.angle);
        const held = u.angle === 'screen';
        inside.add(held);
        expect(v.at.x, u.angle).toBeCloseTo(held ? u.at.x : -u.at.x, 6);
        // What is on the glass is not mirrored, so only those that look at the car are sure to look the mirrored way.
        if (CAMERAS.find((c) => c.id === u.angle)!.subject === 'car') expect(apart(u.to, v.to), u.angle).toBeLessThan(1e-6);
      });
    }
    expect([...inside].sort()).toEqual([false, true]);
  }, 120_000);
});
