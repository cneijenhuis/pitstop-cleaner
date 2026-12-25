/*
 * What is inside the cockpit, and the glare of the lamps, go where the class has its driver, glass and lamps.
 */
import { Box3, Mesh, Vector3 } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { useShape } from '../cars/current.ts';
import { CAMERAS } from '../replay/angles.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { HYPERCAR } from '../cars/hypercar.ts';
import { buildCockpit } from './cockpit.ts';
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
    const [across, up, along] = WHEEL.centre.map((v, i) => v - wheel[i]!);
    expect([up, along]).toEqual([eyes[1], eyes[2]].map((d) => expect.closeTo(d!, 9)));
    // Across, a shape may set its driver a little off its wheel, as under a narrow cabin.
    expect(Math.abs(across! - eyes[0]!)).toBeLessThan(0.025);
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

  it('keeps the camera inside clear of the driver, as both move with the eyes', () => {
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
    // At most 2 cm nearer: under a squarer glass the elbows hang closer in (see `driver.ts`).
    const other = nearest();
    other.forEach((d, i) => expect(d).toBeGreaterThan(lmp2[i]! - 0.02));
    expect(Math.min(...lmp2, ...other)).toBeGreaterThan(0.15);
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
