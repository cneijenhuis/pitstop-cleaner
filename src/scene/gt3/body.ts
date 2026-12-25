import { BufferGeometry, Float32BufferAttribute } from 'three';
import { carShape } from '../../cars/current.ts';
import { mergeAll } from '../car.ts';
import type { P2 } from '../loft.ts';
import { GLASS, GLASS_LIFT, SEAL_LIP, coneAtZ, conePoint, glassNormal, glassPoint, sealOutline } from '../windscreen.ts';
import { gt3Pack } from './data.ts';
import { blackUv, bodyUv, carbonUv, paneUv, viewOf } from './livery.ts';
import type { PackedPart } from './pack.ts';
import { partOf, shape } from './pieces.ts';

/*
 * The painted bodywork of the GT3 from the packed mesh, its windows, and the black border between our windscreen and
 * the opening in the body.
 */

/** Colours that darken the livery by how little sky a vertex sees; `floor` in the deepest gap. */
const shadeOf = (light: number, floor = 0.12) => floor + (1 - floor) * Math.min(1, light * 1.12) ** 1.4;

/** Faces that see less sky than this are black, not painted: gaps, the arches behind the wheels, the ends of ducts. */
const DARK = 0.27;
/** Radius of the arches: what lies within it and faces the wheel is their lining. */
const ARCH = 0.5;
function dark({ positions: p, normals: n, light, indices }: PackedPart, i: number): boolean {
  const mean = (a: Float32Array, size: number, k: number) => (a[indices[i]! * size + k]! + a[indices[i + 1]! * size + k]! + a[indices[i + 2]! * size + k]!) / 3;
  if (mean(light, 1, 0) < DARK) return true;
  const [x, y, z] = [mean(p, 3, 0), mean(p, 3, 1), mean(p, 3, 2)];
  // The back wall of the big inlet in the nose, behind its grille.
  if (y < 0.34 && z < -1.6 && z > -2.12 && Math.abs(x) < 0.62 && mean(n, 3, 2) < -0.5) return true;
  return [carShape().front, carShape().rear].some((axle) => {
    const far = Math.hypot(y - axle.y, z - axle.z);
    if (far > ARCH) return false;
    // Towards the axle, or the wall behind the wheel.
    return mean(n, 3, 1) * (axle.y - y) + mean(n, 3, 2) * (axle.z - z) > 0.3 * far || Math.abs(x) < axle.x - 0.15 && mean(n, 3, 0) * x > 0.5 * Math.abs(x);
  });
}

/** The black faces of the body. They are drawn without light: any sheen turns black into grey, and the arches look open. */
export function shadows(): BufferGeometry {
  const part = partOf('body');
  const g = shape('body');
  g.setIndex(Array.from(part.indices).filter((_, i) => dark(part, i - (i % 3))));
  return g;
}

/** The recess behind the exhaust and the back wall of the inlet in the flank: carbon, not paint. */
const recess = (x: number, y: number, z: number) => (z > 1.9 && y < 0.475 && Math.abs(x) < 0.64) || (z > 0.56 && z < 0.86 && y > 0.4 && y < 0.79 && Math.abs(x) > 0.8 && Math.abs(x) < 0.925);

/** One part with places in the atlas. A face takes its view as a whole, so vertices between two views are doubled. */
function painted(name: string, uv?: (y: number) => [number, number]): BufferGeometry {
  const part = partOf(name);
  const { positions: p, normals: n, light, indices } = part;
  const pos: number[] = [];
  const nor: number[] = [];
  const uvs: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const made = new Map<number, number>();
  for (let i = 0; i < indices.length; i += 3) {
    if (name === 'body' && dark(part, i)) continue;
    const corners = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    const sum = (a: Float32Array, k: number) => corners.reduce((s, v) => s + a[v * 3 + k]!, 0);
    const bare = name === 'body' && recess(sum(p, 0) / 3, sum(p, 1) / 3, sum(p, 2) / 3);
    const view = uv || bare ? 0 : viewOf(sum(p, 0), [sum(n, 0), sum(n, 1), sum(n, 2)]);
    for (const v of corners) {
      const key = v * 4 + (bare ? 3 : view + 1);
      let at = made.get(key);
      if (at === undefined) {
        made.set(key, (at = pos.length / 3));
        const [x, y, z] = [p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!];
        pos.push(x, y, z);
        nor.push(n[v * 3]!, n[v * 3 + 1]!, n[v * 3 + 2]!);
        uvs.push(...(uv ? uv(y) : bare ? carbonUv() : bodyUv(view, x, y, z)));
        const k = shadeOf(light[v]!);
        col.push(k, k, k);
      }
      idx.push(at);
    }
  }
  return surfaceOf(pos, nor, uvs, col, idx);
}

