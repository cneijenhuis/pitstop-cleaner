import type { BufferGeometry } from 'three';
import { Float32BufferAttribute } from 'three';

/**
 * Un-indexed copy of a geometry with area-weighted vertex normals that are only shared between faces
 * less than `degrees` apart. Large panels stay flat right up to a rounded edge, small radii shade
 * smoothly, and real corners stay sharp. Zero-area triangles are dropped.
 */
export function creasedNormals(source: BufferGeometry, degrees: number): BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source;
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const limit = Math.cos((degrees * Math.PI) / 180);
  const faces: number[] = [];
  const normals: number[] = []; // area-weighted, per kept face
  for (let i = 0; i < p.count; i += 3) {
    const [ax, ay, az] = [p.getX(i), p.getY(i), p.getZ(i)];
    const [ux, uy, uz] = [p.getX(i + 1) - ax, p.getY(i + 1) - ay, p.getZ(i + 1) - az];
    const [vx, vy, vz] = [p.getX(i + 2) - ax, p.getY(i + 2) - ay, p.getZ(i + 2) - az];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    if (Math.hypot(...n) < 1e-9) continue;
    faces.push(i);
    normals.push(...n);
  }
  const key = (i: number) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  const around = new Map<string, number[]>();
  faces.forEach((i, f) => {
    for (let k = 0; k < 3; k++) {
      const id = key(i + k);
      const list = around.get(id);
      if (list) list.push(f);
      else around.set(id, [f]);
    }
  });
  const [pos, uvs, out]: [number[], number[], number[]] = [[], [], []];
  const at = (f: number) => [normals[f * 3], normals[f * 3 + 1], normals[f * 3 + 2]] as [number, number, number];
  faces.forEach((i, f) => {
    const n = at(f);
    const ln = Math.hypot(...n);
    for (let k = 0; k < 3; k++) {
      const s: [number, number, number] = [0, 0, 0];
      for (const o of around.get(key(i + k)) as number[]) {
        const m = at(o);
        if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < limit * ln * Math.hypot(...m)) continue;
        s[0] += m[0];
        s[1] += m[1];
        s[2] += m[2];
      }
      const l = Math.hypot(...s);
      out.push(s[0] / l, s[1] / l, s[2] / l);
      pos.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
      if (uv) uvs.push(uv.getX(i + k), uv.getY(i + k));
    }
  });
  const r = g.clone();
  r.setAttribute('position', new Float32BufferAttribute(pos, 3));
  r.setAttribute('normal', new Float32BufferAttribute(out, 3));
  if (uv) r.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return r;
}
