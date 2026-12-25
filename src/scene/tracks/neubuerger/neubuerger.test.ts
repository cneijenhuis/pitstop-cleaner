import { Ray, Texture, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fovFor } from '../../../camera/controller.ts';
import { project } from '../../../camera/framing.ts';
import { standingPose } from '../../../camera/pose.ts';
import { around as aroundBend } from '../../../round/bends.ts';
import { driveOn, wayAt, wayPoint } from '../../../round/way.ts';
import { riseOf } from '../../../track/lane.ts';
import { LONS } from '../../../track/lons.ts';
import { FIRST_TURN, LAST_TURN, NEUBUERGER } from '../../../track/neubuerger.ts';
import { buildPit } from '../../pit.ts';
import { EDGE } from '../../pit/layout.ts';
import { facesOf } from '../faces.ts';
import { neubuerger } from './index.ts';
import { BRIDGE, CASTLE, STAND, TOWERS, TRACK } from './layout.ts';

// Drawn on canvases, which do not exist here.
vi.mock('../../pit/signs.ts', async (original) => ({ ...(await original<typeof import('../../pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./ground.ts', async (original) => ({ ...(await original<typeof import('./ground.ts')>()), createLaneTexture: () => new Texture() }));

let all: Vector3[][];
beforeAll(() => {
  driveOn(NEUBUERGER);
  const pit = buildPit(neubuerger).group;
  all = [...facesOf(pit).faces, ...facesOf(pit, true).faces];
});
afterAll(() => driveOn(LONS));
const rise = riseOf(NEUBUERGER)!;

describe('the Neubürgerring', () => {
  it.each([[390, 844], [844, 390]] as const)('shows bays, tower, ruin, band and stand to who waits, and the bridge above the car and below our board, at %ix%i', (w, h) => {
    const pose = { ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h };
    const at = (x: number, y: number, z: number) => project(pose, { x, y, z })!;
    const row = [at(3.3, 6, 40), at(TOWERS.south.x - TOWERS.south.r, 15, TOWERS.south.z), at(CASTLE.x, CASTLE.y + 8, CASTLE.z), at(STAND.front, 16, STAND.to)].map((p) => p.x);
    expect(row).toEqual([...row].sort((a, b) => a - b));
    expect(row[0]!).toBeGreaterThan(-1);
    expect(row[3]!).toBeLessThan(1);
    expect(at(EDGE.bandIn, 0, 20).x).toBeLessThan(at(EDGE.wall, 0, 20).x);
    // The car is 1.1 m high; the board hangs from 3.42 m on.
    for (let z = 10; z < 44; z += 4) expect(at(-5, 5.7, BRIDGE).y).toBeGreaterThan(at(-5, 1.1, z).y);
    expect(at(-2.4, 7.7, BRIDGE).y).toBeLessThan(at(-2.4, 3.42, 4.9).y);
  });

  it('shows its round tower above the gear over the boxes when the player holds the phone upright', () => {
    const pose = { ...standingPose(390 / 844), fovY: fovFor(390 / 844), aspect: 390 / 844 };
    const { x, z, r } = TOWERS.south;
    const top = project(pose, { x: x - r, y: 23.5, z })!;
    expect(top.x).toBeGreaterThan(-1);
    // The booms end below 3.4 m, two boxes away.
    expect(top.y).toBeGreaterThan(project(pose, { x: -0.35, y: 3.4, z: 12.9 })!.y);
    expect(top.y).toBeLessThan(0.8);
    expect(all.some((face) => face.some((v) => Math.hypot(v.x - x, v.z - z) < r + 1 && v.y > 23.5))).toBe(true);
  });

  it('leaves the car its way out, and has the track through both turns, with no hill on it', () => {
    const hit = new Vector3();
    const way = wayPoint();
    const first = (from: Vector3, to: Vector3, far: number) => {
      const ray = new Ray(from, to.normalize());
      let best = far;
      for (const [a, b, c] of all) if (ray.intersectTriangle(a!, b!, c!, false, hit)) best = Math.min(best, hit.distanceTo(from));
      return best < far ? best : null;
    };
    for (let s = 44; s > -78; s -= 4) {
      wayAt(s, way);
      for (const side of [-1, 0, 1]) {
        const place = new Vector3(way.x + side * Math.cos(way.yaw), way.y + 0.7, way.z - side * Math.sin(way.yaw));
        expect(first(place, new Vector3(-Math.sin(way.yaw), Math.tan(way.climb), -Math.cos(way.yaw)), 4), `in the way at ${s}, ${side}`).toBeNull();
      }
    }
    for (const [bend, from, to] of [[FIRST_TURN, -240, -80], [LAST_TURN, 140, 280]] as const) {
      for (let z = from; z < to; z += 6) {
        const [x, at] = aroundBend(bend, (TRACK.near + TRACK.far) / 2, z);
        const down = first(new Vector3(x, rise.height(z) + 8, at), new Vector3(0, -1, 0), 8.3);
        expect(down, `track at ${z}`).not.toBeNull();
        expect(down!, `covered at ${z}`).toBeGreaterThan(7.6);
      }
    }
  });
});
