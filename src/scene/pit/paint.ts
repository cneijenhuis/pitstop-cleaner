import { BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, Float32BufferAttribute, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { around } from '../../round/bends.ts';
import type { Bend } from '../../round/bends.ts';
import type { Rise } from '../../track/lane.ts';
import { GARAGE } from '../../sides.ts';
import { limb, merge, sphere } from '../geo.ts';
import { SIGNS, SIGN_SIZE } from './signs.ts';
import type { Sign } from './signs.ts';

/*
 * What stands still in the pit lane is drawn without lights: what falls on it is worked out once, here, and kept in its
 * corners, apart from the material; the hour of the day decides in the shader how much each counts (`daylight.ts`). Places are given with +x towards the garages and turned over at the end if those are on
 * the other side of the car.
 */

export type V3 = readonly [number, number, number];

/** The lamps hang from the trusses over the working lane, all along it. */
const LAMP_X = 1.4;
const LAMP_Y = 3.3;

/** Pictures of what shines by itself, and how much of the daylight falls on it: rooms, windows, the lit side of the roof, screens. */
const WINDOWS: Partial<Record<Sign, number>> = {
  upper: 0.3, lower: 0.3, soffit: 0.3, room0: 0.3, room1: 0.3, room2: 0.3, room3: 0.3, racks: 0.3, bench: 0.3, screens: 0.15, totemHead: 0.15,
  warmRooms: 0.3, blueRooms: 0.3, doorScreen0: 0.15, doorScreen1: 0.15, doorScreen2: 0.15, doorScreen3: 0.15, roofScreen0: 0.15, roofScreen1: 0.15,
  washBlue: 0.95, washViolet: 0.95, washWarm: 0.95,
};

const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** How strongly the lamps light the ground at `x`: the working lane, a little of the driving lane, nothing beyond. */
export function lampLight(x: number): number {
  return x > LAMP_X ? 1 - 0.45 * smooth(2, 5.5, x - LAMP_X) : 1 - 0.95 * smooth(0, 9.5, LAMP_X - x) ** 0.8;
}

/** Light of the lamps on a face at (x, y) with the normal (nx, ny, nz), also what the bright ground throws back. */
function shine(x: number, y: number, nx: number, ny: number, nz: number): number {
  const dx = LAMP_X - x;
  const dy = LAMP_Y - y;
  const d = Math.hypot(dx, dy, 0.6);
  // Lamps stand in a long row, so there is always one in front of a face that looks along the lane.
  const direct = dy > 0 ? Math.max(0, (nx * dx + ny * dy) / d + 0.35 * Math.abs(nz)) / (1 + (d / 4.2) ** 2) : 0;
  const bounce = (0.3 * (1 - 0.6 * ny)) / (1 + (Math.max(0, y - 0.5) / 4) ** 2);
  return (direct + bounce) * (x > -2 ? 1 : lampLight(x));
}

/** A soft dark spot on the ground: middle and half its size. */
export type Spot = readonly [x: number, z: number, rx: number, rz: number];

/** Collects the parts of one mesh, all in the colours of their corners and with a place in the picture of signs. */
export class Paint {
  private readonly parts: BufferGeometry[] = [];
  /** Where something stands on the ground. */
  readonly spots: Spot[] = [];
  /** While set, all that is added is laid around this bend. */
  bend: Bend | null = null;
  /** While set, all that is added stands on ground of these heights along the lane. */
  rise: Rise | null = null;
  /** The lamps of the working lane reach what is added; the sky alone does if not. */
  lamps = true;
  /** What is added is lit at night, as strongly as this. */
  night = 0;
  /** It will be seen in a mirror: pictures are laid on backwards, so that their words read. */
  mirrored = false;

  /** `lamp`: a mesh of lamps, whose colours are simply as bright as they shine. */
  constructor(private readonly lamp = false) {}

  /**
   * A plain body of one colour. `glow`: it shines by itself with that strength, instead of being lit. `picture`: one that
   * is all of one colour, for what has another by day than at night (see `WINDOWS`).
   */
  solid(g: BufferGeometry, hex: number, glow?: number, picture: Sign = 'plain'): this {
    const [x, y, w, h] = SIGNS[picture];
    const n = g.getAttribute('position').count;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) uv.set([(x + w / 2) / SIGN_SIZE, 1 - (y + h / 2) / SIGN_SIZE], i * 2);
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    this.add(g, hex, glow, WINDOWS[picture]);
    return this;
  }

  /**
   * A flat piece with a picture on it: its corners as one looks at it, from the lower left on, against the clock.
   * `part` cuts out a piece of the picture: from and to across it, then upwards. Two values of `glow` are for the
   * lower and the upper edge.
   */
  sign(sign: Sign, corners: readonly [V3, V3, V3, V3], glow?: number | readonly [number, number], tint = 0xffffff, part: readonly [number, number, number, number] = [0, 1, 0, 1]): this {
    const [x, y, w, h] = SIGNS[sign];
    const [u0, u1, v0, v1] = part;
    const at = (u: number, v: number) => [(x + w * u) / SIGN_SIZE, 1 - (y + h * (1 - v)) / SIGN_SIZE];
    const uv = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
    // Turned over, the corner that was on the left is on the right.
    if ((GARAGE < 0) !== this.mirrored) [uv[0], uv[1], uv[2], uv[3]] = [uv[1]!, uv[0]!, uv[3]!, uv[2]!];
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(corners.flat(), 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv.flat(), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    this.add(g, tint, typeof glow === 'object' ? 1 : glow, WINDOWS[sign]);
    if (typeof glow === 'object') for (let i = 0; i < 4; i++) g.getAttribute('lit').setY(i, glow[i >> 1]!);
    return this;
  }

  /** A soft light on the ground below a lamp, which ends in the colour of the ground. */
  sheen(x: number, y: number, z: number, rx: number, rz: number, middle: number, edge: number, glow: number): this {
    const g = disc(1, 0, 0, 0, 12).scale(rx, 1, rz).translate(x, y, z);
    this.solid(g, edge, glow);
    const c = new Color(middle);
    g.getAttribute('color').setXYZ(0, c.r, c.g, c.b);
    return this;
  }

  /** Rings of a corrugated hose, every other one darker: `seg` as given to `hose`. */
  ribbed(g: BufferGeometry, hex: number, seg: number): this {
    this.solid(g, hex);
    const colour = g.getAttribute('color');
    for (let i = 0; i < colour.count; i++) {
      if (Math.floor(i / (seg + 1)) % 2) colour.setXYZ(i, colour.getX(i) * 0.35, colour.getY(i) * 0.35, colour.getZ(i) * 0.35);
    }
    return this;
  }

  private add(g: BufferGeometry, hex: number, glow?: number, day = 1): void {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const own = new Color(hex);
    const base = [own.r, own.g, own.b];
    const colour = new Float32Array(p.count * 3);
    const lit = new Float32Array(p.count * 4);
    const face = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const lamps = glow === undefined && this.lamps ? shine(p.getX(i), p.getY(i), n.getX(i), n.getY(i), n.getZ(i)) : 0;
      lit.set([lamps, glow ?? 0, day, this.night], i * 4);
      face.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3);
      for (let c = 0; c < 3; c++) colour[i * 3 + c] = base[c]! * (this.lamp ? glow ?? 1 : 1);
    }
    g.setAttribute('color', new Float32BufferAttribute(colour, 3));
    if (!this.lamp) {
      g.setAttribute('lit', new Float32BufferAttribute(lit, 4));
      g.setAttribute('face', new Float32BufferAttribute(face, 3));
    }
    if (this.rise) {
      const face = g.getAttribute('face');
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i);
        const up = this.rise.height(z);
        if (up === 0) continue;
        p.setY(i, p.getY(i) + up);
        if (!face) continue;
        // What lies on the slope faces a little along it.
        const [nx, ny] = [n.getX(i), n.getY(i)];
        const nz = n.getZ(i) - ny * this.rise.slope(z);
        const l = Math.hypot(nx, ny, nz) || 1;
        n.setXYZ(i, nx / l, ny / l, nz / l);
        face.setXYZ(i, nx / l, ny / l, nz / l);
      }
    }
    if (this.bend) {
      for (let i = 0; i < p.count; i++) {
        const [x, z] = around(this.bend, p.getX(i), p.getZ(i));
        // It turns with the lane.
        const [nx, nz] = around(this.bend, p.getX(i) + 0.01 * n.getX(i), p.getZ(i) + 0.01 * n.getZ(i));
        g.getAttribute('face')?.setXYZ(i, (nx - x) * 100, n.getY(i), (nz - z) * 100);
        p.setXYZ(i, x, p.getY(i), z);
      }
    }
    g.deleteAttribute('normal');
    if (!g.index) g.setIndex(Array.from({ length: p.count }, (_, i) => i));
    this.parts.push(g);
  }

  /** One mesh of it all, without the faces that turn their backs on every place the player can look from. */
  geometry(): BufferGeometry {
    return facing(turned(merge(this.parts)));
  }
}

