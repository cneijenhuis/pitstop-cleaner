import { CLOTH_CORNER, CLOTH_LENGTH, CLOTH_WIDTH } from '../tools/values.ts';
import { openness } from './hand-glove.ts';
import { add, at, clamp01, cross, dot, into, mul, norm, num, rawMesh, rgb, smoothNormals, step, sub } from './hand-mesh.ts';
import type { RawMesh, V3 } from './hand-mesh.ts';
import { BOTTLE_IN_HAND, GRIP_HEIGHT } from './hand-poses.ts';
import type { Capsule } from './hand-skeleton.ts';

/** The glass under the flat hand, in hand coordinates (mm): its height at the wrist and its slope to the fingertips. */
export const CLOTH = { glass: -31, slope: -0.059 };

/*
 * The microfibre cloth (mm, left-hand coordinates: mirror it with the hand) as one closed skin around a folded
 * cloth of three plies, so that no tilt ever shows a gap. Every vertex has two places: bunched in the fist, with
 * pleated ends hanging out on both sides, and spread flat on the glass with the outline that is wiped.
 */

/** Even steps with a finer row near both ends, for the rounded rim. */
const spaced = (n: number, rim: number[]): number[] => {
  const last = rim[rim.length - 1] as number;
  const mid = Array.from({ length: n }, (_, i) => num(last, 1 - last, (i + 1) / (n + 1)));
  return [...rim, ...mid, ...[...rim].reverse().map((v) => 1 - v)];
};
/** Places across the cloth (over the pleats) and along it (through the fist). */
const ACROSS = spaced(27, [0, 0.03, 0.065]);
const ALONG = [
  0, 0.008, 0.03, 0.06, 0.095, 0.13, 0.165, 0.2, 0.235, 0.27, 0.3, 0.335, 0.4, 0.47, 0.55, 0.58, 0.61, 0.645, 0.685, 0.73, 0.775, 0.82, 0.865,
  0.905, 0.94, 0.97, 0.992, 1,
];
/** The rim: three rounded plies with a groove between them. Height in the stack, inset (mm) and shade. */
const RIM: [height: number, inset: number, shade: number][] = [
  [0.5, 1, 0.98], [0.33, 0, 1], [0.17, 1.3, 0.55], [0, 0, 0.92], [-0.17, 1.3, 0.55], [-0.33, 0, 0.85], [-0.5, 1, 0.75],
];

/** Half the width of the flat cloth, `along` mm from its middle: the rounded rectangle of the wipe. */
export function flatHalf(along: number): number {
  const corner = Math.abs(along) - (CLOTH_WIDTH / 2 - CLOTH_CORNER);
  const half = CLOTH_LENGTH / 2;
  return corner <= 0 ? half : half - CLOTH_CORNER + Math.sqrt(Math.max(0, CLOTH_CORNER ** 2 - corner ** 2));
}

/** Thickness of the cloth pressed on the glass and hanging in the hand. */
const PRESSED = 4.8;
const LOOSE = 5;

/** Flat on the glass. Soft waves that look the same half a turn on, as the cloth itself does. */
function flatPoint(u: number, t: number, height: number, inset: number): V3 {
  const along = (t - 0.5) * CLOTH_WIDTH;
  const half = flatHalf(along);
  const across = (u * 2 - 1) * half;
  // Inwards, square to the outline: from the nearest point inside the rounded corners.
  const core: V3 = [
    Math.min(CLOTH_LENGTH / 2 - CLOTH_CORNER, Math.max(CLOTH_CORNER - CLOTH_LENGTH / 2, across)),
    Math.min(CLOTH_WIDTH / 2 - CLOTH_CORNER, Math.max(CLOTH_CORNER - CLOTH_WIDTH / 2, along)),
    0,
  ];
  const out = norm(sub([across, along, 0], core));
  const rim = clamp01(Math.min((CLOTH_WIDTH / 2 - Math.abs(along)) / 12, (half - Math.abs(across)) / 12));
  const waves = Math.cos(along * 0.075 + across * 0.05) * Math.cos(across * 0.09 - along * 0.02);
  const top = height >= 0.5 ? 1.3 * (1 + waves) * rim : 0;
  return [across - out[0] * inset, along - out[1] * inset, (height + 0.5) * PRESSED + top];
}

/** The hollow of the fist: the cloth goes through it along `y`, towards the thumb. */
const HOLLOW = { ...BOTTLE_IN_HAND, o: at(BOTTLE_IN_HAND, 0, GRIP_HEIGHT, 0) };
/** Middle of the fist in hand coordinates. */
export const FIST: V3 = HOLLOW.o;

