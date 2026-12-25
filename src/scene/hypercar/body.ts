import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import { CANOPY_START, canopyProfile, inGlass } from '../canopy.ts';
import { mergeAll, underCanopy } from '../car.ts';
import { cutHole, splitBy } from '../cut.ts';
import type { Field } from '../cut.ts';
import { loft, samples, track } from '../loft.ts';
import type { P2 } from '../loft.ts';
import { creasedNormals } from '../normals.ts';
import { FRONT_AXLE, REAR_AXLE } from '../wheels.ts';
import {
  CREST, FRONT_CUT, FRONT_FLOOR, FRONT_OPENING, FRONT_START, HOLLOW, HOOD_OUTLET, LOUVRES, REAR_OPENING, REAR_START, TAIL_END,
  frontSkin, hollowAt, openingField, rearFloor, rearSkin, smooth, tailEnd,
} from './form.ts';
import type { Skin, V3 } from './form.ts';
import { BAND, carbonUv, meshUv, project, sideUv } from './livery.ts';

/*
 * The painted bodywork of the Hypercar: the two skins of `form.ts` with their openings, the walls below them, the
 * canopy and the end plates of the wing.
 */

/** Rows of points, right half from the middle outwards, joined and mirrored; faces wind outwards. */
export function halves(rows: V3[][], flip = false): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = (rows[0] as V3[]).length;
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (const row of rows) for (const [x, y, z] of row) pos.push(side * x, y, z);
    for (let j = 1; j < rows.length; j++) {
      for (let i = 1; i < n; i++) {
        const [a, b, c, d] = [(j - 1) * n + i - 1, (j - 1) * n + i, j * n + i - 1, j * n + i].map((k) => base + k) as [number, number, number, number];
        if (side > 0 !== flip) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Shares of the half width; dense where the skin bends. The hood under the glass ends at `HOOD_COLUMNS`. */
const COLUMNS = [0, 0.09, 0.18, 0.26, 0.34, 0.41, 0.46, 0.5, 0.54, 0.58, 0.63, 0.68, 0.73, 0.78, 0.83, CREST, 0.895, 0.925, 0.95, 0.97, 0.986, 0.996, 1];
const HOOD_COLUMNS = 7;
/** The rear skin starts beside the engine cover. */
const REAR_COLUMNS = [0, 0.15, 0.27, 0.34, 0.385, 0.41, 0.425, 0.44, 0.455, 0.475, 0.5, 0.55, 0.61, 0.67, 0.73, 0.79, 0.84, CREST, 0.895, 0.925, 0.95, 0.97, 0.986, 0.996, 1];

const row = (s: Skin, w: number, us: readonly number[]) => us.map((u) => s.at(u, w));

const FRONT_ROWS = [
  FRONT_START, -2.462, -2.445, -2.42, -2.385, -2.34, -2.28, -2.21, -2.13, -2.05, -1.97, -1.89, -1.81, -1.73, -1.65, -1.57, -1.49, -1.41, -1.34, FRONT_CUT,
];
/** Rows of the arch's tail, as shares of its length. */
const TAIL_ROWS = [0, 0.25, 0.5, 0.75, 1];
const TAIL_COLUMNS = COLUMNS.filter((u) => u >= 0.5);
const tailRow = (t: number) => TAIL_COLUMNS.map((u) => frontSkin.at(u, FRONT_CUT + (tailEnd(u) - FRONT_CUT) * t));

const REAR_ROWS = [REAR_START, -1.12, -1.06, -0.98, ...samples(-0.88, 0.1, 0.16), ...samples(0.2, 2.2, 0.085), 2.3, 2.42, TAIL_END];

/** The rim of the front skin from the middle of the nose round the corner to the end of the arch. */
export function frontRimLine(from: number): V3[] {
  return [
    ...COLUMNS.filter((u) => u >= from).map((u) => frontSkin.at(u, FRONT_START)),
    ...FRONT_ROWS.slice(1).map((w) => frontSkin.at(1, w)),
    ...TAIL_ROWS.slice(1).map((t) => frontSkin.at(1, FRONT_CUT + (tailEnd(1) - FRONT_CUT) * t)),
  ];
}
/** Where the wall under the nose begins; between the two is the mouth. */
export const CHEEK = 0.62;

/** Lower edge of the nose between the cheeks, by x. */
export const chin = track([[0, 0.258], [0.28, 0.258], [0.36, 0.262], [0.5, 0.282], [CHEEK, 0.3]]);
const NOSE_X = [0, 0.1, 0.2, 0.28, 0.36, 0.43, 0.5, 0.58, CHEEK];
export const noseAt = (x: number): V3 => {
  // The rim of the skin at the very front; its shares of the width are the same as `x` over the width there.
  return frontSkin.at(x / (frontSkin.at(1, FRONT_START)[0]), FRONT_START);
};
/** The front of the nose below its rim. */
export const chinRow = (t: number, back: number, xs = NOSE_X) => xs.map((x): V3 => {
  const [px, y, z] = noseAt(x);
  return [px, y + (chin(x) - y) * t, z + back];
});

/** The front of the nose below its rim: closed in the middle, a lip under the ducts at its sides. */
function nose(): BufferGeometry[] {
  const middle = NOSE_X.filter((x) => x <= 0.36);
  const sides = NOSE_X.filter((x) => x >= 0.36);
  const lip = (dy: number, back: number) => sides.map((x): V3 => { const [px, , z] = noseAt(x); return [px, chin(x) + dy, z + back]; });
  return [
    halves([chinRow(1, 0.03, middle), chinRow(0.75, 0.008, middle), chinRow(0, 0, middle)]),
    halves([lip(0, 0.03), lip(0.007, 0.006), lip(0.018, 0.004), lip(0.024, 0.05)]),
  ];
}

/** A wall below a rim, down to `floor(x, z)`, in `n` steps. */
function wall(rim: V3[], floor: (z: number) => number, n: number): BufferGeometry {
  const rows = rim.map(([x, y, z]) => Array.from({ length: n + 1 }, (_, i): V3 => [x, y + (floor(z) - y) * (i / n), z]));
  return halves(rows);
}

/** Round a wheel, on the flank. */
const arch = (z0: number, y0: number, r: number): Field => (_, y, z) => r - Math.hypot(z - z0, y - y0);
export const FRONT_ARCH = 0.378;
export const REAR_ARCH = 0.38;

/** The skins and walls without paint; `skin` alone also makes the inside of the arches. */
function shell(): BufferGeometry {
  const front = halves(FRONT_ROWS.map((w) => row(frontSkin, w, COLUMNS)));
  // Beside the glass the hood narrows to the cabin and rolls down to the deck.
  const hood = halves(samples(FRONT_CUT, -0.72, 0.07).map((w) => {
    const k = 1 - 0.32 * smooth(FRONT_CUT, -0.85, w);
    const top = COLUMNS.slice(0, HOOD_COLUMNS).map((u): V3 => { const [x, , z] = frontSkin.at(u, w); return [x * k, frontSkin.top(x * k, z), z]; });
    const [x, y, z] = top.at(-1) as V3;
    const drop = smooth(FRONT_CUT, -1.15, w);
    return [...top, ...[[0.012, 0.006], [0.022, 0.022], [0.03, 0.06], [0.036, 0.13], [0.05, 0.21]].map(([dx, dy]): V3 => [x + (dx as number) * drop, y - (dy as number) * drop, z])];
  }));
  const tail = halves(TAIL_ROWS.map(tailRow));
  const rear = halves(REAR_ROWS.map((w) => row(rearSkin, w, REAR_COLUMNS)));
  const cheeks = wall(frontRimLine(CHEEK), () => FRONT_FLOOR, 4);
  const flank = wall(REAR_ROWS.map((w) => rearSkin.at(1, w)), rearFloor, 4);
  const hollow = halves(samples(HOLLOW.start, HOLLOW.end, 0.055).map((z) => [0, 0.2, 0.36, 0.44, 0.48, 0.515, 0.545, 0.575, HOLLOW.half].map((x) => hollowAt(x, z))));
  const g = mergeAll([front, hood, tail, rear, cheeks, flank, ...nose()]);
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  let s = creasedNormals(g, 40);
  s = cutHole(s, underCanopy(0));
  for (const o of [FRONT_OPENING, REAR_OPENING, HOOD_OUTLET]) s = cutHole(s, [openingField(o), (_, y) => y - 0.3]);
  for (const { inside } of LOUVRES) s = cutHole(s, inside);
  s = cutHole(s, [(x) => HOLLOW.half - Math.abs(x), (_, __, z) => z - HOLLOW.start, (_, __, z) => HOLLOW.lip - z]);
  s = cutHole(s, [(x) => Math.abs(x) - 0.9, arch(FRONT_AXLE.z, FRONT_AXLE.y + 0.012, FRONT_ARCH)]);
  s = cutHole(s, [(x) => Math.abs(x) - 0.9, arch(REAR_AXLE.z, REAR_AXLE.y + 0.012, REAR_ARCH)]);
  hollow.setAttribute('uv', new Float32BufferAttribute(new Float32Array(hollow.getAttribute('position').count * 2), 2));
  return mergeAll([s, creasedNormals(hollow, 40)]);
}

/** The inside of the arches: the same skin seen from below, a little further in. */
function inside(s: BufferGeometry): BufferGeometry {
  const near: Field = (x, _, z) => Math.min(Math.abs(x) - 0.5, Math.max(0.95 - Math.abs(z + 1.65), 0.75 - Math.abs(z - 1.6)));
  const g = splitBy(s, near).inside;
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const out: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    for (const k of [i, i + 2, i + 1]) out.push(p.getX(k) - n.getX(k) * 0.012, p.getY(k) - n.getY(k) * 0.012, p.getZ(k) - n.getZ(k) * 0.012);
  }
  const r = new BufferGeometry();
  r.setAttribute('position', new Float32BufferAttribute(out, 3));
  return r;
}

function canopy(): BufferGeometry {
  const d = loft(samples(CANOPY_START, 1.95, 0.075).map((z) => ({ z, cx: 0, profile: canopyProfile(z) })), { half: 22, capStart: true, capEnd: true });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
  g.setAttribute('uv', new Float32BufferAttribute(d.uvs, 2));
  g.setIndex(d.indices);
  // What lies below the deck is not seen, except through the openings of the arches.
  return cutHole(cutHole(creasedNormals(g, 44), [(x, y) => 0.44 + 0.2 * Math.max(0, Math.abs(x) - 0.4) - y, (_, __, z) => 1.4 - z]), inGlass);
}

/** Outline (z, y) of an end plate of the wing and its three slots. */
const PLATE: P2[] = [
  [1.47, 0.755], [1.6, 0.86], [1.97, 1.13], [2.01, 1.158], [2.06, 1.17], [2.46, 1.17], [2.49, 1.16], [2.5, 1.135], [2.5, 0.92], [2.485, 0.885],
  [2.33, 0.735], [2.3, 0.69], [2.31, 0.635], [2.2, 0.645], [2.0, 0.68], [1.8, 0.735], [1.6, 0.765],
];
const SLOTS: P2[][] = [[1.75, 1.93, 0.762], [1.91, 2.08, 0.728], [2.07, 2.22, 0.7]].map(([a, b, y]): P2[] => {
  const [z0, z1] = [a as number, b as number];
  return [[z0, y as number], [z1 + 0.03, 0.89], [z1 + 0.135, 0.89], [z0 + 0.1, (y as number) - 0.012]];
});
export const PLATE_X = 0.876;

/** A flat plate across the car with holes; `uv` by (z, y) and side. */
function plateGeometry(side: 1 | -1): BufferGeometry {
  const rings = [PLATE, ...SLOTS];
  const v = (r: P2[]) => r.map(([a, b]) => new Vector2(a, b));
  const all = rings.flat();
  const tris = ShapeUtils.triangulateShape(v(PLATE), SLOTS.map(v)) as [number, number, number][];
  const pos: number[] = [];
  const uv: number[] = [];
  const tri = (face: number, ...ps: [P2, number][]) => {
    const [a, b, c] = ps.map(([[z, y], x]): V3 => [x, y, z]) as [V3, V3, V3];
    // Wind so that the normal points along `face` in x (or, for an edge, as given).
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    for (const p of face && nx * face < 0 ? [a, c, b] : [a, b, c]) {
      pos.push(...p);
      // The side towards the other plate is read from there.
      uv.push(...sideUv(face === -side ? (-side as 1 | -1) : side, p[2], p[1]));
    }
  };
  const [xi, xo] = [side * (PLATE_X - 0.006), side * (PLATE_X + 0.006)];
  for (const [x, face] of [[xo, side], [xi, -side]] as P2[]) {
    for (const [a, b, c] of tris) tri(face, [all[a] as P2, x], [all[b] as P2, x], [all[c] as P2, x]);
  }
  for (const r of rings) {
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length] as P2;
      for (const [a, b] of [[xo, xi], [xi, xo]] as P2[]) {
        tri(0, [p, a], [q, a], [p, b]);
        tri(0, [q, a], [q, b], [p, b]);
      }
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  // Bare carbon where the plate stands on the arch: its place in the atlas belongs to the flank there.
  const { inside, outside } = splitBy(creasedNormals(g, 30), (_, y) => y - 0.8);
  const uvs = outside.getAttribute('uv');
  for (let i = 0; i < uvs.count; i++) uvs.setXY(i, ...carbonUv());
  return mergeAll([inside, outside]);
}

/** The mesh vents in the cowl along the foot of the glass, a few millimetres off it; right one: x from, x to, and its edges by x. */
export const VENT = {
  x0: 0.052, x1: 0.262,
  front: track([[0.05, -1.428], [0.12, -1.43], [0.2, -1.408], [0.265, -1.35]]),
  back: track([[0.05, -1.366], [0.12, -1.358], [0.2, -1.333], [0.265, -1.297]]),
};
function meshVents(): BufferGeometry {
  const parts = ([1, -1] as const).map((side) => {
    const xs = Array.from({ length: 8 }, (_, i) => VENT.x0 + ((VENT.x1 - VENT.x0) * i) / 7);
    const at = (x: number, t: number): V3 => { const z = VENT.front(x) + (VENT.back(x) - VENT.front(x)) * t; return [side * x, frontSkin.top(x, z) + 0.0025, z]; };
    const pos: number[] = [];
    const uv: number[] = [];
    for (let i = 1; i < xs.length; i++) {
      const [a, b] = [xs[i - 1] as number, xs[i] as number];
      const [p, q, r, s] = [at(a, 0), at(b, 0), at(a, 1), at(b, 1)];
      for (const v of side > 0 ? [p, r, q, q, r, s] : [p, q, r, q, s, r]) {
        pos.push(...v);
        uv.push(...meshUv(Math.abs(v[0]), v[2]));
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  });
  return mergeAll(parts);
}

export function bodywork(): { body: BufferGeometry; inside: BufferGeometry } {
  const s = shell();
  const lined = inside(s);
  const roof = splitBy(canopy(), BAND);
  return { body: mergeAll([project(s), meshVents(), project(roof.outside), project(roof.inside, 'band'), plateGeometry(1), plateGeometry(-1)]), inside: lined };
}