/** All places of the player's eyes, with room around them: before the car, on it, and on the way there and back. */
export const EYES = { x: [-0.5, 2.0], y: [1.05, 3.1], z: [-4.6, -0.8] } as const;

/**
 * Leaves out the faces that are seen from behind, or not at all, from everywhere in `EYES`. They are kept beside, in
 * `userData.backs`: cameras of the replay stand elsewhere.
 */
function facing(g: BufferGeometry): BufferGeometry {
  const p = g.getAttribute('position').array;
  const index = g.index!.array;
  const seen: number[] = [];
  const backs: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const [ax, ay, az] = [p[a]!, p[a + 1]!, p[a + 2]!];
    const [ux, uy, uz] = [p[b]! - ax, p[b + 1]! - ay, p[b + 2]! - az];
    const [vx, vy, vz] = [p[c]! - ax, p[c + 1]! - ay, p[c + 2]! - az];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    // The place in the box that is furthest in front of the face decides.
    const best = nx * (EYES.x[nx > 0 ? 1 : 0] - ax) + ny * (EYES.y[ny > 0 ? 1 : 0] - ay) + nz * (EYES.z[nz > 0 ? 1 : 0] - az);
    (best > 0 ? seen : backs).push(index[i]!, index[i + 1]!, index[i + 2]!);
  }
  g.setIndex(seen);
  g.userData.backs = backs;
  return g;
}

