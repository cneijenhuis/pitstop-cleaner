import { Ray, Texture, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fovFor } from '../../../camera/controller.ts';
import { project } from '../../../camera/framing.ts';
import { standingPose } from '../../../camera/pose.ts';
import { courseOf } from '../../../race/course.ts';
import { around as aroundBend } from '../../../round/bends.ts';
import { driveOn, wayAt, wayPoint } from '../../../round/way.ts';
import { LONS } from '../../../track/lons.ts';
import { FIRST_TURN, LAST_TURN, LOOSAIL } from '../../../track/loosail.ts';
import { isSunny } from '../../daylight.ts';
import { buildPit } from '../../pit.ts';
import { EDGE } from '../../pit/layout.ts';
import { DUSK } from '../../time-of-day.ts';
import type { LightingParams } from '../../time-of-day.ts';
import { facesOf } from '../faces.ts';
import { HOURS } from './hours.ts';
import { loosail } from './index.ts';
import { BLOCKS, GANTRY, MAST, MASTS, ROOF, STAND, TRACK } from './layout.ts';

// Drawn on canvases, which do not exist here.
vi.mock('../../pit/signs.ts', async (original) => ({ ...(await original<typeof import('../../pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./ground.ts', async (original) => ({ ...(await original<typeof import('./ground.ts')>()), createLaneTexture: () => new Texture() }));

let all: Vector3[][];
beforeAll(() => {
  driveOn(LOOSAIL);
  const pit = buildPit(loosail).group;
  all = [...facesOf(pit).faces, ...facesOf(pit, true).faces];
});
afterAll(() => driveOn(LONS));

describe('Loosail', () => {
  it.each([[390, 844], [844, 390]] as const)('shows roof, screen on it, mast, name and stand to who waits, clear of our board, at %ix%i', (w, h) => {
    const pose = { ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h };
    const at = (x: number, y: number, z: number) => project(pose, { x, y, z })!;
    const places = [at(ROOF.x, ROOF.y, BLOCKS[1][1]), at(MASTS[0][0], MAST, MASTS[0][1]), at((TRACK.near + TRACK.rail) / 2, GANTRY.low, GANTRY.z), at(STAND.front, STAND.roof, 60)];
    const row = places.map((p) => p.x);
    expect(row).toEqual([...row].sort((a, b) => a - b));
    expect(row[0]!).toBeGreaterThan(-1);
    expect(row[3]!).toBeLessThan(1);
    if (h > w) for (const p of places) expect(p.y).toBeLessThan(0.98);
    // The name is read below our own board and above the car.
    expect(places[2]!.y).toBeLessThan(at(-2.4, 3.42, 4.9).y);
    expect(at(-24, GANTRY.low, GANTRY.z).y).toBeGreaterThan(at(-1, 1.1, 2).y);
    expect(at(EDGE.bandIn, 0, 20).x).toBeLessThan(at(EDGE.wall, 0, 20).x);
  });

  const hit = new Vector3();
  /** How far something stands in a direction, if nearer than `far`. */
  const first = (from: Vector3, to: Vector3, far: number) => {
    const ray = new Ray(from, to.normalize());
    let best = far;
    for (const [a, b, c] of all) if (ray.intersectTriangle(a!, b!, c!, false, hit)) best = Math.min(best, hit.distanceTo(from));
    return best < far ? best : null;
  };

  it('has the name on the second roof, not hidden by the first one from the place of the player', () => {
    const { x, y, z } = standingPose(390 / 844).position;
    const eye = new Vector3(x, y, z);
    for (const [sx, sy] of [[-1.1, 0.6], [1.1, 0.6], [-1.1, 3.2], [1.1, 3.2]] as const) {
      const to = new Vector3(sx, ROOF.y + sy, BLOCKS[1][0]).sub(eye);
      expect(first(eye, to.clone(), to.length() - 2), `corner ${sx}, ${sy}`).toBeNull();
    }
  });

  it('leaves the car its way out, and has the track through both turns', () => {
    const way = wayPoint();
    for (let s = 44; s > -78; s -= 4) {
      wayAt(s, way);
      for (const side of [-1, 0, 1]) {
        const place = new Vector3(way.x + side * Math.cos(way.yaw), 0.7, way.z - side * Math.sin(way.yaw));
        expect(first(place, new Vector3(-Math.sin(way.yaw), 0, -Math.cos(way.yaw)), 4), `in the way at ${s}, ${side}`).toBeNull();
      }
    }
    for (const [bend, from, to] of [[FIRST_TURN, -228, -80], [LAST_TURN, 140, 276]] as const) {
      for (let z = from; z < to; z += 6) {
        const [x, at] = aroundBend(bend, (TRACK.near + TRACK.far) / 2, z);
        const down = first(new Vector3(x, 12, at), new Vector3(0, -1, 0), 12.3);
        expect(down, `track at ${z}`).not.toBeNull();
        expect(down!, `covered at ${z}`).toBeGreaterThan(11.6);
      }
    }
  });
});

describe('its five lights', () => {
  /** How bright a colour is, 0 to 255. */
  const grey = (hex: number) => 0.3 * (hex >> 16) + 0.59 * ((hex >> 8) & 255) + 0.11 * (hex & 255);
  const pairs = HOURS.slice(1).map((later, i) => [HOURS[i]!, later] as const);

  it('are those of the stops of its race, and leave Quick Stop the dusk of all tracks', () => {
    expect(HOURS.map((p) => p.time)).toEqual(courseOf('loosail').stops.map((s) => s.time));
    expect(HOURS.some((p) => p.time === DUSK)).toBe(false);
  });

  it('only go from day towards night: each sky is clearly darker than the one before, also without colours', () => {
    const sky = (p: LightingParams) => (grey(p.skyMiddle) + grey(p.skyTop)) / 2;
    for (const [before, after] of pairs) expect(sky(after), `${after.time}`).toBeLessThan(sky(before) - 12);
    const [, , dusk, nightfall] = HOURS.map(sky);
    expect(dusk! - nightfall!).toBeGreaterThan(50);
  });

  it('let the sun sink on the side of the wall, and then the lamps throw the shadows', () => {
    for (const p of HOURS.slice(0, 3)) expect(p.sunDirection[0]).toBeLessThan(0);
    for (const [before, after] of pairs) expect(after.sunDirection[1]).toBeLessThanOrEqual(before.sunDirection[1]);
    expect(HOURS.map(isSunny)).toEqual([true, true, false, false, false]);
  });
});
