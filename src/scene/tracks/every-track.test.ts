import { Texture, Vector3 } from 'three';
import type { Group } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hoodPoseFor } from '../../camera/controller.ts';
import { jumpPose } from '../../camera/jump.ts';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, standingPose } from '../../camera/pose.ts';
import { CAMERAS } from '../../replay/angles.ts';
import { ARRIVE_TIME, LEAVE_TIME } from '../../round/phase.ts';
import { stopPlan } from '../../round/stop-plan.ts';
import { driveOn } from '../../round/way.ts';
import { riseOf } from '../../track/lane.ts';
import { BUILT } from '../../track/list.ts';
import { CONTROL_OUT, WATCHERS, carrierKeys, controlKeys, fuelKeys, gunnerKeys } from '../crew-plan.ts';
import { carPlace, newPlace } from '../drive.ts';
import { buildPit } from '../pit.ts';
import { glassCenter, glassOutline } from '../windscreen.ts';
import { closed, facesOf, pointsIn } from './faces.ts';
import { trackOf } from './index.ts';

// Drawn on canvases, which do not exist here.
vi.mock('../pit/signs.ts', async (original) => ({ ...(await original<typeof import('../pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./lons/ground.ts', async (original) => ({ ...(await original<typeof import('./lons/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./spank/ground.ts', async (original) => ({ ...(await original<typeof import('./spank/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./neubuerger/ground.ts', async (original) => ({ ...(await original<typeof import('./neubuerger/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./nightona/ground.ts', async (original) => ({ ...(await original<typeof import('./nightona/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./loosail/ground.ts', async (original) => ({ ...(await original<typeof import('./loosail/ground.ts')>()), createLaneTexture: () => new Texture() }));

const SIZES = [[390, 844], [844, 390]] as const;

// Me Lons has these checks among its own.
describe.each(BUILT.filter((id) => id !== 'lons'))('%s', (id) => {
  const track = trackOf(id);
  const rise = riseOf(track.lane);
  const up = (z: number) => rise?.height(z) ?? 0;
  let pit: Group;
  let faces: Vector3[][];
  beforeAll(() => {
    driveOn(track.lane);
    pit = buildPit(track).group;
    ({ faces } = facesOf(pit));
  });
  afterAll(() => driveOn(trackOf('lons').lane));
  const solid = (low: Vector3, high: Vector3) => pointsIn(faces, low, high);

  it('stays below 30,000 triangles that the player sees', () => {
    expect(faces.length).toBeLessThan(30000);
  });

  it('keeps everything that stands there clear of the car on its way in and out', () => {
    const things = solid(new Vector3(-7.5, -2.4, -45), new Vector3(3, 4.5, 50)).filter((v) => v.y > up(v.z) + 0.07 && v.y < up(v.z) + 1.6);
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
    // Over the flat desert there is only sky higher up.
    for (const tilt of [-0.02, -0.004, 0.012, ...(id === 'loosail' ? [] : [0.05])]) {
      for (const [x, z] of [[-0.4, -4.5], [1.9, -0.9]] as const) expect(closed(new Vector3(x, 1.7, z), tilt, seen), `player, ${tilt}`).toEqual([]);
      for (const { id: camera, from } of CAMERAS.filter(({ subject }) => subject === 'car')) expect(closed(new Vector3(...from), tilt, all), `${camera}, ${tilt}`).toEqual([]);
    }
  });
});
