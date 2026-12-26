import { carShape } from '../cars/current.ts';
import { GT3 } from '../cars/gt3.ts';
import { Box3, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Raycaster, Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { hoodPoseFor } from '../camera/controller.ts';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, CAR_HEIGHT } from '../camera/pose.ts';
import { GLASS_MASK, GRID_H, GRID_W } from '../dirt/grid.ts';
import { canopyHeight, inGlass } from './canopy.ts';
import { glassSeal } from './car.ts';
import { buildCurrentCar } from './current-car.ts';
import { SEAL_LIP, glassCenter, glassOutline, glassPoint, glassUv, isOnVisibleGlass, sealOutline } from './windscreen.ts';

// The liveries are drawn on a canvas, which does not exist here.
vi.mock('./textures.ts', async (original) => ({
  ...(await original<typeof import('./textures.ts')>()),
  createLiveryTexture: () => new Texture(),
  createRoughnessTexture: () => new Texture(),
}));

const car = buildCurrentCar();
car.group.updateMatrixWorld(true);

function meshesOf(group: Group): Mesh[] {
  const out: Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof Mesh) out.push(o);
  });
  return out;
}

describe('car extents', () => {
  it('stay within what the standing pose counts on', () => {
    const box = new Box3().setFromObject(car.group);
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(CAR_HALF_WIDTH + 1e-6);
    expect(Math.max(-box.min.z, box.max.z)).toBeLessThanOrEqual(CAR_HALF_LENGTH);
    expect(box.max.y).toBeLessThanOrEqual(CAR_HEIGHT);
  });
});

describe('car reflections', () => {
  it('gives every material that sets its own reflection strength a map of its own', () => {
    const env = new Texture();
    car.reflect(env);
    const tuned = meshesOf(car.group)
      .map((m) => m.material)
      .filter((m): m is MeshStandardMaterial => m instanceof MeshStandardMaterial && m.envMapIntensity !== 1);
    expect(tuned).toContain(car.windscreen.material);
    expect(new Set(tuned).size).toBe(3); // glass, interior, visor
    // Without it three.js uses the scene's environment at full strength and ignores `envMapIntensity`.
    for (const m of tuned) expect(m.envMap).toBe(env);
  });
});

describe('driver seen from the hood', () => {
  /** Whether the line from the camera to a point in the cockpit comes in through the glass. */
  const throughGlass = (eye: Vector3, target: Vector3) => {
    const p = target.clone();
    const step = eye.clone().sub(target).normalize().multiplyScalar(0.004);
    while (p.y < canopyHeight(p.x, p.z)) p.add(step);
    return inGlass.every((f) => f(p.x, p.y, p.z) > 0.004);
  };

  it.each([[390, 844], [844, 390], [1280, 800]])('shows most of the helmet and all of the visor at %ix%i', (w, h) => {
    const { position } = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, w / h);
    const eye = new Vector3(position.x, position.y, position.z);
    const share = (name: string) => {
      const p = (car.group.getObjectByName(name) as Mesh).geometry.getAttribute('position');
      const origin = (car.group.getObjectByName(name) as Mesh).getWorldPosition(new Vector3());
      const at = (i: number) => new Vector3().fromBufferAttribute(p, i).add(origin);
      let [seen, all] = [0, 0];
      for (let i = 0; i < p.count; i += 3) {
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
        const middle = a.clone().add(b).add(c).divideScalar(3);
        const view = eye.clone().sub(middle);
        // Area as it appears from the camera; faces that look away do not count.
        const area = b.sub(a).cross(c.sub(a)).dot(view) / view.length() ** 3;
        if (area <= 0) continue;
        all += area;
        if (throughGlass(eye, middle)) seen += area;
      }
      return seen / all;
    };
    const [helmet, visor] = [share('driver-helmet'), share('driver-visor')];
    expect(helmet, `helmet ${helmet.toFixed(2)}`).toBeGreaterThan(0.7);
    expect(visor, `visor ${visor.toFixed(2)}`).toBeGreaterThan(0.98);
  });
});

describe('seal around the glass', () => {
  // The GT3 has no raised lip: what may lie over its glass is the body around the opening.
  const own = carShape() === GT3;
  const seal = new Mesh(own ? (car.group.getObjectByName('car-body') as Mesh).geometry : glassSeal(), new MeshBasicMaterial({ side: DoubleSide }));
  const GLASS_LIFT = 0.012;
  /** Whether the seal lies between the camera and a point on the glass. */
  const covered = (eye: Vector3, s: number, t: number) => {
    const p = glassPoint(s, t, GLASS_LIFT);
    const target = new Vector3(p.x, p.y, p.z);
    const ray = new Raycaster(eye, target.clone().sub(eye).normalize(), 0, eye.distanceTo(target) - 0.0002);
    return ray.intersectObject(seal).length > 0;
  };

  it.each([[390, 844], [844, 390], [1280, 800]])('covers no counted cell, and all glass inside its lip counts, at %ix%i', (w, h) => {
    const { position } = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, w / h);
    const eye = new Vector3(position.x, position.y, position.z);
    let [counted, hidden, leftOut] = [0, 0, 0];
    // From the edge of the glass to 2 cm inside it.
    for (let mm = 0.5; mm <= 20; mm += 1.5) {
      for (const [s, t] of sealOutline(-mm / 1000)) {
        const [u, v] = glassUv(s, t);
        const cell = Math.floor(v * GRID_H) * GRID_W + Math.floor(u * GRID_W);
        // By the centre of the cell, which decides whether it counts.
        const inCell = Math.hypot(u * GRID_W - Math.floor(u * GRID_W) - 0.5, v * GRID_H - Math.floor(v * GRID_H) - 0.5) < 0.25;
        const cover = covered(eye, s, t);
        if (inCell && GLASS_MASK[cell]) {
          counted++;
          if (cover) hidden++;
        }
        if (mm > (carShape().glass.lip ?? SEAL_LIP) * 1000 && !isOnVisibleGlass(u, v)) leftOut++;
      }
    }
    expect(counted).toBeGreaterThan(100);
    expect(hidden).toBe(0);
    // Otherwise the ray would not find the seal at all.
    // Below its foot, inside the car, the body is in the way.
    const under = glassPoint(0.5, -0.06, -0.06);
    expect(own ? new Raycaster(eye, new Vector3(under.x, under.y, under.z).sub(eye).normalize()).intersectObject(seal).length > 0 : covered(eye, 0.5, 0.002)).toBe(true);
    expect(leftOut).toBe(0);
  });
});