/** One loose end: where it leaves the fist, how long it hangs, how wide it opens and how soon it gives in to its weight. */
interface End {
  from: number;
  length: number;
  half: number;
  depth: number;
  pleats: number;
  phase: number;
  /** Millimetres after which it hangs. */
  stiff: number;
  /** Extra length of the two corners. */
  corners: [number, number];
}
const TUFT: End = { from: 33, length: 90, half: 50, depth: 10, pleats: 1.3, phase: 2.4, stiff: 40, corners: [0.5, 0.05] };
const TAIL: End = { from: -56, length: 118, half: 50, depth: 12, pleats: 2.5, phase: 2.2, stiff: 24, corners: [0.3, -0.06] };
/** Share of the cloth's length that is the tuft at the thumb, and that ends where the tail starts. */
const SHARE: [number, number] = [0.33, 0.55];
/** Half width and depth of the cloth squeezed in the fist. */
const SQUEEZED = 14;

/** Which way is down and where the player's eye is for the hand at rest (unit vectors in hand coordinates). */
export interface Hang {
  down: V3;
  eye: V3;
}

interface Station {
  p: V3;
  /** Direction towards the tail, across and up out of the cloth. */
  dir: V3;
  side: V3;
  up: V3;
  /** Millimetres out of the fist, 0 inside. */
  out: number;
}

/** The middle line of the cloth outside the fist: straight out at first, then bending down. */
function hanging(end: End, sign: number, hang: Hang, reach: number): Station {
  const axis = mul(HOLLOW.y, sign);
  const n = 24;
  let p = at(HOLLOW, 0, end.from, 0);
  let dir = axis;
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) / n) * reach;
    const fall = 1 - Math.exp(-((s / end.stiff) ** 1.6));
    dir = norm(add(mul(axis, 1 - fall), mul(hang.down, fall * 1.15)));
    p = add(p, mul(dir, reach / n));
  }
  return { p, dir, side: [0, 0, 0], up: [0, 0, 0], out: reach };
}

/** A pleat with one steep flank. */
const fold = (a: number) => Math.sin(a + 0.55 * Math.sin(a));

/** A place on the middle surface of the bunched cloth. */
function bunchPoint(u: number, t: number, hang: Hang): { p: V3; crest: number; out: number } {
  const w = u * 2 - 1;
  let st: Station;
  let end: End;
  if (t < SHARE[0]) {
    end = TUFT;
    const long = 1 + end.corners[0] * step(0.2, 1, -w) + end.corners[1] * step(0.2, 1, w) + 0.07 * Math.sin(w * 6 + end.phase);
    st = hanging(end, 1, hang, (1 - t / SHARE[0]) * end.length * long);
    st.dir = mul(st.dir, -1);
  } else if (t > SHARE[1]) {
    end = TAIL;
    const long = 1 + end.corners[0] * step(0.2, 1, -w) + end.corners[1] * step(0.2, 1, w) + 0.07 * Math.sin(w * 6 + end.phase);
    st = hanging(end, -1, hang, ((t - SHARE[1]) / (1 - SHARE[1])) * end.length * long);
  } else {
    const k = (t - SHARE[0]) / (SHARE[1] - SHARE[0]);
    end = k < 0.5 ? TUFT : TAIL;
    st = { p: at(HOLLOW, 0, num(TUFT.from, TAIL.from, k), 0), dir: mul(HOLLOW.y, -1), side: [0, 0, 0], up: [0, 0, 0], out: 0 };
  }
  // The pleats lie open towards the player.
  st.side = norm(cross(hang.eye, st.dir));
  st.up = cross(st.dir, st.side);
  const open = 1 - Math.exp(-((st.out / (end.length * 0.5)) ** 1.5));
  const half = num(SQUEEZED, end.half, open) * (1 + 0.05 * Math.sin(t * 23 + 1));
  // Inside the fist the folds stay within a round bundle.
  const bundle = SQUEEZED * Math.sqrt(Math.max(0.05, 1 - w * w * 0.95));
  const depth = num(bundle, end.depth * (1 - 0.35 * Math.abs(w)), open);
  // Going through the fist, one set of pleats turns into the other.
  const swap = step(0.38, 0.5, t);
  const wave = (e: End) => fold(w * Math.PI * e.pleats + e.phase + st.out * 0.012) + 0.3 * Math.sin(w * 11 + e.phase * 3 - st.out * 0.02);
  const crest = num(wave(TUFT), wave(TAIL), swap);
  const p = add(add(st.p, mul(st.side, w * half)), mul(st.up, crest * depth - open * 9 * w * w));
  return { p, crest, out: st.out };
}

const COLOR = 0xffd052;

export interface ClothMesh extends RawMesh {
  /** Normals of the bunched cloth (`pos`), whose colours `col` hold the shade of the fist and the pleats. */
  nor: Float32Array;
  /** The same vertices spread flat: across and along the cloth from its middle, and height above the glass. */
  flat: number[];
  /** Vertex colours of the flat cloth, without the shade of the hand. */
  plain: number[];
  /** How freely a vertex swings: 0 in the fist to 1 at the end of the tail. */
  loose: number[];
}

