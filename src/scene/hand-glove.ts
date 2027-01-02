import { accumulate, add, append, at, clamp01, dot, gridMesh, mix, mul, norm, num, rawMesh, rgb, ringPoints, smoothNormals, step, sub, toSegment, turn } from './hand-mesh.ts';
import type { Frame, RawMesh, V3 } from './hand-mesh.ts';
import { IDENTITY } from './hand-mesh.ts';
import { handCapsules, poseSkeleton } from './hand-skeleton.ts';
import type { Capsule, HandPose, Skeleton } from './hand-skeleton.ts';
import { CAGE_POINTS, REGION, gloveCage, palmGrid, placeCage } from './hand-skin.ts';
import { HAND_STYLE } from './hand-style.ts';
import { SleeveBend } from './hand-arm.ts';
import type { Arm } from './hand-arm.ts';
import { applySubdivision, subdivide } from './hand-subdivide.ts';
import type { Subdivision } from './hand-subdivide.ts';

export const TEAL = 0x158f93;
export const SUIT = 0x1b4d55;
export const YELLOW = 0xf4b81c;
const TRIM = 0x363d41;

/** How the forearm leaves the hand: turns in degrees about the hand's z (towards the thumb) and x (back). */
export interface Wrist {
  side: number;
  back: number;
}

/**
 * Soft contact shading: how open the hemisphere above a point is, with capsules (fingers, palm, bottle)
 * as blockers. Returns 1 in the open and less in the gaps between fingers.
 */
export function openness(p: V3, n: V3, blockers: readonly Capsule[]): number {
  let sum = 0;
  for (const c of blockers) {
    const s = toSegment(p, c.a, c.b);
    const r = num(c.ra, c.rb, s.t);
    const toward = dot(n, mul(sub(s.q, p), 1 / (s.d || 1)));
    if (toward <= 0) continue;
    const k = Math.min(1, r / Math.max(s.d, 1e-3));
    sum += toward * k * k;
  }
  return Math.max(0.25, 1 - Math.min(1, sum * 0.62));
}

let shared: { sub: Subdivision; grid: number[][] } | null = null;
function topology() {
  if (!shared) {
    const sub = subdivide(gloveCage());
    shared = { sub, grid: palmGrid(sub.quadPoints) };
  }
  return shared;
}

/** Raised knuckle pads: columns across the finger, rows along the hand, height above the glove (mm). */
const PAD_U = [-1, -0.8, 0, 0.8, 1];
const PAD_H = [-0.8, 2.3, 2.9, 2.3, -0.8];
const PAD_ROWS: [number, number] = [9.9, 12.75];

const cuffUv = (r: number, k: number): [number, number] => {
  const [x0, y0, x1, y1] = REGION.cloth;
  return [num(x0, x1, k), num(y0, y1, r)];
};

/** Forearm frame at distance `s` below the wrist crease, bending over the first 40 mm. */
function armFrame(w: Wrist, s: number): Frame {
  let o: V3 = [0, 0, 0];
  let f: Frame = IDENTITY;
  const n = 12;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * s;
    const b = step(-12, 40, t);
    f = turn(turn(IDENTITY, [0, 0, 1], w.side * b), [1, 0, 0], w.back * b);
    o = add(o, mul(f.y, -s / n));
  }
  const b = step(-12, 40, s);
  f = turn(turn(IDENTITY, [0, 0, 1], w.side * b), [1, 0, 0], w.back * b);
  return { ...f, o };
}

/** Sides of the rings round the arm. */
const RIM = 20;
/** Marks the vertices of the closed cuff among the distances below the wrist. */
export const CLOSED = -1000;

