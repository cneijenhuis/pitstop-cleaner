import { Box3, DoubleSide, Light, Mesh, Raycaster, Vector3 } from 'three';
import type { Material } from 'three';
import { describe, expect, it } from 'vitest';
import { canopyHeight, inGlass } from './canopy.ts';
import { buildCockpit } from './cockpit.ts';
import { triangleCount } from './cockpit-mesh.ts';
import { DRIVER_EYE } from './driver-eye.ts';

const { group, glow } = buildCockpit();
group.updateMatrixWorld(true);
const mesh = (name: string) => group.getObjectByName(name) as Mesh;
const meshes: Mesh[] = [];
group.traverse((o) => {
  if (o instanceof Mesh) meshes.push(o);
});
const eye = new Vector3(DRIVER_EYE.x, DRIVER_EYE.y, DRIVER_EYE.z);

/** First hit of a ray with the given meshes, front and back faces alike. */
function hit(from: Vector3, dir: Vector3, targets: Mesh[]) {
  for (const m of targets) (m.material as Material).side = DoubleSide;
  return new Raycaster(from, dir.normalize()).intersectObjects(targets, false)[0];
}

describe('driver', () => {
  it('has the middle of the visor within 3 cm of the shared eye position', () => {
    const visor = mesh('driver-visor');
    const middle = new Box3().setFromObject(visor).getCenter(new Vector3());
    const front = hit(new Vector3(middle.x, middle.y, eye.z - 1), new Vector3(0, 0, 1), [visor]);
    expect(front?.point.distanceTo(eye)).toBeLessThanOrEqual(0.03);
  });

  it.each([0, 5])('looks freely out through the windscreen, %i degrees down', (deg) => {
    const dir = new Vector3(0, -Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180));
    // Where the line leaves the canopy it must be inside the outline of the glass.
    const p = eye.clone();
    while (p.y < canopyHeight(p.x, p.z) && p.z > -2) p.addScaledVector(dir, 0.002);
    for (const f of inGlass) expect(f(p.x, p.y, p.z)).toBeGreaterThan(0.02);
    // Nothing in the way: the ray may only meet something beyond the glass.
    const first = hit(eye, dir, [mesh('cockpit-interior'), mesh('driver-body')]);
    expect(first?.distance ?? Infinity).toBeGreaterThan(p.distanceTo(eye) - 0.005);
  });

  it('sits clearly on the left of the car with the helmet clear of the roof', () => {
    expect(DRIVER_EYE.x).toBeLessThan(-0.15);
    const p = mesh('driver-helmet').geometry.getAttribute('position');
    const v = new Vector3();
    let gap = Infinity;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh('driver-helmet').matrixWorld);
      gap = Math.min(gap, canopyHeight(v.x, v.z) - v.y);
    }
    expect(gap).toBeGreaterThan(0.025);
  });

  it('has its own node with the head as a child', () => {
    expect(group.getObjectByName('driver')?.getObjectByName('driver-head')?.children.length).toBe(2);
  });
});

describe('cockpit budget', () => {
  it('stays within 9,000 triangles and 4 draw calls, without lights or shadows', () => {
    const triangles = [...meshes.map((m) => m.geometry), ...glow].reduce((n, g) => n + triangleCount(g), 0);
    expect(triangles).toBeLessThanOrEqual(9000);
    expect(meshes.length).toBeLessThanOrEqual(4);
    group.traverse((o) => expect(o instanceof Light || o.castShadow).toBe(false));
  });

  it('uses no red', () => {
    for (const g of [...meshes.map((m) => m.geometry), ...glow]) {
      const c = g.getAttribute('color');
      for (let i = 0; i < c.count; i++) expect(c.getY(i)).toBeGreaterThanOrEqual(c.getX(i) * 0.4);
    }
  });
});
