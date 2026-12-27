import type { Vector3 } from 'three';
import { step } from './hand-mesh.ts';

/** How the forearm leaves the hand (degrees, see hand-glove.ts) and how much longer than modelled it is (mm). */
export interface Arm {
  side: number;
  back: number;
  stretch: number;
  /** An arm with an elbow in the picture (see `foldArm`), and how much of it is drawn: 0 is the straight one. */
  fold?: number;
  elbow?: Elbow;
}

/** The forearm from the wrist to the elbow, and the upper arm from there to `end` (mm in left-hand coordinates). */
export interface Elbow {
  forearm: number;
  end: Vector3;
  /** Girth at the elbow and at the end, as a share of that at the wrist. */
  girth: [number, number];
}

const RAD = Math.PI / 180;
/** Length of the modelled sleeve from the wrist (mm); what lies behind `FAR` is stretched, folds and all. */
export const SLEEVE = 310;
const FAR = 90;
/** Share of its girth a long arm loses towards the far end, which is close to the eye and would look swollen. */
const TAPER = 0.5;
/** The wrist bends between these distances from the crease. */
const BEND: [number, number] = [-12, 40];
/** Half the length of the bend at the elbow (mm). */
const CROOK = 75;
/** Where the rings of the sleeve lie along a folded arm: up to the first as modelled, five round the elbow, the end. */
const RINGS = { cuff: 91, crook: [99, 170], end: SLEEVE } as const;

/**
 * Cuff and sleeve that can be bent at the wrist while the game runs, without creating garbage. Built from
 * the straight sleeve: a vertex is a place `s` below the wrist and an offset in the plane across the arm.
 */
export class SleeveBend {
  private readonly level: Uint16Array;
  private readonly levels: number[];
  /** Per level: origin, then the arm's x, y and z axes. */
  private readonly frames: Float64Array;

  constructor(
    private readonly straight: ArrayLike<number>,
    private readonly normals: ArrayLike<number>,
  ) {
    const n = straight.length / 3;
    const key = (i: number) => Math.round(-straight[i * 3 + 1]! * 100) / 100;
    this.levels = [...new Set(Array.from({ length: n }, (_, i) => key(i)))].sort((a, b) => a - b);
    const index = new Map(this.levels.map((s, i) => [s, i]));
    this.level = Uint16Array.from({ length: n }, (_, i) => index.get(key(i))!);
    this.frames = new Float64Array(this.levels.length * 12);
  }

  /**
   * Moves the frames of the rings onto an arm that is bent at the elbow too: a smooth curve from the forearm, which
   * leaves the wrist as it is, to the upper arm.
   */
  private fold({ forearm, end, girth }: Elbow, amount: number): void {
    const F = this.frames;
    const cuff = this.levels.findIndex((s) => s >= RINGS.cuff) * 12;
    // The forearm is straight from here on: minus its own long axis is the way down it.
    const [dx, dy, dz] = [-F[cuff + 6]!, -F[cuff + 7]!, -F[cuff + 8]!];
    const rest = forearm - RINGS.cuff;
    const [ex, ey, ez] = [F[cuff]! + dx * rest, F[cuff + 1]! + dy * rest, F[cuff + 2]! + dz * rest];
    let [ux, uy, uz] = [end.x - ex, end.y - ey, end.z - ez];
    const upper = Math.hypot(ux, uy, uz) || 1;
    ux /= upper;
    uy /= upper;
    uz /= upper;
    const crook = Math.min(CROOK, rest * 0.8, upper * 0.8);
    for (let l = cuff / 12 + 1; l < this.levels.length; l++) {
      const s = this.levels[l]!;
      const f = l * 12;
      const t = Math.min(1, Math.max(0, (s - RINGS.crook[0]) / (RINGS.crook[1] - RINGS.crook[0])));
      const out = s > RINGS.crook[1] ? (s - RINGS.crook[1]) / (RINGS.end - RINGS.crook[1]) : 0;
      // A curve with its corner at the elbow, then straight on.
      const a = (1 - t) * (1 - t) * crook;
      const b = t * t * crook + out * (upper - crook);
      let tx = dx * (1 - t) + ux * t;
      let ty = dy * (1 - t) + uy * t;
      let tz = dz * (1 - t) + uz * t;
      const n = Math.hypot(tx, ty, tz) || 1;
      tx /= n;
      ty /= n;
      tz /= n;
      const g = 1 + (girth[0] - 1) * (1 - ((1 - t) * crook) / rest) + (girth[1] - girth[0]) * out;
      // The forearm's axes turned the shortest way onto the curve.
      const c = 1 + dx * tx + dy * ty + dz * tz;
      const put = (o: number, v: number) => (F[o] = F[o]! + (v - F[o]!) * amount);
      for (const axis of [3, 9]) {
        const x = F[cuff + axis]!;
        const y = F[cuff + axis + 1]!;
        const z = F[cuff + axis + 2]!;
        const k = (x * tx + y * ty + z * tz) / c;
        put(f + axis, (x - k * (dx + tx)) * g);
        put(f + axis + 1, (y - k * (dy + ty)) * g);
        put(f + axis + 2, (z - k * (dz + tz)) * g);
      }
      put(f, ex - dx * a + ux * b);
      put(f + 1, ey - dy * a + uy * b);
      put(f + 2, ez - dz * a + uz * b);
      put(f + 6, -tx);
      put(f + 7, -ty);
      put(f + 8, -tz);
    }
  }

