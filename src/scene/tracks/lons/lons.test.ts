import { Box3, Mesh, Ray, Texture, Vector3 } from 'three';
import type { Group } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fovFor, hoodPoseFor } from '../../../camera/controller.ts';
import { project } from '../../../camera/framing.ts';
import { jumpPose } from '../../../camera/jump.ts';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, standingPose } from '../../../camera/pose.ts';
import { GARAGE, TRACK } from '../../../sides.ts';
import { FUEL_PORT } from '../../car.ts';
import { ARRIVE_TIME, LEAVE_TIME } from '../../../round/phase.ts';
import { stopPlan } from '../../../round/stop-plan.ts';
import { CONTROL_OUT, WATCHERS, controlKeys, fuelKeys, carrierKeys, gunnerKeys } from '../../crew-plan.ts';
import { carPlace, newPlace } from '../../drive.ts';
import { buildPit } from '../../pit.ts';
import { glassCenter, glassOutline } from '../../windscreen.ts';
import { EDGE } from '../../pit/layout.ts';
import { EXIT_TO, LANE_FROM, LANE_TO } from './layout.ts';
import { lons } from './index.ts';
import { around as aroundBend } from '../../../round/bends.ts';
import { CORNER, EXIT } from '../../../track/lons.ts';
import { wayAt, wayPoint } from '../../../round/way.ts';
import { CAMERAS } from '../../../replay/angles.ts';
import { EYES } from '../../pit/paint.ts';
import { stumbled } from '../../../camera/stumble.ts';
import { LIFT } from '../../../round/stop-plan.ts';

// Drawn on canvases, which do not exist here.
vi.mock('../../pit/signs.ts', async (original) => ({ ...(await original<typeof import('../../pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./ground.ts', async (original) => ({ ...(await original<typeof import('./ground.ts')>()), createLaneTexture: () => new Texture() }));

let pit: Group;
/** Corners of all that stands around, in the world. */
let around: Vector3[];
/** Its triangles, as three corners each. */
let faces: Vector3[][];
beforeAll(() => {
  pit = buildPit(lons).group;
  const p = (pit.getObjectByName('surroundings') as Mesh).geometry.getAttribute('position');
  around = Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i));
  const index = (pit.getObjectByName('surroundings') as Mesh).geometry.index!;
  faces = Array.from({ length: index.count / 3 }, (_, i) => [0, 1, 2].map((k) => around[index.getX(i * 3 + k)]!));
});

/** Points all over the faces that reach into a box, at most 0.15 m apart: a long bar has its corners far away. */
function solid(low: Vector3, high: Vector3): Vector3[] {
  const points: Vector3[] = [];
  const box = new Box3(low, high);
  const own = new Box3();
  for (const [a, b, c] of faces as [Vector3, Vector3, Vector3][]) {
    if (!own.setFromPoints([a, b, c]).intersectsBox(box)) continue;
    const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.15));
    for (let i = 0; i <= n; i++) {
      for (let k = 0; k <= n - i; k++) {
        const q = new Vector3().addScaledVector(a, i / n).addScaledVector(b, k / n).addScaledVector(c, (n - i - k) / n);
        if (box.containsPoint(q)) points.push(q);
      }
    }
  }
  return points;
}

const SIZES = [[390, 844], [844, 390]] as const;
/** The player's view while he stands and does not turn his head. */
const view = (w: number, h: number) => ({ ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h });

describe('faces nobody can see', () => {
  it('are only left out for places where the player never is', () => {
    const inside = ({ x, y, z }: { x: number; y: number; z: number }, what: string) => {
      for (const [v, [low, high]] of [[x, EYES.x], [y, EYES.y], [z, EYES.z]] as const) {
        expect(v, what).toBeGreaterThan(low);
        expect(v, what).toBeLessThan(high);
      }
    };
    // From very narrow to very wide screens.
    for (let aspect = 0.4; aspect < 2.6; aspect += 0.1) {
      const stand = standingPose(aspect);
      const hood = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, aspect);
      for (let n = 0; n <= 20; n++) {
        const k = n / 20;
        for (const yaw of [-1.05, 0, 1.05]) inside(stumbled({ ...stand, yaw: stand.yaw + yaw }, k).position, `standing, ${aspect.toFixed(1)}`);
        const { x, y, z } = jumpPose(stand, hood, k).position;
        inside({ x, y, z }, `jump, ${aspect.toFixed(1)}`);
        inside({ x, y: y + LIFT, z }, `jump, ${aspect.toFixed(1)}`);
      }
    }
  });

  it('keep the surroundings below 30,000 triangles', () => {
    expect(faces.length).toBeLessThan(30000);
  });
});

