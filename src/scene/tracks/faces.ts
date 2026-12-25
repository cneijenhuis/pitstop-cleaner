import { Box3, Mesh, Ray, Vector3 } from 'three';
import type { Group } from 'three';

/* For the tests of the tracks: what stands around, as triangles. */

/** Corners of all that stands around, in the world, and its triangles: those the player sees, or (`backs`) the others. */
export function facesOf(pit: Group, backs = false): { around: Vector3[]; faces: Vector3[][] } {
  const { geometry } = pit.getObjectByName(backs ? 'surroundings-backs' : 'surroundings') as Mesh;
  const p = geometry.getAttribute('position');
  const around = Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i));
  const index = geometry.index!;
  return { around, faces: Array.from({ length: index.count / 3 }, (_, i) => [0, 1, 2].map((k) => around[index.getX(i * 3 + k)]!)) };
}

/** Points all over the faces that reach into a box, at most 0.15 m apart: a long bar has its corners far away. */
export function pointsIn(faces: readonly Vector3[][], low: Vector3, high: Vector3): Vector3[] {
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

/** The directions in which a level or slightly inclined look from `eye` meets nothing at all. */
export function closed(eye: Vector3, up: number, triangles: Vector3[][]): number[] {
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