function surfaceOf(pos: number[], nor: number[], uvs: number[], col: number[], idx: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** The angle around the section at which the cone passes over (x, z). */
export function coneOver(x: number, z: number): number {
  let [lo, hi] = [0, 1.35];
  const ax = Math.abs(x);
  for (let i = 0; i < 30; i++) {
    const phi = (lo + hi) / 2;
    if (conePoint(phi, coneAtZ(phi, z)).x < ax) lo = phi;
    else hi = phi;
  }
  return Math.sign(x) * lo;
}

/** The whole edge of the opening from above (x, z), once around. */
export function openingEdge(): P2[] {
  const half = gt3Pack().opening.map(([x, , z]): P2 => [x, z]);
  return [...half, ...half.slice(1, -1).reverse().map(([x, z]): P2 => [-x, z])];
}

/** Where a closed line is met from `centre` in the direction of `to`, seen from above. */
function reachTo(edge: P2[], centre: P2, to: P2): P2 {
  const [dx, dz] = [to[0] - centre[0], to[1] - centre[1]];
  let best = Infinity;
  edge.forEach(([ax, az], i) => {
    const [bx, bz] = edge[(i + 1) % edge.length]!;
    const [ex, ez] = [bx - ax, bz - az];
    const det = dx * ez - dz * ex;
    if (Math.abs(det) < 1e-12) return;
    const [qx, qz] = [ax - centre[0], az - centre[1]];
    const t = (qx * ez - qz * ex) / det;
    const u = (qx * dz - qz * dx) / det;
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.min(best, t);
  });
  return [centre[0] + dx * best, centre[1] + dz * best];
}

/** How far the border lies over the bodywork around the opening (m). */
const OVER = 0.008;

/**
 * The black border: like the print around a real windscreen it lies in one surface with the glass, from its visible
 * edge out to the opening, and closes on the bodywork all around.
 */
export function border(): BufferGeometry {
  const glass = sealOutline(-SEAL_LIP).slice(1).map(([s, t]): P2 => {
    const { x, z } = glassPoint(s, t);
    return [x, z];
  });
  const edge = openingEdge();
  const centre: P2 = [0, GLASS.base.z + (GLASS.length * Math.cos(GLASS.rake)) / 2];
  // All the corners of both lines, by their direction from the middle, and once around.
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]): P2 => [glassPoint(s!, t!).x, glassPoint(s!, t!).z]);
  const turn = ([x, z]: P2) => Math.atan2(x, z - centre[1]);
  const around = [...edge, ...corners].sort((a, b) => turn(a) - turn(b));
  around.push(around[0]!);
  const inner = around.map((p) => reachTo(glass, centre, p));
  // Across: how far from the glass's edge to beyond the opening, and the height above the cone.
  const across: [k: number, lift: number][] = [[0, GLASS_LIFT + 0.0012], [0.4, GLASS_LIFT + 0.002], [0.8, GLASS_LIFT], [1, 0.001]];
  const pos: number[] = [];
  const nor: number[] = [];
  for (const [k, lift] of across) {
    for (const p of inner) {
      const [ox, oz] = reachTo(edge, centre, p);
      const far = Math.hypot(ox - centre[0], oz - centre[1]);
      const grow = 1 + OVER / far;
      const to: P2 = [centre[0] + (ox - centre[0]) * grow, centre[1] + (oz - centre[1]) * grow];
      const [x, z] = [p[0] + (to[0] - p[0]) * k, p[1] + (to[1] - p[1]) * k];
      const phi = coneOver(x, z);
      const q = conePoint(phi, coneAtZ(phi, z));
      const n = glassNormal(phi);
      pos.push(q.x + n.x * lift, q.y + n.y * lift, q.z + n.z * lift);
      nor.push(n.x, n.y, n.z);
    }
  }
  const w = inner.length;
  const idx: number[] = [];
  for (let j = 0; j < across.length - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      const [a, b, c, d] = [j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1];
      idx.push(a, c, b, b, c, d);
    }
  }
  const count = pos.length / 3;
  return surfaceOf(pos, nor, Array.from({ length: count }, blackUv).flat(), new Array<number>(count * 3).fill(1), idx);
}

export const bodywork = (): BufferGeometry => mergeAll([painted('body'), painted('mirror'), painted('pane', paneUv), border()]);

