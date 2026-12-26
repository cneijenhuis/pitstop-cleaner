// The GT3 against its measures: the packed body, our glass in its frame, and what it costs.
import '../../cars/use-gt3.ts';
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Raycaster, Texture, Vector3 } from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { fovFor, hoodPoseFor } from '../../camera/controller.ts';
import { project } from '../../camera/framing.ts';
import { useShape } from '../../cars/current.ts';
import { GT3 } from '../../cars/gt3.ts';
import { HYPERCAR } from '../../cars/hypercar.ts';
import { LMP2 } from '../../cars/lmp2.ts';
import { GT3_BODY } from '../../cars/use-gt3.ts';
import { hoodTop } from '../cleaner-pose.ts';
import { buildCurrentCar } from '../current-car.ts';
import { GLASS_LIFT, buildWindscreen, coneAtZ, conePoint, glassCenter, glassOutline, glassPoint } from '../windscreen.ts';
import { coneOver, openingEdge } from './body.ts';
import { gt3Pack } from './data.ts';
import { unpack } from './pack.ts';

vi.mock('./livery.ts', async (original) => ({ ...(await original<object>()), createGt3Livery: () => new Texture(), createGt3Roughness: () => new Texture() }));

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

describe('the packed body', () => {
  it('is at most 300 kB, even as it is', () => {
    expect(readFileSync(GT3_BODY).length).toBeLessThan(300_000);
  });

  it('unpacks to whole parts, a mirrored one with both its halves', () => {
    const { parts, opening } = gt3Pack();
    expect(opening.length).toBeGreaterThan(20);
    for (const [name, { positions, normals, light, indices }] of parts) {
      const count = positions.length / 3;
      expect([normals.length, light.length], name).toEqual([count * 3, count]);
      expect(indices.reduce((a, b) => Math.max(a, b), 0), name).toBe(count - 1);
      for (let i = 0; i < count; i += 7) expect(Math.hypot(normals[i * 3]!, normals[i * 3 + 1]!, normals[i * 3 + 2]!)).toBeCloseTo(1, 5);
    }
    // The faces of both halves look the same way as their normals.
    const { positions: p, normals: n, indices } = parts.get('body')!;
    const at = (a: Float32Array, i: number) => new Vector3().fromArray(a, indices[i]! * 3);
    let wrong = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const face = at(p, i + 1).sub(at(p, i)).cross(at(p, i + 2).sub(at(p, i)));
      if (face.dot(at(n, i).add(at(n, i + 1)).add(at(n, i + 2))) < 0) wrong++;
    }
    expect(wrong).toBeLessThan(indices.length / 3 / 100);
  });

  it('refuses anything else', () => {
    expect(() => unpack(new ArrayBuffer(16))).toThrow();
  });
});

describe('the GT3', () => {
  const car = buildCurrentCar();
  car.group.updateMatrixWorld(true);
  const body = car.group.getObjectByName('car-body') as Mesh;
  const trim = car.group.getObjectByName('car-trim') as Mesh;
  afterAll(() => useShape(LMP2));

  it('keeps within the measures of its shape', () => {
    const box = new Box3().setFromObject(body);
    expect(box.max.x).toBeLessThanOrEqual(GT3.halfWidth + 0.004);
    expect(box.max.x).toBeGreaterThan(GT3.halfWidth - 0.02);
    box.union(new Box3().setFromObject(trim));
    expect(Math.max(-box.min.z, box.max.z)).toBeLessThanOrEqual(GT3.halfLength + 0.015);
    expect(GT3.height).toBeGreaterThan(Math.max(LMP2.height, HYPERCAR.height));
  });

  it('has our glass within the opening of the body, whose edge lies in the same surface', () => {
    for (const [x, y, z] of gt3Pack().opening) {
      const phi = coneOver(x, z);
      expect(Math.abs(conePoint(phi, coneAtZ(phi, z)).y - y)).toBeLessThan(0.003);
    }
    const edge = openingEdge();
    for (const { x, z } of glassOutline()) {
      let inside = false;
      edge.forEach(([ax, az], i) => {
        const [bx, bz] = edge[(i + 1) % edge.length]!;
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
      });
      expect(inside, `${x.toFixed(3)} ${z.toFixed(3)}`).toBe(true);
    }
  });

  it('leaves no gap around the glass, and no ground to be seen through hood or roof', () => {
    const ray = new Raycaster();
    // The black faces in the joints are drawn with the lamps.
    const black = car.group.getObjectByName('car-lamps') as Mesh;
    const first = (x: number, z: number) => {
      ray.set(new Vector3(x, 2, z), new Vector3(0, -1, 0));
      return ray.intersectObjects([body, trim, black, car.windscreen], false)[0];
    };
    for (let z = -0.95; z <= -0.28; z += 0.012) {
      for (let x = -0.77; x <= 0.77; x += 0.011) expect(first(x, z)?.point.y ?? -1, `${x.toFixed(3)} ${z.toFixed(3)}`).toBeGreaterThan(0.75);
    }
    for (let z = -2.1; z <= 2; z += 0.1) for (let x = -0.85; x <= 0.85; x += 0.17) if (z > -1.8 || Math.abs(x) < 0.6) expect(first(x, z)?.point.y ?? -1, `${x.toFixed(2)} ${z.toFixed(1)}`).toBeGreaterThan(0.05);
  });

  it('has its hood where the cleaner kneels on it', () => {
    const ray = new Raycaster();
    for (let z = -1.6; z <= -1; z += 0.1) {
      for (let x = -0.4; x <= 0.4; x += 0.1) {
        ray.set(new Vector3(x, 2, z), new Vector3(0, -1, 0));
        const y = ray.intersectObject(body)[0]!.point.y;
        expect(Math.abs(y - hoodTop(x, z)), `${x.toFixed(1)} ${z.toFixed(1)}`).toBeLessThan(0.022);
      }
    }
  });

  it('has a glass at least 1.4 times that of the LMP2, 45% as high as wide on an upright phone', () => {
    const aspect = 390 / 844;
    const fovY = fovFor(aspect);
    const pose = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, aspect);
    const at = glassOutline().map((p) => project({ ...pose, fovY, aspect }, p)!);
    const span = (v: number[]) => Math.max(...v) - Math.min(...v);
    expect((span(at.map((q) => q.y)) / span(at.map((q) => q.x))) / aspect).toBeGreaterThanOrEqual(0.45);
    const area = glassArea();
    useShape(LMP2);
    const before = glassArea();
    useShape(GT3);
    expect(area / before).toBeGreaterThan(1.4);
  });

  it("shows the driver's helmet through the glass to somebody who kneels before it", () => {
    const ray = new Raycaster();
    const pose = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, 390 / 844);
    const from = new Vector3(pose.position.x, pose.position.y, pose.position.z);
    const eye = new Vector3(GT3.eye.x, GT3.eye.y, GT3.eye.z - 0.1);
    ray.set(from, eye.clone().sub(from).normalize());
    expect(ray.intersectObject(body)[0]?.distance ?? Infinity).toBeGreaterThan(from.distanceTo(eye));
    expect(glassPoint(0.5, 1, GLASS_LIFT).y).toBeGreaterThan(GT3.eye.y);
  });

  it('stays within what a car may cost', () => {
    let triangles = 0;
    car.group.traverse((o) => {
      if (o instanceof Mesh) triangles += (o.geometry.index ?? o.geometry.getAttribute('position')).count / 3;
    });
    expect(triangles).toBeLessThan(48000);
  });
});
