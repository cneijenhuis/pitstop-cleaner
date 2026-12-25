/*
 * What is inside the cockpit, and the glare of the lamps, go where the class has its driver, glass and lamps.
 */
import { Box3, Mesh, Vector3 } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { useShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { TEST_SHAPE } from '../cars/test-shape.ts';
import { buildCockpit } from './cockpit.ts';
import { createHeadlights } from './headlights.ts';
import { WHEEL } from './steering.ts';

const middle = (name: string) => {
  const { group } = buildCockpit();
  group.updateMatrixWorld(true);
  return new Box3().setFromObject(group.getObjectByName(name) as Mesh).getCenter(new Vector3());
};
const moved = (at: Vector3, from: Vector3) => [at.x - from.x, at.y - from.y, at.z - from.z];
const eyes = [TEST_SHAPE.eye.x - LMP2.eye.x, TEST_SHAPE.eye.y - LMP2.eye.y, TEST_SHAPE.eye.z - LMP2.eye.z];

describe('the cockpit of another class', () => {
  afterAll(() => useShape(LMP2));

  it('has driver and steering wheel moved with the eyes', () => {
    const before = ['driver-helmet', 'driver-body'].map(middle);
    const wheel = [...WHEEL.centre];
    useShape(TEST_SHAPE);
    ['driver-helmet', 'driver-body'].forEach((name, i) => {
      moved(middle(name), before[i]!).forEach((d, axis) => expect(Math.abs(d - eyes[axis]!), `${name} ${axis}`).toBeLessThan(0.02));
    });
    expect(WHEEL.centre.map((v, i) => v - wheel[i]!)).toEqual(eyes.map((d) => expect.closeTo(d, 9)));
    useShape(LMP2);
    expect(WHEEL.centre).toEqual(wheel);
  });

  it('has the glare at its lamps', () => {
    useShape(LMP2);
    const lights = createHeadlights();
    const box = () => {
      lights.mesh.geometry.computeBoundingBox();
      return lights.mesh.geometry.boundingBox!.clone();
    };
    const was = box();
    useShape(TEST_SHAPE);
    lights.place();
    // The road spots keep their distance to the lamps, so the whole glare grows as the lamps move apart.
    expect(box().min.z - was.min.z).toBeCloseTo(TEST_SHAPE.lamps.front.z - LMP2.lamps.front.z, 5);
    expect(box().max.z - was.max.z).toBeCloseTo(TEST_SHAPE.lamps.rear.z - LMP2.lamps.rear.z, 5);
    useShape(LMP2);
    lights.place();
    expect(box()).toEqual(was);
  });
});