/** The end of a glove without an arm: a padded rim, or only the strap with an end, for the hand whose cuff points at the eye. */
export type Cuff = 'padded' | 'slim';
type CuffRing = [s: number, rx: number, rz: number, c: 'strap' | 'seam' | 'pad'];
const CUFFS: Record<Cuff, CuffRing[]> = {
  padded: [
    [16, 36.4, 26.2, 'strap'], [20, 37.5, 27.4, 'strap'], [25, 38.4, 28.2, 'strap'], [30, 38.4, 28.2, 'strap'], [33, 37, 27, 'strap'],
    [34.4, 34.6, 24.8, 'strap'], [33.4, 32.6, 23, 'seam'], [34.6, 30.5, 21.2, 'pad'], [37, 20, 14, 'pad'], [38, 0.2, 0.2, 'pad'],
  ],
  slim: [
    [15, 36.6, 26.2, 'strap'], [18.5, 36.9, 26.8, 'strap'], [21.5, 36.2, 26.2, 'strap'], [23, 34.4, 24.6, 'strap'],
    [22.4, 32.8, 23.2, 'seam'], [23.6, 30.8, 21.4, 'pad'], [26.5, 20, 14, 'pad'], [27.5, 0.2, 0.2, 'pad'],
  ],
};

/** Strap, gauntlet and race-suit sleeve: they do not move with the fingers. `cuff` adds the end of a glove without an arm. */
export function sleeveMesh(w: Wrist, cuff?: Cuff): RawMesh {
  const m = rawMesh();

  const trim = rgb(TRIM);
  const teal = rgb(TEAL);
  const yellow = rgb(YELLOW);
  const suit = rgb(SUIT);
  const seg = RIM;

  // Gauntlet: flares over the sleeve, rolled hem in the accent colour.
  const hem = (s: number) => armFrame(w, s);
  const gauntlet: [s: number, rx: number, rz: number, c: V3, soft: number][] = [
    [8, 33.5, 22.6, trim, 0],
    [17, 34, 24, trim, 0.015],
    [29, 37.5, 28.5, trim, 0.03],
    [41, 42, 34, trim, 0.02],
    [47, 43.8, 36, trim, 0.01],
    [47.2, 45, 37.2, teal, 0.01],
    [51.5, 46.6, 38.6, teal, 0.01],
    [55.5, 45, 37, teal, 0.01],
    [51, 39, 31, trim, 0],
  ];
  append(m, gridMesh(
    gauntlet.map(([s, rx, rz, , soft], i) => ringPoints(hem(s), rx, rz, seg, 2.3, (a) => soft * Math.sin(a * 3 + i * 1.3))),
    (r, k) => cuffUv(0.5 * (r / 8), k / seg),
    (r) => (gauntlet[r] as (typeof gauntlet)[number])[3],
    true,
  ));

  // Wrist strap with its pull tab on the back of the hand.
  const strap: [number, number][] = [[1, 0.5], [2, 3.2], [9, 3.6], [17, 3.2], [18.5, 0.5]];
  append(m, gridMesh(
    strap.map(([s, h]) => ringPoints(hem(s), 33.6 + s * 0.03 + h, 22.4 + s * 0.09 + h, seg, 2.3)),
    (r, k) => cuffUv(0.05 + r * 0.02, k / seg),
    () => yellow,
    true,
  ));
  const tab: V3[][] = [0, 1, 2, 3].map((i) => {
    const s = [0.2, 1.2, 18, 19.2][i] as number;
    const h = i === 0 || i === 3 ? 0 : 2;
    return [-16, -15, -4, 7, 8].map((x, k) => at(hem(s), x, 0, 27 - (x / 34) ** 2 * 6 + (k === 0 || k === 4 ? 0 : h)));
  });
  append(m, gridMesh(tab, (r, k) => cuffUv(0.1 + r * 0.03, k * 0.03), () => trim, false));

  // Sleeve: loose, with soft folds that gather above the gauntlet and a stripe along the outer side.
  const cols: [number, V3][] = [];
  const stripe = [1.86, 2.3];
  for (let k = 0; k <= 15; k++) {
    const a = (stripe[1] as number) + (k / 15) * (Math.PI * 2 - (stripe[1] as number) + (stripe[0] as number));
    cols.push([a, suit]);
  }
  cols.push([stripe[0] as number, yellow], [((stripe[0] as number) + (stripe[1] as number)) / 2, yellow], [stripe[1] as number, yellow]);
  const folds: [s: number, h: number, w: number, tilt: number, phase: number][] = [
    [62, 6.5, 9, 7, 0.5], [83, 5.5, 9, 10, 2.4], [106, 4.5, 11, 12, 4.4], [138, 3.5, 14, 14, 1.2], [185, 3, 16, 16, 3.3],
  ];
  const rows = [45, 52, 57, 62, 68, 75, 83, 91, 99, 108, 120, 135, 152, 170, 190, 310];
  append(m, gridMesh(
    rows.map((s) => {
      const f = armFrame(w, s);
      const grow = step(40, 180, s);
      return cols.map(([a]) => {
        let h = 0;
        for (const [at0, hh, ww, tilt, phase] of folds) {
          const d = (s - at0 - tilt * Math.sin(a + phase)) / ww;
          h += hh * Math.exp(-d * d) * (0.65 + 0.35 * Math.sin(a * 2 + phase * 2));
        }
        const rx = num(41, 49, grow) + h;
        const rz = num(33.5, 45, grow) + h;
        return at(f, rx * Math.cos(a), 0, rz * Math.sin(a));
      });
    }),
    (r, k) => cuffUv(((rows[r] as number) - 45) / 265, k / 18),
    (_, k) => (cols[k] as [number, V3])[1],
    true,
  ));

  if (cuff) {
    // The strap's colour goes on over the rim, and a quilted end closes it, a little domed.
    const colors = { strap: yellow, seam: rgb(0x2b3134), pad: rgb(0x6b7478) };
    const rings = CUFFS[cuff];
    append(m, gridMesh(
      rings.map(([s, rx, rz]) => ringPoints(hem(s), rx, rz, seg, 2.3)),
      (r, k) => cuffUv(0.05 + r * 0.01, k / seg),
      (r) => colors[(rings[r] as CuffRing)[3]],
      true,
    ));
  }
  return m;
}

