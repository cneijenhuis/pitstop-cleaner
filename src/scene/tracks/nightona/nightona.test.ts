import { Ray, Texture, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fovFor } from '../../../camera/controller.ts';
import { project } from '../../../camera/framing.ts';
import { standingPose } from '../../../camera/pose.ts';
import { around as aroundBend } from '../../../round/bends.ts';
import { driveOn, wayAt, wayPoint } from '../../../round/way.ts';
import { LONS } from '../../../track/lons.ts';
import { FIRST_TURN, LAST_TURN, NIGHTONA } from '../../../track/nightona.ts';
import { buildPit } from '../../pit.ts';
import { facesOf } from '../faces.ts';
import { nightona } from './index.ts';
import { bankOf, highEdge, lowEdge, PYLON, STAND, topOf, WALL, WHEEL, WIDE } from './layout.ts';

// Drawn on canvases, which do not exist here.
vi.mock('../../pit/signs.ts', async (original) => ({ ...(await original<typeof import('../../pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./ground.ts', async (original) => ({ ...(await original<typeof import('./ground.ts')>()), createLaneTexture: () => new Texture() }));

let all: Vector3[][];
beforeAll(() => {
  driveOn(NIGHTONA);
  // As it is planned; the mirror image is checked in `sides.test.ts`.
  const pit = buildPit(nightona).group;
  all = [...facesOf(pit).faces, ...facesOf(pit, true).faces];
});
afterAll(() => driveOn(LONS));

describe('Nightona', () => {
  it('has its box on the left', () => expect(nightona.mirrored).toBe(true));

  it.each([[390, 844], [844, 390]] as const)('shows wall, big wheel, board and the end of the stand side by side to who waits, at %ix%i', (w, h) => {
    const pose = { ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h };
    const at = (x: number, y: number, z: number) => project(pose, { x, y, z })!;
    const places = [at(WALL.x, WALL.high, 60), at(WHEEL.x, WHEEL.r + 3, WHEEL.z), at(PYLON.x, PYLON.high, PYLON.z), at(highEdge(100) - STAND.top[0], topOf(100) + STAND.top[1], 100)];
    const row = places.map((p) => p.x);
    // The plan has the box on +x, which is on the left for who looks at the arriving car.
    expect(row).toEqual([...row].sort((a, b) => a - b));
    expect(row[0]!).toBeGreaterThan(-1);
    expect(row[3]!).toBeLessThan(1);
    if (h > w) for (const p of places) expect(p.y).toBeLessThan(0.98);
    // The board stands out above the booms of the next boxes.
    expect(places[2]!.y).toBeGreaterThan(at(-0.35, 3.4, 12.9).y);
  });

  it('gives crew and wheels nothing that stands before the wall but the pipe of the fuel, overhead', () => {
    const before = all.flat().filter((v) => v.x < WALL.x - 0.03 && v.x > 4.45 && v.y > 0.02 && v.y < 1.7 && v.z > -7.5 && v.z < 7.5);
    expect(before).toEqual([]);
  });

  it('leaves the car its way out, and has the banked track free through both turns', () => {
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
        expect(first(place, new Vector3(-Math.sin(way.yaw), 0, -Math.cos(way.yaw)), 4), `in the way at ${s}, ${side}`).toBeNull();
      }
    }
    for (const [bend, from, to] of [[FIRST_TURN, -250, 0], [LAST_TURN, 2, 320]] as const) {
      for (let z = from; z < to; z += 6) {
        for (const share of [0.15, 0.5, 0.85]) {
          const [x, at] = aroundBend(bend, lowEdge(z) - WIDE * share, z);
          const down = first(new Vector3(x, WIDE * share * bankOf(z) + 8, at), new Vector3(0, -1, 0), 8.5);
          expect(down, `track at ${z}, ${share}`).not.toBeNull();
          expect(down!, `covered at ${z}, ${share}`).toBeGreaterThan(7.6);
        }
      }
    }
  });
});
