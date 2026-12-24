import { Mesh, Texture, Vector3 } from 'three';
import type { Group } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fovFor, hoodPoseFor } from '../../camera/controller.ts';
import { project } from '../../camera/framing.ts';
import { jumpPose } from '../../camera/jump.ts';
import { standingPose } from '../../camera/pose.ts';
import { GARAGE, TRACK } from '../../sides.ts';
import { FUEL_PORT } from '../car.ts';
import { ARRIVE_WAY, LEAVE_WAY } from '../drive.ts';
import { buildPit } from '../pit.ts';
import { glassCenter, glassOutline } from '../windscreen.ts';
import { EDGE, LANE_FROM, LANE_TO } from './layout.ts';

// Drawn on canvases, which do not exist here.
vi.mock('./signs.ts', async (original) => ({ ...(await original<typeof import('./signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./ground-picture.ts', () => ({ createLaneTexture: () => new Texture() }));

let pit: Group;
/** Corners of all that stands around, in the world. */
let around: Vector3[];
beforeAll(() => {
  pit = buildPit().group;
  const p = (pit.getObjectByName('surroundings') as Mesh).geometry.getAttribute('position');
  around = Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i));
});

const SIZES = [[390, 844], [844, 390]] as const;
/** The player's view while he stands and does not turn his head. */
const view = (w: number, h: number) => ({ ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h });

describe('the sides of the pit lane', () => {
  it('has the garages and the roof on the right of the car, and the wall and the far stands on its left', () => {
    expect(GARAGE).toBe(1); // the car drives towards -z
    expect(TRACK).toBe(-1);
    const high = around.filter((v) => v.y > 12 && Math.abs(v.x) < 20);
    expect(high.length).toBeGreaterThan(100);
    for (const v of high) expect(v.x * GARAGE).toBeGreaterThan(-0.5);
    const far = around.filter((v) => Math.abs(v.x) > 34 && Math.abs(v.x) < 53 && v.y > 5 && v.z > 0 && v.z < 100);
    expect(far.length).toBeGreaterThan(50);
    for (const v of far) expect(v.x * TRACK).toBeGreaterThan(0);
    expect(FUEL_PORT[0] * GARAGE).toBeGreaterThan(0);
    expect(standingPose(1).position.x * TRACK).toBeGreaterThan(0);
  });

  it.each(SIZES)('shows garages left and wall, straight and stands right of the car at %ix%i', (w, h) => {
    const at = (x: number, y: number, z: number) => project(view(w, h), { x: GARAGE * x, y, z })!.x;
    const car = at(0, 0.8, 0);
    expect(at(4.5, 2, 6)).toBeLessThan(car);
    expect(at(EDGE.wall, 1, 40)).toBeGreaterThan(car);
    expect(at(-35, 8, 80)).toBeGreaterThan(at(EDGE.wall, 1, 80));
  });
});

describe('what the player sees without turning', () => {
  it.each(SIZES)('has the roof, the trusses, the green band, the painted band and the lane in the picture at %ix%i', (w, h) => {
    const seen = (from: number, to: number, x: number, y: number) => {
      let n = 0;
      for (let z = from; z < to; z += 2) {
        const q = project(view(w, h), { x: GARAGE * x, y, z });
        if (q && Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.97) n += 2;
      }
      return n;
    };
    expect(seen(0, LANE_TO, 0, 15), 'front edge of the roof').toBeGreaterThan(40);
    expect(seen(0, LANE_TO, 4, 6.5), 'green band').toBeGreaterThan(40);
    expect(seen(0, LANE_TO, -1.1, 3.4), 'truss').toBeGreaterThan(40);
    expect(seen(0, 40, (EDGE.bandIn + EDGE.bandOut) / 2, 0), 'painted band').toBeGreaterThan(10);
    expect(seen(0, 80, EDGE.dashes[0], 0), 'lane').toBeGreaterThan(20);
  });
});

describe('room to move', () => {
  it('keeps everything that stands there clear of the way of the car', () => {
    const inTheWay = around.filter((v) => v.y > 0.03 && v.y < 1.6 && v.z > -LEAVE_WAY - 3 && v.z < ARRIVE_WAY + 3 && Math.abs(v.x) < 1.3);
    expect(inTheWay).toEqual([]);
    // It drives on the ground all the way.
    expect(LANE_FROM).toBeLessThan(-LEAVE_WAY - 3);
    expect(LANE_TO).toBeGreaterThan(ARRIVE_WAY + 3);
  });

  it.each(SIZES)('keeps clear of the player, standing and jumping, at %ix%i', (w, h) => {
    const from = standingPose(w / h);
    const to = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, w / h);
    for (let k = 0; k <= 10; k++) {
      const { x, y, z } = jumpPose(from, to, k / 10).position;
      for (const v of around) expect(Math.hypot(v.x - x, v.y - y, v.z - z)).toBeGreaterThan(0.5);
    }
  });
});

it('costs no work while it stands still', () => {
  expect(pit.children.length).toBeLessThanOrEqual(5);
  for (const mesh of pit.children) {
    expect(mesh.matrixAutoUpdate).toBe(false);
    // Its light is worked out beforehand: only the ground takes part in the shadows of the box.
    expect(mesh.castShadow).toBe(false);
  }
});