/**
 * The visible glove: skin, knuckle pads, cuff and sleeve in one buffer. The skin is re-laid from the
 * skeleton on the CPU (about 2000 points), which keeps joints clean and needs no skinning on the GPU.
 */
export class Glove {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly color: Float32Array;
  readonly uv: Float32Array;
  /** How far below the wrist a vertex of the arm lies (mm), 0 on the hand, and `CLOSED` on the closed cuff; only where the arm fades. */
  readonly along?: Float32Array;
  readonly index: Uint16Array;
  skeleton: Skeleton;
  private readonly cage = new Float64Array(CAGE_POINTS * 3);
  private readonly points: Float32Array;
  private readonly pointNormals: Float32Array;
  private readonly skinVerts: number;
  private readonly padVerts: number;
  private readonly padIndex: number[] = [];
  private readonly mirror: number;
  private readonly blockers: readonly Capsule[];
  private readonly arm: SleeveBend;

  /**
   * `mirror` makes a right hand. `blockers` are extra shapes (in left-hand coordinates) that darken the
   * glove where it touches them.
   */
  constructor(pose: HandPose, wrist: Wrist, mirror = false, blockers: readonly Capsule[] = [], cuff?: Cuff) {
    this.blockers = blockers;
    const { sub } = topology();
    this.mirror = mirror ? -1 : 1;
    this.points = new Float32Array(sub.count * 3);
    this.pointNormals = new Float32Array(sub.count * 3);
    this.skinVerts = sub.point.length;
    const n = PAD_U.length;
    this.padVerts = 4 * n * n;
    for (let f = 0; f < 4; f++) {
      for (let i = 0; i < n - 1; i++) {
        for (let k = 0; k < n - 1; k++) {
          const a = f * n * n + i * n + k;
          this.padIndex.push(a, a + n + 1, a + 1, a, a + n, a + n + 1);
        }
      }
    }
    // Built straight and then bent, so that the arm can turn while the game runs.
    const sleeve = sleeveMesh({ side: 0, back: 0 }, cuff);
    this.arm = new SleeveBend(sleeve.pos, smoothNormals(sleeve.pos, sleeve.idx));
    const own = this.skinVerts + this.padVerts;
    const total = own + sleeve.pos.length / 3;
    this.position = new Float32Array(total * 3);
    this.normal = new Float32Array(total * 3);
    this.color = new Float32Array(total * 3).fill(1);
    this.uv = new Float32Array(total * 2);
    this.uv.set(sub.uv);
    this.uv.set(sleeve.uv, own * 2);
    const plain = cuffUv(0.5, 0.5);
    for (let i = this.skinVerts; i < own; i++) this.uv.set(plain, i * 2);
    const index = [...sub.index, ...this.padIndex.map((i) => i + this.skinVerts), ...sleeve.idx.map((i) => i + own)];
    // An arm that blends is drawn from its far end on: what it hides of the glove then stays hidden behind it.
    if (HAND_STYLE !== 'arm') {
      const along = new Float32Array(total);
      const closed = total - (cuff ? CUFFS[cuff].length * (RIM + 1) : 0);
      for (let i = own; i < total; i++) along[i] = i < closed ? Math.max(0, -sleeve.pos[(i - own) * 3 + 1]!) : CLOSED;
      this.along = along;
      const order = Array.from({ length: index.length / 3 }, (_, t) => t);
      const far = order.map((t) => Math.max(...[0, 1, 2].map((k) => along[index[t * 3 + k]!]!)));
      order.sort((a, b) => far[b]! - far[a]! || a - b);
      index.splice(0, index.length, ...order.flatMap((t) => index.slice(t * 3, t * 3 + 3)));
    }
    if (mirror) {
      for (let t = 0; t < index.length; t += 3) {
        const b = index[t + 1] as number;
        index[t + 1] = index[t + 2] as number;
        index[t + 2] = b;
      }
    }
    this.index = Uint16Array.from(index);
    this.skeleton = poseSkeleton(pose);
    this.setPose(pose);
    this.bendArm({ ...wrist, stretch: 0 });
    this.shadeSleeve(sleeve, own);
  }