/** Turns a geometry over if the garages are not at +x. */
export function turned(g: BufferGeometry): BufferGeometry {
  if (GARAGE > 0) return g;
  g.scale(-1, 1, 1);
  const face = g.getAttribute('face');
  if (face) for (let i = 0; i < face.count; i++) face.setX(i, -face.getX(i));
  const index = g.index!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  return g;
}

/** A bar without ends. */
export function bar(a: V3, b: V3, radius: number, seg = 4): BufferGeometry {
  const g = limb([...a], [...b], radius, seg);
  // The caps come last.
  g.setIndex(Array.from(g.index!.array).slice(0, seg * 6));
  return g;
}

/** A lying disc, seen from above. */
export const disc = (r: number, x: number, y: number, z: number, seg: number): BufferGeometry => new CircleGeometry(r, seg).rotateX(-Math.PI / 2).translate(x, y, z);

/** An upright tube that narrows, without ends. */
export const openCone = (top: number, bottom: number, height: number, x: number, y: number, z: number, seg: number): BufferGeometry =>
  new CylinderGeometry(top, bottom, height, seg, 1, true).translate(x, y, z);

/** A smooth hose through several points. */
export function hose(points: readonly V3[], radius: number, steps: number, seg = 5): BufferGeometry {
  return new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, radius, seg);
}

/** Points on a hanging bow from `a` to `b`, `sag` metres deeper in the middle than halfway between them. */
export function bow(a: V3, b: V3, sag: number, steps = 4): V3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t] as const;
  });
}

/** Clothes of someone who waits: jacket, trousers, helmet. */
export type Clothes = readonly [jacket: number, trousers: number, helmet: number];