  /** Writes the bent sleeve from vertex `first` on; `mirror` -1 makes a right arm. */
  bend(arm: Arm, position: Float32Array, normal: Float32Array, first: number, mirror: number): void {
    const F = this.frames;
    let s = 0;
    let ox = 0;
    let oy = 0;
    let oz = 0;
    for (let l = 0; l < this.levels.length; l++) {
      const level = this.levels[l]!;
      const far = Math.max(0, (level - FAR) / (SLEEVE - FAR));
      const to = level + arm.stretch * far;
      const girth = 1 - TAPER * Math.sqrt(far) * Math.min(1, arm.stretch / 300);
      while (s < to) {
        // Straight behind the bend: one step does.
        const ds = s >= BEND[1] ? to - s : Math.min(2, to - s);
        const b = step(BEND[0], BEND[1], s + ds / 2) * RAD;
        const cs = Math.cos(arm.side * b);
        ox += Math.sin(arm.side * b) * ds;
        oy -= cs * Math.cos(arm.back * b) * ds;
        oz -= cs * Math.sin(arm.back * b) * ds;
        s += ds;
      }
      const b = step(BEND[0], BEND[1], s) * RAD;
      const cs = Math.cos(arm.side * b);
      const ss = Math.sin(arm.side * b);
      const cb = Math.cos(arm.back * b);
      const sb = Math.sin(arm.back * b);
      const f = l * 12;
      F[f] = ox;
      F[f + 1] = oy;
      F[f + 2] = oz;
      F[f + 3] = cs * girth;
      F[f + 4] = ss * cb * girth;
      F[f + 5] = ss * sb * girth;
      F[f + 6] = -ss;
      F[f + 7] = cs * cb;
      F[f + 8] = cs * sb;
      F[f + 9] = 0;
      F[f + 10] = -sb * girth;
      F[f + 11] = cb * girth;
    }
    if (arm.fold && arm.elbow) this.fold(arm.elbow, arm.fold);
    for (let i = 0; i < this.level.length; i++) {
      const f = this.level[i]! * 12;
      const x = this.straight[i * 3]!;
      const z = this.straight[i * 3 + 2]!;
      const nx = this.normals[i * 3]!;
      const ny = this.normals[i * 3 + 1]!;
      const nz = this.normals[i * 3 + 2]!;
      const o = (first + i) * 3;
      for (let c = 0; c < 3; c++) {
        const m = c === 0 ? mirror : 1;
        position[o + c] = m * (F[f + c]! + F[f + 3 + c]! * x + F[f + 9 + c]! * z);
        normal[o + c] = m * (F[f + 3 + c]! * nx + F[f + 6 + c]! * ny + F[f + 9 + c]! * nz);
      }
    }
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Turns the forearm towards `elbow` (mm from the wrist in left-hand coordinates) as far as the wrist allows,
 * and makes it long enough to get there.
 */
export function aimArm(elbow: Vector3, limits: { side: number; back: [number, number] }, out: Arm): void {
  const l = elbow.length() || 1;
  out.side = clamp(Math.asin(clamp(elbow.x / l, -1, 1)) / RAD, -limits.side, limits.side);
  // An elbow nearly beside the wrist gives this angle no hold: from half its length forward on it changes gently.
  out.back = clamp(Math.atan2(-elbow.z, Math.max(-elbow.y, l / 2)) / RAD, limits.back[0], limits.back[1]);
  out.stretch = Math.max(0, l + 60 - SLEEVE);
}