  /** Number of vertices that change with the pose (they come first in the buffers). */
  get movingVertices(): number {
    return this.skinVerts + this.padVerts;
  }

  /** Turn the forearm at the wrist; cheap enough for every frame. */
  bendArm(arm: Arm): void {
    this.arm.bend(arm, this.position, this.normal, this.movingVertices, this.mirror);
  }

  /** Lay the skin on a new pose. `shade` also refreshes the contact shading (skip it while animating). */
  setPose(pose: HandPose, shade = true): void {
    const { sub, grid } = topology();
    this.skeleton = poseSkeleton(pose);
    placeCage(this.skeleton, pose, this.cage);
    applySubdivision(sub, this.cage, this.points);
    accumulate(this.points, sub.pointIndex, this.pointNormals);
    const s = this.mirror;
    const P = this.points;
    const N = this.pointNormals;
    for (let i = 0; i < this.skinVerts; i++) {
      const p = (sub.point[i] as number) * 3;
      this.position[i * 3] = (P[p] as number) * s;
      this.position[i * 3 + 1] = P[p + 1] as number;
      this.position[i * 3 + 2] = P[p + 2] as number;
      this.normal[i * 3] = (N[p] as number) * s;
      this.normal[i * 3 + 1] = N[p + 1] as number;
      this.normal[i * 3 + 2] = N[p + 2] as number;
    }
    this.layPads(grid);
    if (shade) this.shade();
  }

