import { Ray, Texture, Vector3 } from 'three';
import type { Group } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fovFor } from '../../../camera/controller.ts';
import { project } from '../../../camera/framing.ts';
import { standingPose } from '../../../camera/pose.ts';
import { around as aroundBend } from '../../../round/bends.ts';
import { driveOn, wayAt, wayPoint } from '../../../round/way.ts';
import { riseOf } from '../../../track/lane.ts';
import { LONS } from '../../../track/lons.ts';
import { SPANK, UPHILL } from '../../../track/spank.ts';
import { buildPit } from '../../pit.ts';
import { EDGE } from '../../pit/layout.ts';
import { facesOf } from '../faces.ts';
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
const rise = riseOf(SPANK)!;
const SIZES = [[390, 844], [844, 390]] as const;

describe('Spank-Old-Champs', () => {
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
