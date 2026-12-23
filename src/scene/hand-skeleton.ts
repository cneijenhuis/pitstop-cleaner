import { IDENTITY, RAD, add, flexed, moved, mul, turn } from './hand-mesh.ts';
import type { Frame, V3 } from './hand-mesh.ts';

/**
 * Hand skeleton in mm for a 190 mm hand. Local frame: origin in the middle of the wrist crease, +y to
 * the fingertips, +x to the thumb, +z out of the back. That is right-handed for a LEFT hand; the right
 * hand is the same model mirrored in x.
 */
export interface FingerPose {
  /** Flexion of the base, middle and tip joint in degrees. */
  flex: [number, number, number];
  /** Sideways angle in degrees, positive towards the thumb. */
  splay: number;
}

export interface ThumbPose {
  /** Metacarpal angle away from the index finger, in the plane of the palm. */
  out: number;
  /** Metacarpal angle out of that plane, towards the palm side. */
  palmar: number;
  /** Turn about its own axis; higher brings the pad to face the fingers. */
  roll: number;
  flex: [number, number];
}

export interface HandPose {
  /** Index, middle, ring, little. */
  fingers: [FingerPose, FingerPose, FingerPose, FingerPose];
  thumb: ThumbPose;
  /** Hollowing of the palm: how far (degrees) the little-finger side folds towards the palm. */
  cup: number;
  /** How far (mm) the skin between thumb and index finger is pushed up, as by a bottle neck in the fist. */
  web?: number;
}

export interface FingerSpec {
  base: V3;
  /** Bone lengths: proximal, middle, distal. */
  bones: [number, number, number];
  /** Gloved diameters at base, middle and tip. */
  girth: [number, number, number];
  /** Tilt of the flexion axis so that the tips converge in a fist. */
  roll: number;
  cup: number;
}

export const FINGERS: readonly FingerSpec[] = [
  { base: [26, 95, 0], bones: [42, 26, 20], girth: [23.5, 20.5, 18], roll: 5, cup: 0 },
  { base: [6, 98, 2], bones: [46, 30, 21], girth: [23.5, 20.5, 18], roll: 0, cup: 0 },
  { base: [-13.5, 92, 0], bones: [43, 28, 21], girth: [22.5, 19.5, 17.5], roll: -5, cup: 0.5 },
  { base: [-31, 82, -4], bones: [34, 21, 19], girth: [20.5, 17.5, 16], roll: -11, cup: 1 },
];

export const THUMB = {
  base: [22, 20, -7] as V3,
  /** Metacarpal, proximal and distal bone. */
  bones: [46, 33, 27] as [number, number, number],
  girth: [32, 27, 23.5] as [number, number, number],
};

/** A posed digit: `bones[i]` starts at joint i; `parent` is the frame before the first joint. */
export interface Chain {
  parent: Frame;
  bones: Frame[];
  lengths: number[];
  /** Flexion at the start of each bone (degrees). */
  flex: number[];
  tip: V3;
}

export interface Skeleton {
  fingers: Chain[];
  thumb: Chain;
}

function chain(parent: Frame, lengths: readonly number[], flex: readonly number[]): Chain {
  const bones: Frame[] = [];
  let f = parent;
  lengths.forEach((l, i) => {
    f = flexed(f, flex[i] ?? 0);
    bones.push(f);
    f = moved(f, add(f.o, mul(f.y, l)));
  });
  return { parent, bones, lengths: [...lengths], flex: [...flex], tip: f.o };
}

/** Rotate a point of the palm for the cupping of the ulnar side (about the third metacarpal). */
export function cupped(p: V3, deg: number): V3 {
  if (!deg) return p;
  const a = deg * RAD;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = p[0] - 4;
  return [4 + x * c - p[2] * s, p[1], p[2] * c + x * s];
}

/** Forward kinematics: pose angles to joint frames. */
export function poseSkeleton(pose: HandPose): Skeleton {
  const fingers = FINGERS.map((spec, i) => {
    const p = pose.fingers[i] as FingerPose;
    const cup = pose.cup * spec.cup;
    let f = moved(IDENTITY, cupped(spec.base, cup));
    f = turn(f, [0, 1, 0], spec.roll - cup);
    f = turn(f, f.z, -p.splay);
    return chain(f, spec.bones, p.flex);
  });
  const t = pose.thumb;
  let f: Frame = moved(IDENTITY, THUMB.base);
  f = turn(f, [0, 0, 1], -t.out);
  f = turn(f, f.x, -t.palmar);
  f = turn(f, f.y, t.roll);
  return { fingers, thumb: chain(f, THUMB.bones, [0, ...t.flex]) };
}

export function mixPose(a: HandPose, b: HandPose, t: number): HandPose {
  const n = (p: number, q: number) => p + (q - p) * t;
  return {
    fingers: a.fingers.map((f, i) => {
      const g = b.fingers[i] as FingerPose;
      return { flex: f.flex.map((v, k) => n(v, g.flex[k] as number)), splay: n(f.splay, g.splay) };
    }) as HandPose['fingers'],
    thumb: {
      out: n(a.thumb.out, b.thumb.out),
      palmar: n(a.thumb.palmar, b.thumb.palmar),
      roll: n(a.thumb.roll, b.thumb.roll),
      flex: [n(a.thumb.flex[0], b.thumb.flex[0]), n(a.thumb.flex[1], b.thumb.flex[1])],
    },
    cup: n(a.cup, b.cup),
    web: n(a.web ?? 0, b.web ?? 0),
  };
}

/** Capsule used for contact tests and for contact shading. */
export interface Capsule {
  a: V3;
  b: V3;
  ra: number;
  rb: number;
}

/** The hand as capsules: three per finger, three for the thumb, then the palm. */
export function handCapsules(s: Skeleton): Capsule[] {
  const out: Capsule[] = [];
  const digit = (c: Chain, girth: readonly number[]) => {
    c.bones.forEach((f, i) => {
      const end = c.bones[i + 1]?.o ?? add(c.tip, mul(f.y, -(girth[2] as number) / 2));
      const g = [girth[0], girth[1], girth[2], girth[2]] as number[];
      out.push({ a: f.o, b: end, ra: (g[i] as number) / 2, rb: (g[i + 1] as number) / 2 });
    });
  };
  s.fingers.forEach((c, i) => digit(c, (FINGERS[i] as FingerSpec).girth));
  digit(s.thumb, THUMB.girth);
  s.fingers.forEach((c, i) => {
    out.push({ a: [[16, 8, 0], [5, 6, 0], [-7, 6, 0], [-18, 8, -1]][i] as V3, b: c.parent.o, ra: 16, rb: 11.5 });
  });
  return out;
}

/** An open, relaxed hand: the pose in which the glove is easiest to check. */
export const REST_POSE: HandPose = {
  fingers: [
    { flex: [8, 10, 6], splay: 5 },
    { flex: [8, 12, 7], splay: 0 },
    { flex: [10, 12, 8], splay: -5 },
    { flex: [12, 12, 8], splay: -12 },
  ],
  thumb: { out: 38, palmar: 18, roll: 50, flex: [10, 12] },
  cup: 4,
};