  private readPoint(src: Float32Array, id: number): V3 {
    return [src[id * 3] as number, src[id * 3 + 1] as number, src[id * 3 + 2] as number];
  }

  private layPads(grid: number[][]): void {
    const n = PAD_U.length;
    const pos: number[] = [];
    const sample = (src: Float32Array, r: number, c: number): V3 => {
      const r0 = Math.floor(r);
      const c0 = Math.floor(c);
      const g = (i: number, k: number) => this.readPoint(src, (grid[i] as number[])[k] as number);
      return mix(mix(g(r0, c0), g(r0, c0 + 1), c - c0), mix(g(r0 + 1, c0), g(r0 + 1, c0 + 1), c - c0), r - r0);
    };
    for (let f = 0; f < 4; f++) {
      const mid = 2 * (2 + 2 * f);
      const half = 1.62;
      for (let i = 0; i < n; i++) {
        const r = num(PAD_ROWS[0], PAD_ROWS[1], ((PAD_U[i] as number) + 1) / 2);
        for (let k = 0; k < n; k++) {
          // Rounded corners: pull the outer corners in.
          const u = PAD_U[k] as number;
          const v = PAD_U[i] as number;
          const round = Math.abs(u) > 0.7 && Math.abs(v) > 0.7 ? 0.9 : 1;
          const c = mid + u * half * round;
          const rr = num((PAD_ROWS[0] + PAD_ROWS[1]) / 2, r, round);
          const h = Math.min(PAD_H[i] as number, PAD_H[k] as number);
          pos.push(...add(sample(this.points, rr, c), mul(norm(sample(this.pointNormals, rr, c)), h)));
        }
      }
    }
    const nor = new Float32Array(pos.length);
    accumulate(pos, this.padIndex, nor);
    const base = this.skinVerts * 3;
    for (let i = 0; i < pos.length; i++) {
      const s = i % 3 === 0 ? this.mirror : 1;
      this.position[base + i] = (pos[i] as number) * s;
      this.normal[base + i] = (nor[i] as number) * s;
    }
  }

  private vertex(i: number): { p: V3; n: V3 } {
    const s = this.mirror;
    const p = this.readPoint(this.position, i);
    const n = this.readPoint(this.normal, i);
    return { p: [p[0] * s, p[1], p[2]], n: [n[0] * s, n[1], n[2]] };
  }

  /** Contact shading of skin and pads into the vertex colours. */
  shade(): void {
    const blockers = [...handCapsules(this.skeleton), ...this.blockers];
    const pad = rgb(TEAL);
    for (let i = 0; i < this.skinVerts + this.padVerts; i++) {
      const { p, n } = this.vertex(i);
      const o = openness(p, n, blockers);
      const c = i < this.skinVerts ? ([1, 1, 1] as V3) : pad;
      const edge = i >= this.skinVerts && this.isPadRim(i - this.skinVerts) ? 0.45 : 1;
      this.color.set([c[0] * o * edge, c[1] * o * edge, c[2] * o * edge], i * 3);
    }
  }

  private isPadRim(i: number): boolean {
    const n = PAD_U.length;
    const k = i % (n * n);
    const r = Math.floor(k / n);
    const c = k % n;
    return r === 0 || c === 0 || r === n - 1 || c === n - 1;
  }

  private shadeSleeve(sleeve: RawMesh, own: number): void {
    const count = sleeve.pos.length / 3;
    for (let i = 0; i < count; i++) {
      const o = clamp01(openness(this.vertex(own + i).p, this.vertex(own + i).n, this.blockers));
      for (let c = 0; c < 3; c++) this.color[(own + i) * 3 + c] = (sleeve.col[i * 3 + c] as number) * o;
    }
  }
}


/**
 * A movement between poses, laid out in advance: the vertices that move, at evenly spaced steps. Playing
 * it only mixes two rows of numbers, so it can run every frame without creating garbage.
 */
