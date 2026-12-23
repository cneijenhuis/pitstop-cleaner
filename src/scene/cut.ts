import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from 'three';

/** A smooth function over space; its sign says on which side of an edge a point lies. */
export type Field = (x: number, y: number, z: number) => number;

/** All attributes of one vertex in a row, the position first. */
type Vertex = number[];
type Triangle = [Vertex, Vertex, Vertex];

interface Layout {
  name: string;
  size: number;
}

function read(g: BufferGeometry): { layout: Layout[]; triangles: Triangle[] } {
  const names = ['position', ...Object.keys(g.attributes).filter((n) => n !== 'position').sort()];
  const layout = names.map((name) => ({ name, size: g.getAttribute(name).itemSize }));
  const vertex = (i: number): Vertex => layout.flatMap(({ name, size }) => Array.from({ length: size }, (_, c) => g.getAttribute(name).getComponent(i, c)));
  const count = g.index ? g.index.count : g.getAttribute('position').count;
  const at = (i: number) => vertex(g.index ? g.index.getX(i) : i);
  const triangles: Triangle[] = [];
  for (let i = 0; i < count; i += 3) triangles.push([at(i), at(i + 1), at(i + 2)]);
  return { layout, triangles };
}

function write(layout: Layout[], triangles: Triangle[]): BufferGeometry {
  const g = new BufferGeometry();
  let offset = 0;
  for (const { name, size } of layout) {
    const from = offset;
    const data = triangles.flatMap((t) => t.flatMap((v) => v.slice(from, from + size)));
    g.setAttribute(name, new Float32BufferAttribute(data, size) as BufferAttribute);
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

/** The part of a surface where not every field is positive; triangles away from the hole stay whole. */
export function cutHole(g: BufferGeometry, fields: readonly Field[]): BufferGeometry {
  const { layout, triangles } = read(g);
  const kept: Triangle[] = [];
  for (const t of triangles) {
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
  const { layout, triangles } = read(g);
  const parts = triangles.map((t) => split(t, field));
  return { inside: write(layout, parts.flatMap((p) => p.inside)), outside: write(layout, parts.flatMap((p) => p.outside)) };
}
