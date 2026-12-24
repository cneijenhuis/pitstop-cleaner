import { BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, Float32BufferAttribute, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { GARAGE } from '../../sides.ts';
import { limb, merge, sphere } from '../geo.ts';
import { SIGNS, SIGN_SIZE } from './signs.ts';
import type { Sign } from './signs.ts';

/*
 * What stands still in the pit lane is drawn without lights: its light is worked out once, here, and kept in the
 * colours of its corners. Places are given with +x towards the garages and turned over at the end if those are on
 * the other side of the car.
 */

export type V3 = readonly [number, number, number];

/** The lamps hang from the trusses over the working lane, all along it. */
const LAMP_X = 1.4;
const LAMP_Y = 3.3;
/** Sky at dusk, and the lamps, as they colour what they fall on (linear). */
const SKY = [0.33, 0.37, 0.46] as const;
const LAMP = [1.62, 1.42, 1.06] as const;

const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** How strongly the lamps light the ground at `x`: the working lane, a little of the driving lane, nothing beyond. */
export function lampLight(x: number): number {
  return x > LAMP_X ? 1 - 0.45 * smooth(2, 5.5, x - LAMP_X) : 1 - 0.95 * smooth(0, 9.5, LAMP_X - x) ** 0.8;
}

/** Light on a face at (x, y) with the normal (nx, ny): from the sky, from the lamps, and thrown back by the bright ground. */
function shine(x: number, y: number, nx: number, ny: number, nz: number, out: [number, number, number]): void {
  const dx = LAMP_X - x;
  const dy = LAMP_Y - y;
  const d = Math.hypot(dx, dy, 0.6);
  // Lamps stand in a long row, so there is always one in front of a face that looks along the lane.
  const direct = dy > 0 ? Math.max(0, (nx * dx + ny * dy) / d + 0.35 * Math.abs(nz)) / (1 + (d / 4.2) ** 2) : 0;
  const bounce = (0.3 * (1 - 0.6 * ny)) / (1 + (Math.max(0, y - 0.5) / 4) ** 2);
  const lamps = (direct + bounce) * (x > -2 ? 1 : lampLight(x));
  const sky = 0.55 + 0.45 * ny;
  for (let c = 0; c < 3; c++) out[c] = SKY[c]! * sky + LAMP[c]! * lamps;
}

/** A soft dark spot on the ground: middle and half its size. */
export type Spot = readonly [x: number, z: number, rx: number, rz: number];

/** Collects the parts of one mesh, all in the colours of their corners and with a place in the picture of signs. */
export class Paint {
  private readonly parts: BufferGeometry[] = [];
  /** Where something stands on the ground. */
  readonly spots: Spot[] = [];

  /** A plain body of one colour. `glow`: it shines by itself with that strength, instead of being lit. */
  solid(g: BufferGeometry, hex: number, glow?: number): this {
    const [x, y, w, h] = SIGNS.plain;
    const n = g.getAttribute('position').count;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) uv.set([(x + w / 2) / SIGN_SIZE, 1 - (y + h / 2) / SIGN_SIZE], i * 2);
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    this.add(g, hex, glow);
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
    if (GARAGE < 0) [uv[0], uv[1], uv[2], uv[3]] = [uv[1]!, uv[0]!, uv[3]!, uv[2]!];
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(corners.flat(), 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv.flat(), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    if (typeof glow !== 'object') this.add(g, tint, glow);
    else {
      this.add(g, tint, 1);
      const colour = g.getAttribute('color');
      for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) colour.setComponent(i, c, colour.getComponent(i, c) * glow[i >> 1]!);
    }
    return this;
  }

  /** A soft light on the ground below a lamp, which ends in the colour of the ground. */
  sheen(x: number, y: number, z: number, rx: number, rz: number, middle: number, edge: number, glow: number): this {
    const g = disc(1, 0, 0, 0, 12).scale(rx, 1, rz).translate(x, y, z);
    this.solid(g, edge, glow);
    const c = new Color(middle);
    g.getAttribute('color').setXYZ(0, c.r * glow, c.g * glow, c.b * glow);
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

  private add(g: BufferGeometry, hex: number, glow?: number): void {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const own = new Color(hex);
    const base = [own.r, own.g, own.b];
    const colour = new Float32Array(p.count * 3);
    const light: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      if (glow === undefined) shine(p.getX(i), p.getY(i), n.getX(i), n.getY(i), n.getZ(i), light);
      else light.fill(glow);
      for (let c = 0; c < 3; c++) colour[i * 3 + c] = base[c]! * light[c]!;
    }
    g.setAttribute('color', new Float32BufferAttribute(colour, 3));
    g.deleteAttribute('normal');
    if (!g.index) g.setIndex(Array.from({ length: p.count }, (_, i) => i));
    this.parts.push(g);
  }

  geometry(): BufferGeometry {
    return turned(merge(this.parts));
  }
}

