import { Ray, Texture, Vector3 } from 'three';
import type { Group } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fovFor, hoodPoseFor } from '../../../camera/controller.ts';
import { project } from '../../../camera/framing.ts';
import { jumpPose } from '../../../camera/jump.ts';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, standingPose } from '../../../camera/pose.ts';
import { CAMERAS } from '../../../replay/angles.ts';
import { around as aroundBend } from '../../../round/bends.ts';
import { ARRIVE_TIME, LEAVE_TIME } from '../../../round/phase.ts';
import { stopPlan } from '../../../round/stop-plan.ts';
import { driveOn, wayAt, wayPoint } from '../../../round/way.ts';
import { riseOf } from '../../../track/lane.ts';
import { LONS } from '../../../track/lons.ts';
import { SPANK, UPHILL } from '../../../track/spank.ts';
import { CONTROL_OUT, WATCHERS, carrierKeys, controlKeys, fuelKeys, gunnerKeys } from '../../crew-plan.ts';
import { carPlace, newPlace } from '../../drive.ts';
import { buildPit } from '../../pit.ts';
import { EDGE } from '../../pit/layout.ts';
import { glassCenter, glassOutline } from '../../windscreen.ts';
import { closed, facesOf, pointsIn } from '../faces.ts';
import { spank } from './index.ts';
import { TOWER, TRACK } from './layout.ts';

