import { HYPERCAR, HYPER_NOSE_Z } from '../../cars/hypercar.ts';
import type { Field } from '../cut.ts';
import { sectionTrack, topAt, track } from '../loft.ts';
import type { P2 } from '../loft.ts';

/*
 * The outside of the Hypercar as functions, right half (x >= 0), metres. Two shells make it: one from the nose to the
 * end of the front arches, one from behind them to the tail. Each is a skin over the whole width, `at(u, w)`: `u` runs
 * from the middle of the car (0) to its flank (1), `w` along the car. Below its rim hangs a wall. Pure: no Three.js.
 */

export type V3 = [number, number, number];

/** The middle of the nose, on under the arches at its sides. */
const hoodSection = sectionTrack({ ...HYPERCAR.hood, hw: [[HYPER_NOSE_Z, 0.9], [-0.45, 0.9]] });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** The skin rises to its crest at this share of the half width and rolls over into the flank from there. */
export const CREST = 0.87;

export interface Skin {
  at(u: number, w: number): V3;
  /** Height of the skin over (x, z). */
  top(x: number, z: number): number;
}

/** From the crest over the shoulder to where the flank is upright. */
const roll = (u: number, n: number) => {
  const t = clamp((u - CREST) / (1 - CREST), 0, 1);
  return 1 - (1 - t ** n) ** (1 / n);
};

function skin(at: (u: number, w: number) => V3, half: (w: number) => number, w0: number, w1: number): Skin {
  return {
    at,
    top(x, z) {
      let [lo, hi] = [w0, w1];
      let y = 0;
      for (let i = 0; i < 30; i++) {
        const w = (lo + hi) / 2;
        const p = at(clamp(Math.abs(x) / half(w), 0, 1), w);
        y = p[1];
        if (p[2] < z) lo = w;
        else hi = w;
      }
      return y;
    },
  };
}

// ---------------------------------------------------------------------------------------------------
// Front

export const FRONT_START = HYPER_NOSE_Z;
/** Where the front skin is cut off square; the hood runs on under the glass and the arch a little over the flank. */
export const FRONT_CUT = -1.28;

/** Half the width of the nose by `w`. */
const frontHalf = track([[FRONT_START, 0.935], [-2.42, 0.955], [-2.34, 0.975], [-2.2, 0.991], [-2.0, 0.999], [-1.8, 1.0], [-1.5, 1.0], [FRONT_CUT, 0.99]]);
/** How much further back the edge of the nose is at `x` than in the middle: the nose seen from above. */
const noseSweep = track([[0, 0], [0.15, 0.004], [0.3, 0.02], [0.45, 0.052], [0.6, 0.105], [0.75, 0.178], [0.87, 0.258], [0.935, 0.32], [1, 0.4]]);
const sweepAt = (x: number, w: number) => noseSweep(x) * (1 - smooth(FRONT_START, -1.66, w));

/** Crest of the front arches by `w`; at the front the edge over the lamps. */
const frontCrest = track([
  [FRONT_START, 0.462], [-2.42, 0.49], [-2.34, 0.525], [-2.24, 0.5746], [-2.12, 0.6369], [-2.0, 0.6912], [-1.88, 0.7345], [-1.74, 0.766],
  [-1.6, 0.778], [-1.46, 0.776], [-1.34, 0.758], [-1.2, 0.725], [-1.05, 0.677], [-0.98, 0.652],
]);
/** Where the flank is upright. */
const frontRim = track([[FRONT_START, 0.448], [-2.42, 0.455], [-2.3, 0.47], [-2.1, 0.5], [-1.9, 0.53], [-1.6, 0.55], [FRONT_CUT, 0.53], [-1.0, 0.5]]);
/** From where the hood rises to the arches. */
const frontFoot = track([[FRONT_START, 0.12], [-2.3, 0.26], [-2.0, 0.4], [-1.7, 0.455], [-1.3, 0.48]]);