/** Turns a geometry over if the garages are not at +x. */
export function turned(g: BufferGeometry): BufferGeometry {
  if (GARAGE > 0) return g;
  g.scale(-1, 1, 1);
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

/**
 * Someone who only stands, crouches or bends over something there: a few simple shapes, even fewer if he is seen
 * from `afar`. `yaw` 0 looks along +z.
 */
export function person(paint: Paint, x: number, z: number, yaw: number, [jacket, trousers, helmet]: Clothes, pose: Waiting = 'stand', y = 0, afar = false): void {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const at = (px: number, py: number, pz: number): V3 => [x + px * c + pz * s, y + py, z - px * s + pz * c];
  const low = pose === 'crouch' ? 0.42 : 0;
  const ahead = pose === 'crouch' ? 0.28 : pose === 'lean' ? 0.36 : 0;
  const hip = 0.92 - low;
  const neck = 1.46 - low * 1.1 - (pose === 'lean' ? 0.16 : 0);
  const [slim, round] = afar ? [3, 5] : [5, 7];
  if (y === 0) paint.spots.push([x, z, 0.42, 0.42]);
  for (const k of [-1, 1]) {
    if (low) {
      paint.solid(bar(at(0.1 * k, hip, 0), at(0.17 * k, 0.5, 0.34), 0.085, slim), trousers);
      paint.solid(bar(at(0.17 * k, 0.5, 0.34), at(0.13 * k, 0.05, 0.02 + 0.1 * k), 0.065, slim), trousers);
    } else paint.solid(bar(at(0.09 * k, hip, 0), at(0.13 * k, 0.05, 0.05 * k), 0.085, slim), trousers);
    if (!afar) paint.solid(bar(at(0.13 * k, 0.05, 0.05 * k - 0.04), at(0.13 * k, 0.05, 0.05 * k + 0.2), 0.05, 4), 0x17191b);
    const elbow = at(0.27 * k, neck - 0.36, ahead + (pose === 'stand' ? 0.02 : 0.12));
    paint.solid(bar(at(0.2 * k, neck - 0.07, ahead), elbow, 0.058, slim), jacket);
    paint.solid(bar(elbow, pose === 'stand' ? at(0.24 * k, hip - 0.04, ahead + 0.14) : at(pose === 'arms' ? -0.08 * k : 0.12 * k, neck - 0.32 - low * 0.6, ahead + 0.36), 0.046, slim), jacket);
  }
  paint.solid(bar(at(0, hip - 0.08, 0), at(0, hip + 0.12, ahead * 0.3), 0.165, round), trousers);
  paint.solid(bar(at(0, hip + 0.1, ahead * 0.25), at(0, hip + 0.3, ahead * 0.5), 0.17, round), jacket);
  paint.solid(limb([...at(0, hip + 0.28, ahead * 0.45)], [...at(0, neck, ahead)], 0.2, round), jacket);
  paint.solid(afar ? new SphereGeometry(0.135, 6, 4).translate(...at(0, neck + 0.16, ahead + 0.02)) : sphere(0.135, ...at(0, neck + 0.16, ahead + 0.02), 8), helmet);
  if (pose !== 'stand' && !afar) paint.solid(limb([...at(0, neck + 0.16, ahead + 0.08)], [...at(0, neck + 0.165, ahead + 0.165)], 0.085, 6), 0x14171a);
}