export class GloveTrack {
  /** First and last (exclusive) vertex touched, for a small upload. */
  readonly from: number;
  readonly to: number;
  private readonly vertices: Uint16Array;
  private readonly frames: Float32Array[] = [];
  private readonly glove: Glove;
  /** Contact shading of the first and the last pose, for a movement of the whole hand. */
  private shades: [Float32Array, Float32Array] | null = null;
  /** Lowest point of the hand itself at every step (z, mm). */
  private readonly lows: number[] = [];

  /** `shaded`: the contact shading changes with the movement. */
  constructor(glove: Glove, poseAt: (t: number) => HandPose, steps = 12, shaded = false) {
    this.glove = glove;
    const n = glove.movingVertices;
    const all: { p: Float32Array; n: Float32Array }[] = [];
    for (let i = 0; i <= steps; i++) {
      glove.setPose(poseAt(i / steps), false);
      all.push({ p: glove.position.slice(0, n * 3), n: glove.normal.slice(0, n * 3) });
      this.lows.push(all[i]!.p.reduce((low, v, k) => (k % 3 === 2 ? Math.min(low, v) : low), Infinity));
    }
    const first = all[0] as { p: Float32Array; n: Float32Array };
    const moving: number[] = [];
    for (let v = 0; v < n; v++) {
      const still = all.every((f) =>
        [0, 1, 2].every((c) => {
          const k = v * 3 + c;
          return Math.abs((f.p[k] as number) - (first.p[k] as number)) < 0.01 && Math.abs((f.n[k] as number) - (first.n[k] as number)) < 0.002;
        }),
      );
      if (!still) moving.push(v);
    }
    this.vertices = Uint16Array.from(moving);
    this.from = moving[0] ?? 0;
    this.to = (moving[moving.length - 1] ?? -1) + 1;
    for (const f of all) {
      const row = new Float32Array(moving.length * 6);
      moving.forEach((v, i) => {
        row.set(f.p.subarray(v * 3, v * 3 + 3), i * 6);
        row.set(f.n.subarray(v * 3, v * 3 + 3), i * 6 + 3);
      });
      this.frames.push(row);
    }
    const shade = (t: number) => {
      glove.setPose(poseAt(t));
      return glove.color.slice(0, n * 3);
    };
    if (shaded) this.shades = [shade(1), shade(0)].reverse() as [Float32Array, Float32Array];
    else glove.setPose(poseAt(0), false);
  }

  get shaded(): boolean {
    return this.shades !== null;
  }

  /** Lowest point of the hand (mm) at `t`. */
  low(t: number): number {
    const at0 = clamp01(t) * (this.lows.length - 1);
    const i = Math.min(this.lows.length - 2, Math.floor(at0));
    return num(this.lows[i] as number, this.lows[i + 1] as number, at0 - i);
  }

  /** Write the glove at `t` (0..1) into its buffers. */
  play(t: number): void {
    const last = this.frames.length - 1;
    const at0 = clamp01(t) * last;
    const i = Math.min(last - 1, Math.floor(at0));
    const k = at0 - i;
    const a = this.frames[i] as Float32Array;
    const b = this.frames[i + 1] as Float32Array;
    const { position, normal } = this.glove;
    for (let v = 0; v < this.vertices.length; v++) {
      const o = (this.vertices[v] as number) * 3;
      const s = v * 6;
      for (let c = 0; c < 3; c++) {
        position[o + c] = (a[s + c] as number) * (1 - k) + (b[s + c] as number) * k;
        normal[o + c] = (a[s + 3 + c] as number) * (1 - k) + (b[s + 3 + c] as number) * k;
      }
    }
    if (!this.shades) return;
    const [from, to] = this.shades;
    for (let i = 0; i < from.length; i++) this.glove.color[i] = (from[i] as number) + ((to[i] as number) - (from[i] as number)) * t;
  }
}
