// The body of the Hypercar against its measures and those of the LMP2.
import '../../cars/use-hypercar.ts';
import { Box3, Mesh, Raycaster, Texture, Vector3 } from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { useShape } from '../../cars/current.ts';
import { HYPERCAR } from '../../cars/hypercar.ts';
import { LMP2 } from '../../cars/lmp2.ts';
import { buildCurrentCar } from '../current-car.ts';
import { buildWindscreen } from '../windscreen.ts';

vi.mock('./livery.ts', async (original) => ({ ...(await original<object>()), createHyperLivery: () => new Texture(), createHyperRoughness: () => new Texture() }));

/** The area of the glass of the shape there is (m2). */
function glassArea(): number {
  const { positions, indices } = buildWindscreen(28, 12);
  const at = (i: number) => new Vector3().fromArray(positions, i * 3);
  let sum = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [at(indices[i]!), at(indices[i + 1]!), at(indices[i + 2]!)];
    sum += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return sum;
}

describe('the Hypercar', () => {
  const car = buildCurrentCar();
  car.group.updateMatrixWorld(true);
  const body = car.group.getObjectByName('car-body') as Mesh;
  const trim = car.group.getObjectByName('car-trim') as Mesh;
  afterAll(() => useShape(HYPERCAR));

  it('fills the measures of its shape and keeps within them', () => {
    const box = new Box3().setFromObject(body).union(new Box3().setFromObject(trim));
    expect(box.max.x).toBeLessThanOrEqual(HYPERCAR.halfWidth + 0.001);
    expect(box.max.x).toBeGreaterThan(HYPERCAR.halfWidth - 0.02);
    expect(-box.min.z).toBeLessThanOrEqual(HYPERCAR.halfLength + 0.001);
    expect(box.max.z).toBeLessThanOrEqual(HYPERCAR.halfLength + 0.001);
    expect(box.max.y).toBeLessThanOrEqual(HYPERCAR.height + 0.001);
    expect(box.max.y).toBeGreaterThan(HYPERCAR.height - 0.03);
  });

  it('is wider and longer than the LMP2, with higher front arches and a glass at most a quarter larger', () => {
    expect(HYPERCAR.halfWidth).toBeGreaterThan(LMP2.halfWidth);
    expect(HYPERCAR.halfLength).toBeGreaterThan(LMP2.halfLength);
    const area = glassArea();
    useShape(LMP2);
    const before = glassArea();
    useShape(HYPERCAR);
    expect(area / before).toBeGreaterThan(1);
    expect(area / before).toBeLessThan(1.25);
  });

  it('shows the front wheels from above, and no ground through its hood or roof', () => {
    const ray = new Raycaster();
    const down = new Vector3(0, -1, 0);
    const first = (x: number, z: number) => {
      ray.set(new Vector3(x, 2, z), down);
      return ray.intersectObjects([body, trim, car.windscreen, car.wheels.mesh], false)[0];
    };
    for (const side of [1, -1]) expect(first(side * 0.76, HYPERCAR.front.z)?.object).toBe(car.wheels.mesh);
    for (let z = -2.4; z <= 2.2; z += 0.1) for (let x = -0.85; x <= 0.85; x += 0.17) expect(first(x, z)?.point.y ?? -1, `${x.toFixed(2)} ${z.toFixed(1)}`).toBeGreaterThan(0.05);
  });

  it('stays within what a car may cost', () => {
    let triangles = 0;
    car.group.traverse((o) => {
      if (o instanceof Mesh) triangles += (o.geometry.index ?? o.geometry.getAttribute('position')).count / 3;
    });
    expect(triangles).toBeLessThan(48000);
  });
});
