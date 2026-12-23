import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cross, len, mix, mul, norm, step, sub } from './hand-mesh.ts';
import type { V3 } from './hand-mesh.ts';

/** Shared helpers for the cockpit and its driver (metres, car-local). */

/** Light that reaches a point: how much of its colour is left (baked into the vertex colours). */
export type Shade = (p: V3, n: V3) => number;

/** Overall brightness of the cockpit: the pit's floodlight reaches it without shadows, so it is toned down. */
const LEVEL = 0.38;

/** Daylight falls through the glass from above, so the cockpit gets darker towards the floor and the rear. */
export const daylight: Shade = ([, y, z], n) => (0.16 + 0.84 * step(0.24, 0.62, y)) * (1 - 0.45 * step(-0.6, -0.15, z)) * (0.82 + 0.18 * n[1]);

/** Vertex-coloured, un-indexed and without UVs, so that all parts merge into one mesh. */
export function paint(source: BufferGeometry, hex: number, shade: Shade = daylight): BufferGeometry {
  if (!source.getAttribute('normal')) source.computeVertexNormals();
  const g = source.index ? source.toNonIndexed() : source;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  const c = new Color(hex);
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = LEVEL * shade([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)]);
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  return g;
}

export function join(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts, false);
  if (!g) throw new Error('geometry merge failed: attribute mismatch');
  return g;
}

/** Smooth surface over rows of points. `closed` joins the last column to the first, `flip` turns it inside out. */
export function sheet(rows: V3[][], closed = false, flip = false): BufferGeometry {
  const w = (rows[0] as V3[]).length;
  const idx: number[] = [];
  const points = rows.flat();
  /** Rows may shrink to a point: triangles without area are left out. */
  const add = (...t: [number, number, number]) => {
    const [a, b, c] = t.map((i) => points[i] as V3) as [V3, V3, V3];
    if (len(cross(sub(b, a), sub(c, a))) > 1e-10) idx.push(...t);
  };
  for (let i = 0; i < rows.length - 1; i++) {
    for (let k = 0; k < (closed ? w : w - 1); k++) {
      const [a, b] = [i * w + k, i * w + ((k + 1) % w)];
      const [c, d] = [a + w, b + w];
      if (flip) {
        add(a, c, b);
        add(b, c, d);
      } else {
        add(a, b, c);
        add(b, d, c);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Radius of a tube at each of its points: round, or flattened to [across, along `up`]. */
export type Girth = number | [number, number];

/**
 * Closed tube along a path. The rings stand on the bisectors, so bends keep their width; `up` fixes the
 * flat direction of oval sections. `loop` joins the end to the start.
 */
export function tube(path: V3[], girth: Girth | Girth[], seg = 8, up: V3 = [0, 0, 1], loop = false): BufferGeometry {
  const n = path.length;
  const at = (i: number) => path[loop ? (i + n) % n : Math.min(n - 1, Math.max(0, i))] as V3;
  const rows: V3[][] = path.map((p, i) => {
    const dir = norm(sub(at(i + 1), at(i - 1)));
    const x = norm(cross(up, dir));
    const y = cross(dir, x);
    const g = Array.isArray(girth) && girth.length === n && (n !== 2 || Array.isArray(girth[0])) ? (girth as Girth[])[i] as Girth : (girth as Girth);
    const [rx, ry] = typeof g === 'number' ? [g, g] : g;
    return Array.from({ length: seg }, (_, k): V3 => {
      const a = (k / seg) * Math.PI * 2;
      const [c, s] = [Math.cos(a) * rx, Math.sin(a) * ry];
      return [p[0] + x[0] * c + y[0] * s, p[1] + x[1] * c + y[1] * s, p[2] + x[2] * c + y[2] * s];
    });
  });
  if (loop) rows.push(rows[0] as V3[]);
  else {
    const end = (p: V3): V3[] => Array.from({ length: seg }, () => p);
    rows.unshift(end(at(0)));
    rows.push(end(at(n - 1)));
  }
  return sheet(rows, true);
}

/** Smooth curve through points (Catmull-Rom), `per` steps between two of them. */
export function curve(points: V3[], per = 4): V3[] {
  const out: V3[] = [];
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))] as V3;
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const a = mix(at(i), at(i + 1), t);
      const [m0, m1] = [mul(sub(at(i + 1), at(i - 1)), 0.5), mul(sub(at(i + 2), at(i)), 0.5)];
      const d = sub(at(i + 1), at(i));
      const h = t * (1 - t);
      // Hermite spline written as the straight line plus a bend.
      out.push([0, 1, 2].map((c) => (a[c] as number) + h * ((1 - t) * ((m0[c] as number) - (d[c] as number)) - t * ((m1[c] as number) - (d[c] as number)))) as V3);
    }
  }
  out.push(at(points.length - 1));
  return out;
}

export const triangleCount = (g: BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
