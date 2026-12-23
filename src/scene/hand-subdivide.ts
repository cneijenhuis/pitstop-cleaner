/** One Catmull-Clark step as fixed weights, so a posed control cage becomes a smooth skin cheaply. */
export interface Cage {
  /** Number of control points. */
  count: number;
  /** Quads, counter-clockwise from outside. */
  quads: [number, number, number, number][];
  /** uv of every quad corner. */
  uvs: [number, number][][];
}

export interface Subdivision {
  /** Number of smooth points. */
  count: number;
  /** For smooth point i the weights are entries start[i]..start[i + 1] of `from` and `weight`. */
  start: Int32Array;
  from: Int32Array;
  weight: Float32Array;
  /** Render vertices: a smooth point per distinct uv. */
  point: Int32Array;
  uv: Float32Array;
  /** Triangles over smooth points and over render vertices. */
  pointIndex: Int32Array;
  index: Uint16Array;
  /** Smooth points of every control quad: corner, edge, corner, edge, ... and the middle last. */
  quadPoints: number[][];
}

type Weights = Map<number, number>;

export function subdivide(cage: Cage): Subdivision {
  const pts: Weights[] = [];
  const scaled = (parts: [Weights | number, number][]): Weights => {
    const out: Weights = new Map();
    for (const [p, w] of parts) {
      if (typeof p === 'number') out.set(p, (out.get(p) ?? 0) + w);
      else for (const [k, v] of p) out.set(k, (out.get(k) ?? 0) + v * w);
    }
    return out;
  };

  const faceOf: Weights[] = cage.quads.map((q) => scaled(q.map((v) => [v, 0.25])));
  const edges = new Map<string, { a: number; b: number; faces: number[]; id: number }>();
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  cage.quads.forEach((q, f) => {
    for (let k = 0; k < 4; k++) {
      const a = q[k] as number;
      const b = q[(k + 1) % 4] as number;
      const e = edges.get(key(a, b));
      if (e) e.faces.push(f);
      else edges.set(key(a, b), { a, b, faces: [f], id: 0 });
    }
  });
  const facesAt: number[][] = Array.from({ length: cage.count }, () => []);
  cage.quads.forEach((q, f) => q.forEach((v) => (facesAt[v] as number[]).push(f)));
  const edgesAt: { a: number; b: number; faces: number[] }[][] = Array.from({ length: cage.count }, () => []);
  for (const e of edges.values()) {
    (edgesAt[e.a] as unknown[]).push(e);
    (edgesAt[e.b] as unknown[]).push(e);
  }

  // Corner points: ids 0..count-1 (unused control points keep an empty slot).
  for (let v = 0; v < cage.count; v++) {
    const es = edgesAt[v] as { a: number; b: number; faces: number[] }[];
    const fs = facesAt[v] as number[];
    const rim = es.filter((e) => e.faces.length === 1);
    if (!fs.length) pts.push(scaled([[v, 1]]));
    else if (rim.length) {
      pts.push(scaled([[v, 0.75], ...rim.map((e): [number, number] => [e.a === v ? e.b : e.a, 0.25 / rim.length])]));
    } else {
      const n = fs.length;
      pts.push(
        scaled([
          [v, (n - 3) / n],
          ...fs.map((f): [Weights, number] => [faceOf[f] as Weights, 1 / (n * n)]),
          ...es.flatMap((e): [number, number][] => [[e.a, 1 / (n * n)], [e.b, 1 / (n * n)]]),
        ]),
      );
    }
  }
  for (const e of edges.values()) {
    e.id = pts.length;
    if (e.faces.length === 1) pts.push(scaled([[e.a, 0.5], [e.b, 0.5]]));
    else pts.push(scaled([[e.a, 0.25], [e.b, 0.25], ...e.faces.map((f): [Weights, number] => [faceOf[f] as Weights, 0.25])]));
  }
  const faceId = faceOf.map((w) => pts.push(w) - 1);

  const verts = new Map<string, number>();
  const point: number[] = [];
  const uv: number[] = [];
  const quadPoints: number[][] = [];
  const index: number[] = [];
  const pointIndex: number[] = [];
  cage.quads.forEach((q, f) => {
    const t = cage.uvs[f] as [number, number][];
    const mid = (a: number, b: number): [number, number] => {
      const p = t[a] as [number, number];
      const r = t[b] as [number, number];
      return [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2];
    };
    const centre: [number, number] = [
      t.reduce((s, p) => s + p[0], 0) / 4,
      t.reduce((s, p) => s + p[1], 0) / 4,
    ];
    const vert = (p: number, st: [number, number]): number => {
      const k = `${p}|${st[0].toFixed(5)}|${st[1].toFixed(5)}`;
      let id = verts.get(k);
      if (id === undefined) {
        id = point.length;
        verts.set(k, id);
        point.push(p);
        uv.push(st[0], st[1]);
      }
      return id;
    };
    const eid = (k: number) => (edges.get(key(q[k] as number, q[(k + 1) % 4] as number)) as { id: number }).id;
    quadPoints.push([...[0, 1, 2, 3].flatMap((k) => [q[k] as number, eid(k)]), faceId[f] as number]);
    for (let k = 0; k < 4; k++) {
      const prev = (k + 3) % 4;
      const c: [number, [number, number]][] = [
        [q[k] as number, t[k] as [number, number]],
        [eid(k), mid(k, (k + 1) % 4)],
        [faceId[f] as number, centre],
        [eid(prev), mid(prev, k)],
      ];
      const r = c.map(([p, st]) => vert(p, st)) as [number, number, number, number];
      const p = c.map(([v]) => v) as [number, number, number, number];
      index.push(r[0], r[1], r[2], r[0], r[2], r[3]);
      pointIndex.push(p[0], p[1], p[2], p[0], p[2], p[3]);
    }
  });

  const start = new Int32Array(pts.length + 1);
  const from: number[] = [];
  const weight: number[] = [];
  pts.forEach((w, i) => {
    for (const [k, v] of w) {
      from.push(k);
      weight.push(v);
    }
    start[i + 1] = from.length;
  });
  return {
    count: pts.length,
    start,
    from: Int32Array.from(from),
    weight: Float32Array.from(weight),
    point: Int32Array.from(point),
    uv: Float32Array.from(uv),
    pointIndex: Int32Array.from(pointIndex),
    index: Uint16Array.from(index),
    quadPoints,
  };
}

/** Smooth points for the current cage positions. */
export function applySubdivision(s: Subdivision, cage: ArrayLike<number>, out: Float32Array): void {
  for (let i = 0; i < s.count; i++) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let e = s.start[i] as number; e < (s.start[i + 1] as number); e++) {
      const k = (s.from[e] as number) * 3;
      const w = s.weight[e] as number;
      x += (cage[k] as number) * w;
      y += (cage[k + 1] as number) * w;
      z += (cage[k + 2] as number) * w;
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
}
