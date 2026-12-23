import { BufferAttribute, BufferGeometry } from 'three';

/** A smooth function over space; its sign says on which side of an edge a point lies. */
export type Field = (x: number, y: number, z: number) => number;

/** All attributes of one vertex in a row, the position first. */
type Vertex = number[];
type Triangle = [Vertex, Vertex, Vertex];

interface Layout {
  name: string;
  size: number;
}

function read(g: BufferGeometry) {
  const names = ['position', ...Object.keys(g.attributes).filter((n) => n !== 'position').sort()];
  const layout: Layout[] = names.map((name) => ({ name, size: g.getAttribute(name).itemSize }));
  const attributes = names.map((name) => g.getAttribute(name));
  const at = (i: number) => (g.index ? g.index.getX(i) : i);
  const triangle = (t: number): Triangle =>
    [0, 1, 2].map((k): Vertex => {
      const [i, v] = [at(t * 3 + k), [] as Vertex];
      for (const a of attributes) for (let c = 0; c < a.itemSize; c++) v.push(a.getComponent(i, c));
      return v;
    }) as Triangle;
  return { layout, triangle, count: (g.index ? g.index.count : g.getAttribute('position').count) / 3 };
}

function write(layout: Layout[], triangles: Triangle[]): BufferGeometry {
  const g = new BufferGeometry();
  let offset = 0;
  for (const { name, size } of layout) {
    const data = new Float32Array(triangles.length * 3 * size);
    let k = 0;
    for (const t of triangles) for (const v of t) for (let c = 0; c < size; c++) data[k++] = v[offset + c] as number;
    g.setAttribute(name, new BufferAttribute(data, size));
    offset += size;
  }
  return g;
}

/** Where a field changes sign between two vertices (0 at a, 1 at b); the field need not be linear. */
function crossing(a: Vertex, b: Vertex, field: Field, positive: boolean): number {
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 14; i++) {
    const k = (lo + hi) / 2;
    const [x, y, z] = [0, 1, 2].map((c) => (a[c] as number) + ((b[c] as number) - (a[c] as number)) * k) as [number, number, number];
    if (field(x, y, z) > 0 === positive) lo = k;
    else hi = k;
  }
  return (lo + hi) / 2;
}

/** Cut a triangle along the zero line of a field (straight within the triangle). */
function split(t: Triangle, field: Field): { inside: Triangle[]; outside: Triangle[] } {
  const d = t.map((v) => field(v[0] as number, v[1] as number, v[2] as number));
  if (d.every((v) => v > 0)) return { inside: [t], outside: [] };
  if (d.every((v) => v <= 0)) return { inside: [], outside: [t] };
  const rings: [Vertex[], Vertex[]] = [[], []];
  for (let i = 0; i < 3; i++) {
    const [a, b] = [t[i] as Vertex, t[(i + 1) % 3] as Vertex];
    const [da, db] = [d[i] as number, d[(i + 1) % 3] as number];
    (da > 0 ? rings[0] : rings[1]).push(a);
    if (da > 0 !== db > 0) {
      const k = crossing(a, b, field, da > 0);
      const m = a.map((v, c) => v + ((b[c] as number) - v) * k);
      rings[0].push(m);
      rings[1].push(m);
    }
  }
  const fan = (r: Vertex[]) => r.slice(2).map((v, i): Triangle => [r[0] as Vertex, r[i + 1] as Vertex, v]);
  return { inside: fan(rings[0]), outside: fan(rings[1]) };
}

/** The part of a surface where not every field is positive (put the cheapest field first); triangles away from the hole stay whole. */
export function cutHole(g: BufferGeometry, fields: readonly Field[]): BufferGeometry {
  const { layout, triangle, count } = read(g);
  const kept: Triangle[] = [];
  for (let i = 0; i < count; i++) {
    const t = triangle(i);
    let rest: Triangle[] = [t];
    const parts: Triangle[] = [];
    for (const f of fields) {
      const next: Triangle[] = [];
      for (const r of rest) {
        const { inside, outside } = split(r, f);
        next.push(...inside);
        parts.push(...outside);
      }
      rest = next;
      if (!rest.length) break;
    }
    kept.push(...(rest.length ? parts : [t]));
  }
  return write(layout, kept);
}

/** Split a surface along the zero line of a field, for a crisp change of paint. */
export function splitBy(g: BufferGeometry, field: Field): { inside: BufferGeometry; outside: BufferGeometry } {
  const { layout, triangle, count } = read(g);
  const parts = Array.from({ length: count }, (_, i) => split(triangle(i), field));
  return { inside: write(layout, parts.flatMap((p) => p.inside)), outside: write(layout, parts.flatMap((p) => p.outside)) };
}