/** Outer end of the arch: it reaches further back there, over the opening behind the wheel. */
export const ARCH_TAIL = 0.27;
/** `w` beyond the cut lies on the tail of the arch. */
function frontAt(u: number, w: number): V3 {
  const x = u * frontHalf(w);
  const hood = topAt(hoodSection(w), Math.min(x, 0.62));
  const foot = frontFoot(w);
  const t = clamp((x - foot) / (CREST * frontHalf(w) - foot), 0, 1);
  // Steeper towards the foot than a plain smooth step: the hood runs out flat, the flank of the arch leans.
  const rise = t * t * (3 - 2 * t) * 0.72 + t * t * 0.28;
  const crest = hood + (frontCrest(w) - hood) * rise;
  const y = crest - (crest - frontRim(w)) * roll(u, 2.2);
  return [x, y, w + sweepAt(x, w)];
}
export const frontSkin = skin(frontAt, frontHalf, FRONT_START, -0.45);
/** End of the arch's tail at `u`, as `w`. */
export const tailEnd = (u: number) => FRONT_CUT + 0.001 + ARCH_TAIL * smooth(0.5, 0.95, u);

/** Lower edge of the wall under the front skin. */
export const FRONT_FLOOR = 0.185;

// ---------------------------------------------------------------------------------------------------
// Rear

export const REAR_START = -1.17;
export const TAIL_END = 2.54;

const rearHalf = track([[REAR_START, 0.925], [-0.9, 0.935], [-0.3, 0.945], [0.3, 0.95], [0.8, 0.968], [1.2, 0.99], [1.6, 1.0], [1.95, 0.998], [2.2, 0.97], [TAIL_END, 0.925]]);
/** The deck between flank and cabin, then the crest of the rear arches, then the lip of the tail. */
const rearCrest = track([
  [REAR_START, 0.44], [-1.08, 0.472], [-0.9, 0.49], [-0.4, 0.494], [0.1, 0.497], [0.4, 0.515], [0.7, 0.5697], [0.95, 0.6508], [1.15, 0.7242],
  [1.35, 0.779], [1.52, 0.8], [1.68, 0.792], [1.85, 0.757], [2.0, 0.7115], [2.15, 0.6703], [2.3, 0.645], [TAIL_END, 0.64],
]);
const rearMiddle = track([[REAR_START, 0.44], [-1.08, 0.468], [-0.9, 0.482], [0.1, 0.487], [0.6, 0.485], [1.0, 0.47], [1.5, 0.45], [1.96, 0.45], [2.06, 0.5], [2.16, 0.575], [2.32, 0.622], [TAIL_END, 0.64]]);
const rearRim = track([[REAR_START, 0.36], [-0.9, 0.4], [0.1, 0.4], [0.6, 0.45], [1.1, 0.53], [1.5, 0.57], [1.8, 0.58], [2.0, 0.59], [2.15, 0.605], [2.3, 0.618], [TAIL_END, 0.622]]);
const rearFoot = track([[REAR_START, 0.6], [0.2, 0.55], [0.7, 0.44], [1.2, 0.46], [1.6, 0.5], [2.0, 0.42], [TAIL_END, 0.3]]);

/** Half the width of the cabin where the deck meets it, and how wide the fold between them is. */
const cabinHalf = track([...(HYPERCAR.roof.flank ?? []), [0, 0.414], [0.4, 0.404], [0.8, 0.354], [1.2, 0.274]]);
const FOLD = 0.085;

function rearAt(u: number, w: number): V3 {
  const x = u * rearHalf(w);
  const middle = rearMiddle(w);
  const foot = rearFoot(w);
  const crest = middle + (rearCrest(w) - middle) * smooth(foot, CREST * rearHalf(w) - 0.02, x);
  // The deck turns up into the flank of the cabin in a hollow, steeper and steeper: the cabin's shadow ends in it softly.
  const near = clamp((x - cabinHalf(w) + 0.004) / FOLD, 0, 1);
  const fillet = FOLD * (1 - Math.sqrt(1 - (1 - near) ** 2)) * smooth(-1.12, -0.86, w) * (1 - smooth(0.7, 1.3, w));
  return [x, crest + fillet - (crest - rearRim(w)) * roll(u, 2.3), w];
}
export const rearSkin = skin(rearAt, rearHalf, REAR_START, TAIL_END);