// Drawn on canvases, which do not exist here.
vi.mock('../../pit/signs.ts', async (original) => ({ ...(await original<typeof import('../../pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./ground.ts', async (original) => ({ ...(await original<typeof import('./ground.ts')>()), createLaneTexture: () => new Texture() }));

let pit: Group;
let around: Vector3[];
let faces: Vector3[][];
beforeAll(() => {
  driveOn(SPANK);
  pit = buildPit(spank).group;
  ({ around, faces } = facesOf(pit));
});
afterAll(() => driveOn(LONS));
const solid = (low: Vector3, high: Vector3) => pointsIn(faces, low, high);
const rise = riseOf(SPANK)!;
const SIZES = [[390, 844], [844, 390]] as const;

describe('Spank-Old-Champs', () => {
  it('stays below 30,000 triangles that the player sees', () => {
    expect(faces.length).toBeLessThan(30000);
  });

  it.each(SIZES)('shows from left to right the garages, the stripe, the lane, the wall and the stand, and woods above, at %ix%i', (w, h) => {
    const pose = { ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h };
    const at = (x: number, y: number, z: number) => project(pose, { x, y: y + rise.height(z), z })!;
    const row = [at(4.5, 1, 60), at(EDGE.bandIn, 0, 60), at(EDGE.wall, 1, 60), at(-37, 5, 60)].map((p) => p.x);
    expect(row).toEqual([...row].sort((a, b) => a - b));
    expect(row[0]!).toBeGreaterThan(-1);
    expect(row[3]!).toBeLessThan(1.2);
    // The hills behind stand higher than the eye, all around.
    const high = (a: number) => around.some((v) => Math.abs(Math.atan2(v.z, v.x) - a) < 0.06 && Math.hypot(v.x, v.z) > 120 && v.y - 1.7 > 0.05 * Math.hypot(v.x, v.z));
    for (let a = -3; a < 3; a += 0.25) expect(high(a), a.toFixed(2)).toBe(true);
  });

  it('shows the control room of its tower above the gear when the player holds the phone upright', () => {
    const [w, h] = SIZES[0];
    const pose = { ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h };
    const room = project(pose, { x: TOWER.x - 6, y: 24 + rise.height(TOWER.z), z: TOWER.z })!;
    expect(room.x).toBeGreaterThan(-1);
    // Higher than the booms over the boxes, and not at the very edge.
    expect(room.y).toBeGreaterThan(0.4);
    expect(room.y).toBeLessThan(0.8);
    expect(around.some((v) => Math.hypot(v.x - TOWER.x, v.z - TOWER.z) < 8 && v.y > 24 + rise.height(TOWER.z))).toBe(true);
  });

  it('keeps everything that stands there clear of the car on its way in and out', () => {
    const things = solid(new Vector3(-7.5, -2.4, -45), new Vector3(3, 4.5, 50)).filter((v) => v.y > rise.height(v.z) + 0.07 && v.y < rise.height(v.z) + 1.6);
    expect(things.length).toBeGreaterThan(300);
    const place = newPlace();
    const plan = stopPlan(30);
    for (const [phase, end] of [['arriving', ARRIVE_TIME], ['leaving', LEAVE_TIME]] as const) {
      for (let t = 0; t <= end; t += 0.03) {
        const { x, z, yaw } = carPlace({ phase, t, stop: 30 }, plan, place);
        const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
        const hit = things.find((v) => Math.abs((v.x - x) * c - (v.z - z) * s) < CAR_HALF_WIDTH + 0.4 && Math.abs((v.x - x) * s + (v.z - z) * c) < CAR_HALF_LENGTH + 0.4);
        expect(hit, `${phase} ${t.toFixed(2)}`).toBeUndefined();
      }
    }
  });

  it.each(SIZES)('keeps clear of the player, standing and jumping, at %ix%i', (w, h) => {
    const from = standingPose(w / h);
    const to = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, w / h);
    for (let k = 0; k <= 10; k++) {
      const { x, y, z } = jumpPose(from, to, k / 10).position;
      const at = new Vector3(x, y, z);
      expect(solid(at.clone().subScalar(0.5), at.clone().addScalar(0.5)).filter((v) => v.distanceTo(at) < 0.5)).toEqual([]);
    }
  });

  it('leaves every place of the crew free', () => {
    const plan = stopPlan(30);
    const places = [
      ...WATCHERS.map(({ x, z }) => [x, z]),
      ...([0, 1] as const).flatMap((i) => [...gunnerKeys(i, plan), ...carrierKeys(i, plan)].map(({ x, z }) => [x, i ? -z : z])),
      ...[...controlKeys(plan), CONTROL_OUT].map(({ x, z }) => [x, z]),
      ...fuelKeys(plan).map(({ x, z }) => [-x, z]),
    ] as [number, number][];
    for (const [x, z] of places) {
      const near = solid(new Vector3(x - 0.35, 0.05, z - 0.35), new Vector3(x + 0.35, 1.8, z + 0.35)).filter((v) => Math.hypot(v.x - x, v.z - z) < 0.35);
      expect(near.length, `at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(0);
    }
  });

  it('closes the view all around for the player, and for the cameras of the replay', () => {
    const large = (all: Vector3[][]) => all.filter(([a, b, c]) => Math.max(a!.distanceTo(b!), b!.distanceTo(c!), c!.distanceTo(a!)) > 3);
    const [seen, all] = [large(faces), large([...faces, ...facesOf(pit, true).faces])];
    for (const up of [-0.02, -0.004, 0.012, 0.05]) {
      for (const [x, z] of [[-0.4, -4.5], [1.9, -0.9]] as const) expect(closed(new Vector3(x, 1.7, z), up, seen), `player, ${up}`).toEqual([]);
      for (const { id, from } of CAMERAS.filter(({ subject }) => subject === 'car')) expect(closed(new Vector3(...from), up, all), `${id}, ${up}`).toEqual([]);
    }
  });

  it('leaves the car its way down the hill, and has the track up the other one', () => {
    const hit = new Vector3();
    const way = wayPoint();
    const all = [...faces, ...facesOf(pit, true).faces];
    const first = (from: Vector3, to: Vector3, far: number) => {
      const ray = new Ray(from, to.normalize());
      let best = far;
      for (const [a, b, c] of all) if (ray.intersectTriangle(a!, b!, c!, false, hit)) best = Math.min(best, hit.distanceTo(from));
      return best < far ? best : null;
    };
    // It is never seen further on.
    for (let s = 44; s > -78; s -= 4) {
      wayAt(s, way);
      for (const side of [-1, 0, 1]) {
        const place = new Vector3(way.x + side * Math.cos(way.yaw), way.y + 0.7, way.z - side * Math.sin(way.yaw));
        const ahead = new Vector3(-Math.sin(way.yaw), Math.tan(way.climb), -Math.cos(way.yaw));
        expect(first(place, ahead, 4), `in the way at ${s}, ${side}`).toBeNull();
      }
    }
    // The track is there where only it is, all the way up, and no hill lies on it.
    for (let z = -92; z > -300; z -= 6) {
      const [x, at] = aroundBend(UPHILL, (TRACK.near + TRACK.far) / 2, z);
      const down = first(new Vector3(x, rise.height(z) + 8, at), new Vector3(0, -1, 0), 8.3);
      expect(down, `track at ${z}`).not.toBeNull();
      expect(down!, `covered at ${z}`).toBeGreaterThan(7.6);
    }
  });
});