export function clothMesh(fist: readonly Capsule[], hang: Hang): ClothMesh {
  const nu = ACROSS.length;
  const nt = ALONG.length;
  const surface = ALONG.map((t) => ACROSS.map((u) => bunchPoint(u, t, hang)));
  const point = (r: number, k: number): V3 => (surface[Math.min(nt - 1, Math.max(0, r))] as { p: V3 }[])[Math.min(nu - 1, Math.max(0, k))]!.p;
  const m = rawMesh();
  const flat: number[] = [];
  const plain: number[] = [];
  const loose: number[] = [];
  const base = rgb(COLOR);

  /** One vertex on grid place (row, column) at a height in the stack; `inset` counts for the rim only. */
  const vertex = (r: number, k: number, height: number, inset: number, shade: number): number => {
    const u = ACROSS[k] as number;
    const t = ALONG[r] as number;
    const s = (surface[r] as (typeof surface)[number])[k] as (typeof surface)[number][number];
    const du = norm(sub(point(r, k + 1), point(r, k - 1)));
    const dt = norm(sub(point(r + 1, k), point(r - 1, k)));
    const n = norm(cross(du, dt));
    // Out of the cloth at its rim.
    const edge = add(mul(du, k === 0 ? -1 : k === nu - 1 ? 1 : 0), mul(dt, r === 0 ? -1 : r === nt - 1 ? 1 : 0));
    const p = add(add(s.p, mul(n, height * LOOSE)), mul(edge, -inset));
    m.pos.push(...p);
    m.uv.push(u, t);
    // The hidden side of a pleat lies in the shade.
    const relief = num(0.7, 1.12, clamp01(0.5 + (s.crest * Math.sign(height || 1)) / 2.1));
    m.col.push(...mul(base, shade * relief));
    flat.push(...flatPoint(u, t, height, inset));
    plain.push(...mul(base, shade));
    loose.push((s.out / (TAIL.length * 1.3)) ** 1.5);
    return m.pos.length / 3 - 1;
  };

  for (const height of [0.5, -0.5]) {
    const first = m.pos.length / 3;
    for (let r = 0; r < nt; r++) {
      for (let k = 0; k < nu; k++) vertex(r, k, height, r === 0 || k === 0 || r === nt - 1 || k === nu - 1 ? 1 : 0, 1);
    }
    for (let r = 0; r < nt - 1; r++) {
      for (let k = 0; k < nu - 1; k++) {
        const a = first + r * nu + k;
        if (height > 0) m.idx.push(a, a + 1, a + nu + 1, a, a + nu + 1, a + nu);
        else m.idx.push(a, a + nu + 1, a + 1, a, a + nu, a + nu + 1);
      }
    }
  }
  const loop: [number, number][] = [
    ...Array.from({ length: nu - 1 }, (_, k): [number, number] => [0, k]),
    ...Array.from({ length: nt - 1 }, (_, r): [number, number] => [r, nu - 1]),
    ...Array.from({ length: nu - 1 }, (_, k): [number, number] => [nt - 1, nu - 1 - k]),
    ...Array.from({ length: nt - 1 }, (_, r): [number, number] => [nt - 1 - r, 0]),
  ];
  const first = m.pos.length / 3;
  for (const [height, inset, shade] of RIM) for (const [r, k] of loop) vertex(r, k, height, inset, shade);
  for (let h = 0; h < RIM.length - 1; h++) {
    for (let i = 0; i < loop.length; i++) {
      const a = first + h * loop.length + i;
      const b = first + h * loop.length + ((i + 1) % loop.length);
      m.idx.push(a, a + loop.length, b + loop.length, a, b + loop.length, b);
    }
  }

  const nor = smoothNormals(m.pos, m.idx);
  for (let i = 0; i < m.pos.length; i += 3) {
    const p: V3 = [m.pos[i] as number, m.pos[i + 1] as number, m.pos[i + 2] as number];
    const n: V3 = [nor[i] as number, nor[i + 1] as number, nor[i + 2] as number];
    const o = openness(add(p, n), n, fist);
    for (let c = 0; c < 3; c++) m.col[i + c] = (m.col[i + c] as number) * num(0.25, 1, o);
  }
  return { ...m, nor, flat, plain, loose };
}

/** Distance (mm) of a point in hand coordinates from the middle line of the hollow, and the place along it. */
export function inHollow(p: V3): { along: number; radius: number } {
  const q = into(HOLLOW, p);
  return { along: q[1], radius: Math.hypot(q[0], q[2]) };
}

/** `down` and `eye` of a hand whose axes in camera space are given. */
export const hangFor = (x: V3, y: V3, z: V3): Hang => {
  const local = (d: V3): V3 => norm([dot(d, x), dot(d, y), dot(d, z)]);
  return { down: local([0, -1, -0.35]), eye: local([-0.2, 0.35, 0.9]) };
};