export type Waiting = 'stand' | 'crouch' | 'arms' | 'lean';

/** A level ring of a body: its middle, and half its width and depth. */
type Ring = readonly [x: number, y: number, z: number, wide: number, deep: number];

/** A body through level rings from top to bottom, whose corners `at` puts into the world. */
function rings(list: readonly Ring[], seg: number, at: (x: number, y: number, z: number) => V3): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  list.forEach(([x, y, z, wide, deep], i) => {
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      position.push(...at(x + wide * Math.sin(a), y, z + deep * Math.cos(a)));
      if (!i || k === seg) continue;
      const n = (i - 1) * (seg + 1) + k;
      index.push(n, n + seg + 1, n + 1, n + 1, n + seg + 1, n + seg + 2);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Someone at the next box: in a loose dark suit with belt and boots, and a helmet with a visor. */
export function mechanic(paint: Paint, x: number, z: number, yaw: number, [suit, legs, helmet]: Clothes, pose: Waiting, accent: number): void {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const at = (px: number, py: number, pz: number): V3 => [x + px * c + pz * s, py, z - px * s + pz * c];
  const low = pose === 'crouch' ? 0.42 : 0;
  // How far the shoulders are before the hips, and how high the hips and the neck are.
  const ahead = pose === 'crouch' ? 0.26 : pose === 'lean' ? 0.4 : 0.05;
  const hip = 0.93 - low;
  const neck = 1.5 - low * 1.1 - (pose === 'lean' ? 0.17 : 0);
  const up = neck - hip;
  paint.spots.push([x, z, 0.42, 0.42]);
  for (const k of [-1, 1]) {
    const foot = 0.15 * k;
    const step = low ? 0.16 * k : 0.07 * k;
    const knee = low ? 0.34 : 0.05 + step * 0.5;
    const kneeY = low ? 0.48 : 0.5;
    const leg: Ring[] = [[0.09 * k, hip + 0.02, 0, 0.105, 0.125], [0.12 * k, (hip + kneeY) / 2, knee * 0.55, 0.1, 0.11], [0.15 * k, kneeY, knee, 0.082, 0.09], [0.15 * k, 0.3, (knee + step) / 2, 0.085, 0.095], [foot, 0.17, step, 0.078, 0.084], [foot, 0.13, step, 0.05, 0.056], [foot, 0.02, step, 0.05, 0.07]];
    paint.solid(rings(leg, 6, at), legs);
    paint.solid(limb([...at(foot, 0.05, step - 0.05)], [...at(foot * 1.15, 0.045, step + 0.19)], 0.048, 5), 0x101214);
    const busy = pose !== 'stand';
    const elbow: V3 = [0.3 * k, neck - 0.36, ahead + (busy ? 0.1 : -0.04)];
    paint.solid(rings([[0.17 * k, neck - 0.045, ahead, 0.05, 0.06], [0.215 * k, neck - 0.1, ahead, 0.075, 0.08], [0.25 * k, neck - 0.22, ahead + 0.02, 0.066, 0.072], [elbow[0], elbow[1] - 0.03, elbow[2], 0.056, 0.062]], 5, at), suit);
    paint.solid(rings([[0.228 * k, neck - 0.15, ahead + 0.008, 0.079, 0.083], [0.242 * k, neck - 0.2, ahead + 0.016, 0.075, 0.079]], 5, at), accent);
    const hand = pose === 'arms' ? at(-0.08 * k, neck - 0.33, ahead + 0.27) : busy ? at(0.12 * k, neck - 0.4 - low * 0.3, ahead + 0.36) : at(0.25 * k, hip - 0.02, 0.12);
    paint.solid(limb([...at(...elbow)], [...hand], 0.05, 5), suit);
    paint.solid(sphere(0.052, ...hand, 5), 0x15181a);
  }
  const t = (k: number) => hip + up * k;
  // Seat, belt, chest, shoulders and collar, on a round back.
  const lean = (k: number) => ahead * k ** 0.8 - 0.04 * Math.sin(k * Math.PI) * (ahead > 0.1 ? 1 : 0);
  paint.solid(rings([[0, t(0.2), lean(0.2), 0.165, 0.12], [0, t(0.05), 0, 0.185, 0.145], [0, t(-0.1), 0, 0.17, 0.135], [0, t(-0.2), 0, 0.08, 0.07]], 8, at), legs);
  paint.solid(rings([[0, t(0.3), lean(0.3), 0.172, 0.13], [0, t(0.19), lean(0.19), 0.172, 0.13]], 8, at), 0x0d0f10);
  paint.solid(rings([[0, t(1.06), lean(1), 0.06, 0.062], [0, t(1), lean(1), 0.085, 0.082], [0, t(0.93), lean(0.93), 0.18, 0.11], [0, t(0.8), lean(0.8), 0.208, 0.135], [0, t(0.5), lean(0.5), 0.195, 0.142], [0, t(0.32), lean(0.32), 0.19, 0.142], [0, t(0.28), lean(0.28), 0.165, 0.12]], 8, at), suit);
  const [hx, hy, hz] = [ahead + 0.02, neck + 0.16, 0];
  const head = (g: BufferGeometry) => g.scale(0.93, 1.03, 1.1).rotateY(yaw).translate(...at(hz, hy, hx));
  paint.solid(head(new SphereGeometry(0.138, 9, 6)), helmet);
  paint.solid(head(new SphereGeometry(0.143, 6, 2, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.36, Math.PI * 0.24)), 0x0a0e11);
}

/**
 * Someone who only stands, crouches or bends over something there: a few simple shapes, for those seen
 * from afar. `yaw` 0 looks along +z.
 */
export function person(paint: Paint, x: number, z: number, yaw: number, [jacket, trousers, helmet]: Clothes, pose: Waiting = 'stand', y = 0): void {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const at = (px: number, py: number, pz: number): V3 => [x + px * c + pz * s, y + py, z - px * s + pz * c];
  const low = pose === 'crouch' ? 0.42 : 0;
  const ahead = pose === 'crouch' ? 0.28 : pose === 'lean' ? 0.36 : 0;
  const hip = 0.92 - low;
  const neck = 1.46 - low * 1.1 - (pose === 'lean' ? 0.16 : 0);
  const [slim, round] = [3, 5];
  if (y === 0) paint.spots.push([x, z, 0.42, 0.42]);
  for (const k of [-1, 1]) {
    if (low) {
      paint.solid(bar(at(0.1 * k, hip, 0), at(0.17 * k, 0.5, 0.34), 0.085, slim), trousers);
      paint.solid(bar(at(0.17 * k, 0.5, 0.34), at(0.13 * k, 0.05, 0.02 + 0.1 * k), 0.065, slim), trousers);
    } else paint.solid(bar(at(0.09 * k, hip, 0), at(0.13 * k, 0.05, 0.05 * k), 0.085, slim), trousers);
    const elbow = at(0.27 * k, neck - 0.36, ahead + (pose === 'stand' ? 0.02 : 0.12));
    paint.solid(bar(at(0.2 * k, neck - 0.07, ahead), elbow, 0.058, slim), jacket);
    paint.solid(bar(elbow, pose === 'stand' ? at(0.24 * k, hip - 0.04, ahead + 0.14) : at(pose === 'arms' ? -0.08 * k : 0.12 * k, neck - 0.32 - low * 0.6, ahead + 0.36), 0.046, slim), jacket);
  }
  paint.solid(bar(at(0, hip - 0.08, 0), at(0, hip + 0.12, ahead * 0.3), 0.165, round), trousers);
  paint.solid(bar(at(0, hip + 0.1, ahead * 0.25), at(0, hip + 0.3, ahead * 0.5), 0.17, round), jacket);
  paint.solid(limb([...at(0, hip + 0.28, ahead * 0.45)], [...at(0, neck, ahead)], 0.2, round), jacket);
  paint.solid(new SphereGeometry(0.135, 6, 4).translate(...at(0, neck + 0.16, ahead + 0.02)), helmet);
}