describe('the sides of the pit lane', () => {
  it('has the garages and the roof on the right of the car, and the wall and the far stands on its left', () => {
    expect(GARAGE).toBe(1); // the car drives towards -z
    expect(TRACK).toBe(-1);
    const high = around.filter((v) => v.y > 12 && Math.abs(v.x) < 20 && v.z > LANE_FROM);
    expect(high.length).toBeGreaterThan(100);
    for (const v of high) expect(v.x * GARAGE).toBeGreaterThan(-2);
    const far = around.filter((v) => Math.abs(v.x) > 34 && Math.abs(v.x) < 53 && v.y > 5 && v.z > 0 && v.z < 100);
    expect(far.length).toBeGreaterThan(50);
    for (const v of far) expect(v.x * TRACK).toBeGreaterThan(0);
    expect(FUEL_PORT[0] * GARAGE).toBeGreaterThan(0);
    expect(standingPose(1).position.x * GARAGE).toBeGreaterThan(0);
  });

  it.each(SIZES)('shows from left to right the garages, the painted band, the lane, the wall and the stands at %ix%i', (w, h) => {
    const at = (x: number, y: number, z: number) => project(view(w, h), { x: GARAGE * x, y, z })!.x;
    const row = [at(4.5, 1, 60), at(EDGE.bandIn, 0, 60), at(EDGE.dashes[0], 0, 60), at(EDGE.wall, 1, 60), at(-35, 8, 60)];
    expect(row).toEqual([...row].sort((a, b) => a - b));
    expect(row[0]!).toBeGreaterThan(-1);
    expect(row[3]!).toBeLessThan(1);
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
    expect(seen(0, LANE_TO, -1.5, 12.6), 'front edge of the roof').toBeGreaterThan(40);
    expect(seen(0, LANE_TO, 4, 6.5), 'green band').toBeGreaterThan(40);
    expect(seen(0, LANE_TO, -1.1, 3.4), 'truss').toBeGreaterThan(40);
    expect(seen(0, 40, (EDGE.bandIn + EDGE.bandOut) / 2, 0), 'painted band').toBeGreaterThan(10);
    expect(seen(0, 80, EDGE.dashes[0], 0), 'lane').toBeGreaterThan(20);
  });
});