/** Lower edge of the rear flank: the sill, the cut-out over the floor, the wheel, and the edge that leans to the tail. */
export const rearFloor = track([
  [REAR_START, 0.195], [-0.45, 0.2], [-0.25, 0.235], [-0.08, 0.292], [0.1, 0.305], [0.7, 0.3], [0.86, 0.25], [1.02, 0.17], [2.0, 0.165],
  [2.04, 0.3], [2.08, 0.42], [2.13, 0.53], [2.19, 0.596], [2.26, 0.61], [TAIL_END, 0.618],
]);

/** Between the rear arches the skin is open: the tail lip bridges a hollow, whose floor falls to the tail. */
export const HOLLOW = { half: 0.6, start: 1.97, lip: 2.36, end: 2.3 };
export function hollowAt(x: number, z: number): V3 {
  const { half, start } = HOLLOW;
  const floor = 0.45 - 0.05 * smooth(0, 0.5, x) * smooth(start, start + 0.2, z) + (rearSkin.top(half, z) - 0.45) * smooth(0.43, half, x);
  const k = smooth(start, start + 0.12, z);
  return [x, floor * k + rearSkin.top(x, start) * (1 - k), z];
}

// ---------------------------------------------------------------------------------------------------
// Openings

/** A polygon in plan (x, z), anticlockwise as seen in that order, with rounded corners: positive inside. */
export function plan(corners: P2[], k = 45): (x: number, z: number) => number {
  const lines = corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length] as P2;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dz);
    return [-dz / l, dx / l, (dz * a[0] - dx * a[1]) / l] as const;
  });
  return (x, z) => -Math.log(lines.reduce((s, [a, b, c]) => s + Math.exp(-k * (a * x + b * z + c)), 0)) / k;
}

/** The outline of an opening around a point inside it. */
export function outline(f: (x: number, z: number) => number, [cx, cz]: P2, n = 40): P2[] {
  return Array.from({ length: n }, (_, i): P2 => {
    const [dx, dz] = [Math.cos((i / n) * 2 * Math.PI), Math.sin((i / n) * 2 * Math.PI)];
    let [lo, hi] = [0, 1];
    for (let k = 0; k < 24; k++) {
      const r = (lo + hi) / 2;
      if (f(cx + dx * r, cz + dz * r) > 0) lo = r;
      else hi = r;
    }
    return [cx + dx * lo, cz + dz * lo];
  });
}

export interface Opening {
  inside: (x: number, z: number) => number;
  middle: P2;
}
/** Over the wheels, the arches are open: in front of the tyre lies a carbon fairing. */
export const FRONT_OPENING: Opening = { inside: plan([[0.52, -2.05], [0.62, -2.06], [0.868, -1.8], [0.868, -1.35], [0.52, -1.35]], 60), middle: [0.7, -1.65] };
export const REAR_OPENING: Opening = { inside: plan([[0.56, 0.98], [0.76, 0.98], [0.862, 1.2], [0.862, 1.94], [0.54, 1.94], [0.52, 1.2]], 45), middle: [0.7, 1.5] };
/** The two small outlets in the hood. */
export const HOOD_OUTLET: Opening = { inside: plan([[0.315, -1.71], [0.465, -1.71], [0.465, -1.535], [0.315, -1.535]], 160), middle: [0.39, -1.62] };

/** Three slots across the deck behind the arches, from the cabin outwards: the middle of each and the fields that bound it. */
export const LOUVRES: { middle: P2; inside: Field[] }[] = [0, 1, 2].map((k) => {
  // Straight edges, so that they cut clean through the large faces of the deck.
  const z = (x: number) => -0.39 + k * 0.078 + 0.18 * (Math.abs(x) - 0.67);
  return { middle: [0.67, z(0.67)], inside: [(x) => Math.abs(x) - 0.5, (x) => 0.845 - Math.abs(x), (x, _, w) => w - z(x) + 0.023, (x, _, w) => z(x) + 0.023 - w, (_, y) => y - 0.3] };
});

export const openingField = (o: Opening): Field => (x, _, z) => o.inside(Math.abs(x), z);
