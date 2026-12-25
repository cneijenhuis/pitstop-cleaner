/*
 * What is inside the cockpit, and the glare of the lamps, go where the class has its driver, glass and lamps.
 */
import { Box3, Mesh, Vector3 } from 'three';
import type { BufferGeometry, Matrix4 } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { useShape } from '../cars/current.ts';
import { CAMERAS } from '../replay/angles.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { HYPERCAR } from '../cars/hypercar.ts';
import { canopyHeight } from './canopy.ts';
import { buildCockpit, cage } from './cockpit.ts';
import { createHeadlights } from './headlights.ts';
import { WHEEL } from './steering.ts';

const middle = (name: string) => {
  const { group } = buildCockpit();
  group.updateMatrixWorld(true);
  return new Box3().setFromObject(group.getObjectByName(name) as Mesh).getCenter(new Vector3());
};
const moved = (at: Vector3, from: Vector3) => [at.x - from.x, at.y - from.y, at.z - from.z];
const eyes = [HYPERCAR.eye.x - LMP2.eye.x, HYPERCAR.eye.y - LMP2.eye.y, HYPERCAR.eye.z - LMP2.eye.z];

describe('the cockpit of another class', () => {
  afterAll(() => useShape(LMP2));

  it('has driver and steering wheel moved with the eyes', () => {
    const before = ['driver-helmet', 'driver-body'].map(middle);
    const wheel = [...WHEEL.centre];
    useShape(HYPERCAR);
    ['driver-helmet', 'driver-body'].forEach((name, i) => {
      moved(middle(name), before[i]!).forEach((d, axis) => expect(Math.abs(d - eyes[axis]!), `${name} ${axis}`).toBeLessThan(0.02));
    });
    expect(WHEEL.centre.map((v, i) => v - wheel[i]!)).toEqual(eyes.map((d) => expect.closeTo(d, 9)));
    useShape(LMP2);
    expect(WHEEL.centre).toEqual(wheel);
  });

  it('sits its driver as the shape says', () => {
    useShape(LMP2);
    const before = middle('driver-helmet');
    const body = middle('driver-body');
    const { driver } = LMP2;
    const { wheel, hips } = driver;
    // Upright, as in a GT3: the hips further forward, the wheel higher.
    useShape({ ...LMP2, id: 'gt3', driver: { ...driver, hips: { y: hips.y, z: 0.1 }, wheel: { ...wheel, centre: { ...wheel.centre, y: 0.66 } } } });
    expect(WHEEL.centre[1]).toBe(0.66);
    expect(middle('driver-body').distanceTo(body)).toBeGreaterThan(0.01);
    // The head stays by the eyes.
    expect(middle('driver-helmet').distanceTo(before)).toBeLessThan(1e-6);
    useShape(LMP2);
    expect(middle('driver-body')).toEqual(body);
  });

  it.each([LMP2, HYPERCAR])('has nothing of driver and cage sticking out of the canopy: $id', (shape) => {
    useShape(shape);
    const { group } = buildCockpit();
    group.updateMatrixWorld(true);
    const out: string[] = [];
    const check = (g: BufferGeometry, matrix: Matrix4, name: string) => {
      const at = g.getAttribute('position');
      const p = new Vector3();
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(matrix);
        // Above the deck, which rises a little to the cabin, only the canopy hides it.
        if (p.y > shape.roof.deck + 0.03 && p.y > canopyHeight(p.x, p.z)) out.push(`${name} ${p.toArray().map((v) => v.toFixed(3)).join(' ')}`);
      }
    };
    cage().forEach((bar, i) => check(bar, group.matrixWorld, `bar ${i}`));
    group.getObjectByName('driver')!.traverse((o) => { if (o instanceof Mesh) check(o.geometry, o.matrixWorld, o.name); });
    useShape(LMP2);
    expect(out.slice(0, 8), `${out.length}`).toEqual([]);
  });

  it('keeps the camera inside as far from the driver, as both move with the eyes', () => {
    const nearest = () => {
      const { group } = buildCockpit();
      group.updateMatrixWorld(true);
      const mesh = group.getObjectByName('driver-body') as Mesh;
      const at = mesh.geometry.getAttribute('position');
      const camera = CAMERAS.find((c) => c.id === 'screen')!;
      return [camera.from, camera.to].map((from) => {
        const eye = new Vector3(...from);
        const p = new Vector3();
        let least = Infinity;
        for (let i = 0; i < at.count; i++) least = Math.min(least, p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld).distanceTo(eye));
        return least;
      });
    };
    useShape(LMP2);
    const lmp2 = nearest();
    useShape(HYPERCAR);
    nearest().forEach((d, i) => expect(d).toBeCloseTo(lmp2[i]!, 5));
    expect(Math.min(...lmp2)).toBeGreaterThan(0.15);
  });

  it('has the glare at its lamps', () => {
    useShape(LMP2);
    const lights = createHeadlights();
    const box = () => {
      lights.mesh.geometry.computeBoundingBox();
      return lights.mesh.geometry.boundingBox!.clone();
    };
    const was = box();
    useShape(HYPERCAR);
    lights.place();
    // The road spots keep their distance to the lamps, so the whole glare grows as the lamps move apart.
    expect(box().min.z - was.min.z).toBeCloseTo(HYPERCAR.lamps.front.z - LMP2.lamps.front.z, 5);
    expect(box().max.z - was.max.z).toBeCloseTo(HYPERCAR.lamps.rear.z - LMP2.lamps.rear.z, 5);
    useShape(LMP2);
    lights.place();
    expect(box()).toEqual(was);
  });
});