describe('room to move', () => {
  it('keeps everything that stands there clear of the car on its way in and out', () => {
    const things = solid(new Vector3(-7.5, 0.03, -45), new Vector3(3, 1.6, 50));
    expect(things.length).toBeGreaterThan(1000);
    const place = newPlace();
    const plan = stopPlan(30);
    for (const [phase, end] of [['arriving', ARRIVE_TIME], ['leaving', LEAVE_TIME]] as const) {
      for (let t = 0; t <= end; t += 0.03) {
        const { x, z, yaw } = carPlace({ phase, t, stop: 30 }, plan, place);
        const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
        // It drives on the ground all the way.
        expect(z - 3).toBeGreaterThan(LANE_FROM);
        expect(z + 3).toBeLessThan(LANE_TO);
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
      const near = solid(at.clone().subScalar(0.5), at.clone().addScalar(0.5)).filter((v) => v.distanceTo(at) < 0.5);
      expect(near).toEqual([]);
    }
  });

  it('leaves every place of the crew free', () => {
    const plan = stopPlan(30);
    const places = [
      ...WATCHERS.map(({ x, z }) => [x, z]),
      // The pair at the rear is planned as if it was at the front.
      ...([0, 1] as const).flatMap((i) => [...gunnerKeys(i, plan), ...carrierKeys(i, plan)].map(({ x, z }) => [x, i ? -z : z])),
      ...[...controlKeys(plan), CONTROL_OUT].map(({ x, z }) => [x, z]),
      // The fuel man is planned for garages on the other side.
      ...fuelKeys(plan).map(({ x, z }) => [-GARAGE * x, z]),
    ] as [number, number][];
    expect(places.length).toBeGreaterThan(20);
    for (const [x, z] of places) {
      const near = solid(new Vector3(x - 0.35, 0.05, z - 0.35), new Vector3(x + 0.35, 1.8, z + 0.35)).filter((v) => Math.hypot(v.x - x, v.z - z) < 0.35);
      expect(near.length, `at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(0);
    }
  });

  it('has every post of the trusses and booms standing on the ground', () => {
    for (const z of [-2.1, 2.5]) {
      const low = Math.min(...solid(new Vector3(GARAGE * 3.4 - 0.1, 0, z - 0.1), new Vector3(GARAGE * 3.4 + 0.1, 3, z + 0.1)).map((v) => v.y));
      expect(low).toBeLessThan(0.05);
    }
  });
});

/** Whether a level or slightly inclined look from `eye` ends at something, and does not pass below the horizon into nothing. */
function closed(eye: Vector3, up: number, triangles: Vector3[][]): number[] {
  const open: number[] = [];
  const ray = new Ray(eye);
  const hit = new Vector3();
  for (let k = 0; k < 90; k++) {
    const a = (k / 90) * Math.PI * 2 + 0.01;
    ray.direction.set(Math.cos(a), up, Math.sin(a)).normalize();
    if (!triangles.some(([a, b, c]) => ray.intersectTriangle(a!, b!, c!, true, hit))) open.push(Math.round((a * 180) / Math.PI));
  }
  return open;
}

describe('the ends of the lane', () => {
  it('close the view all around for the player, and for the cameras of the replay', () => {
    // Large faces only: what closes the view is large.
    const large = (all: Vector3[][]) => all.filter(([a, b, c]) => Math.max(a!.distanceTo(b!), b!.distanceTo(c!), c!.distanceTo(a!)) > 6);
    const backs = (pit.getObjectByName('surroundings-backs') as Mesh).geometry.index!;
    const other = Array.from({ length: backs.count / 3 }, (_, i) => [0, 1, 2].map((k) => around[backs.getX(i * 3 + k)]!));
    const [seen, all] = [large(faces), large([...faces, ...other])];
    for (const up of [-0.02, -0.004, 0.012]) {
      for (const [x, z] of [[-0.4, -4.5], [1.9, -0.9]] as const) expect(closed(new Vector3(x, 1.7, z), up, seen), `player, ${up}`).toEqual([]);
      for (const { id, from } of CAMERAS.filter(({ subject }) => subject === 'car')) expect(closed(new Vector3(...from), up, all), `${id}, ${up}`).toEqual([]);
    }
  });

  it('leave the car its way, and have track and gravel beside it', () => {
    const hit = new Vector3();
    const way = wayPoint();
    const place = new Vector3();
    /** The first thing on the way from `from`, within `far` metres, or null. */
    const first = (from: Vector3, to: Vector3, far: number) => {
      const ray = new Ray(from, to.normalize());
      let best = far;
      for (const [a, b, c] of faces) if (ray.intersectTriangle(a!, b!, c!, false, hit)) best = Math.min(best, hit.distanceTo(from));
      return best < far ? best : null;
    };
    for (let s = 44; s > -140; s -= 4) {
      wayAt(s, way);
      for (const side of [-1, 0, 1]) {
        place.set(way.x + side * Math.cos(way.yaw), 0.6, way.z - side * Math.sin(way.yaw));
        // Forward over the next four metres.
        expect(first(place, new Vector3(-Math.sin(way.yaw), 0, -Math.cos(way.yaw)), 4), `in the way at ${s}, ${side}`).toBeNull();
      }
    }
    // Higher than the open country at -0.3: the track, and the gravel outside it.
    for (const [bend, x, z] of [[EXIT, -24, -80], [EXIT, -24, -200], [EXIT, -40, -160], [EXIT, -40, -220], [CORNER, -24, 130], [CORNER, -24, 230], [CORNER, -38, 230]] as const) {
      const [px, pz] = aroundBend(bend, x, z);
      expect(first(new Vector3(px, 0.6, pz), new Vector3(0, -1, 0), 0.75), `ground at ${x}, ${z}`).not.toBeNull();
    }
    // The leaning sign, and the arch over the lane.
    for (const [x, y, z] of [[-14.7, 12.9, -102], [-5, 5.5, -86]] as const) {
      const [px, pz] = aroundBend(EXIT, x, z);
      expect(first(new Vector3(px, y, pz + 5), new Vector3(0, 0, -1), 10), `landmark at ${z}`).not.toBeNull();
    }
  });

  it('are where nobody sees the lane break off: its last piece is beyond the wood', () => {
    const wood = 340 - 8;
    for (const [bend, z] of [[EXIT, -EXIT_TO], [CORNER, CORNER.from + 290]] as const) {
      const [x, at] = aroundBend(bend, -12, z);
      expect(Math.hypot(x, at - 20)).toBeGreaterThan(wood);
    }
  });
});

it('keeps every face it leaves out, for the cameras of the replay', () => {
  const [seen, backs] = [pit.getObjectByName('surroundings') as Mesh, pit.getObjectByName('surroundings-backs') as Mesh];
  expect(backs.geometry.getAttribute('position')).toBe(seen.geometry.getAttribute('position'));
  expect(backs.material).toBe(seen.material);
  // Very many face away from the player; what neither list holds would be a hole.
  expect(backs.geometry.index!.count).toBeGreaterThan(30_000);
});

it('costs no work while it stands still', () => {
  // The backs, a group of their own, are drawn only in a replay.
  const playing = pit.children.filter((child) => child.name !== 'backs');
  expect(playing.length).toBeLessThanOrEqual(5);
  expect(pit.getObjectByName('backs')!.visible).toBe(false);
  for (const mesh of [...playing, ...pit.getObjectByName('backs')!.children]) {
    expect(mesh.matrixAutoUpdate).toBe(false);
    // Its light is worked out beforehand: only the ground takes part in the shadows of the box.
    expect(mesh.castShadow).toBe(false);
  }
});
