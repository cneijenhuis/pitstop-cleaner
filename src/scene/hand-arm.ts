import type { Vector3 } from 'three';
import { step } from './hand-mesh.ts';

/** How the forearm leaves the hand (degrees, see hand-glove.ts) and how much longer than modelled it is (mm). */
export interface Arm {
  side: number;
  back: number;
  stretch: number;
}

const RAD = Math.PI / 180;
/** Length of the modelled sleeve from the wrist (mm); what lies behind `FAR` is stretched, folds and all. */
export const SLEEVE = 310;
const FAR = 90;
/** Share of its girth a long arm loses towards the far end, which is close to the eye and would look swollen. */
const TAPER = 0.5;
/** The wrist bends between these distances from the crease. */
const BEND: [number, number] = [-12, 40];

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
  out.back = clamp(Math.atan2(-elbow.z, -elbow.y) / RAD, limits.back[0], limits.back[1]);
  out.stretch = Math.max(0, l + 60 - SLEEVE);
}
