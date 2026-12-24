import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { BELLY, CHEST, ELBOW_MID, FINGERS, FOOT, FOREARM, HEAD, HIP_MID, JOINT, KNEE_MID, PALM, PELVIS, SHIN, SHOULDER_MID, THIGH, TIPS, TOES, UPPER_ARM } from './crew-body.ts';
import { AREA, CAPE_Y, HEAD_Y, LIMB_Y, SHEET_H, SHEET_W, TORSO_Y } from './crew-kit.ts';
import type { Area, Kit } from './crew-kit.ts';
import { box, colored, limb } from './geo.ts';

/*
 * The shape of a crew member: loose overalls with belt and cuffs, knee pads, gloves with fingers, high shoes, and a
 * helmet. Every part is a tube of rings, whose picture lies in one sheet with all clothes (`crew-kit.ts`). Folds that
 * change the outline are in the rings, the finer ones in the picture. Parts bring a coarse second set of faces,
 * which only throws the shadow.
 */

/** Which bones a height of a tube follows, and how much. */
type Weights = readonly (readonly [bone: number, weight: number])[];
/** A ring: height, half width, how deep it is to the front and to the back, and its middle. */
interface Ring {
  y: number;
  w: number;
  f: number;
  b: number;
  x: number;
  z: number;
}

/** Everything that makes one mesh, with the faces for the shadow apart. */
export class Shape {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly uv: number[] = [];
  private readonly c: number[] = [];
  private readonly si: number[] = [];
  private readonly sw: number[] = [];
  private readonly faces: number[] = [];
  private readonly dark: number[] = [];

  /**
   * Takes over a finished part of one colour that follows one bone. `shadow`: it throws one. `picture`: its place in
   * the sheet, and where on it a point is, from 0 to 1; without it the part has none.
   */
  part(g: BufferGeometry, bone: number, shadow = true, picture?: { area: Area; at: (x: number, y: number, z: number) => readonly [number, number] }): void {
    const first = this.p.length / 3;
    const [p, n, c] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('color')];
    const [x, y, w, h] = picture?.area ?? AREA.plain;
    for (let i = 0; i < p.count; i++) {
      this.p.push(p.getX(i), p.getY(i), p.getZ(i));
      this.n.push(n.getX(i), n.getY(i), n.getZ(i));
      const [u, v] = picture?.at(p.getX(i), p.getY(i), p.getZ(i)) ?? [0.5, 0.5];
      this.uv.push((x + w * u) / SHEET_W, 1 - (y + h * v) / SHEET_H);
      this.c.push(c.getX(i), c.getY(i), c.getZ(i));
      this.si.push(bone, 0, 0, 0);
      this.sw.push(1, 0, 0, 0);
    }
    const index = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i);
    for (const i of index) {
      this.faces.push(first + i);
      if (shadow) this.dark.push(first + i);
    }
  }

  /** Like `part`, but every vertex says its own bone. */
  strand(g: BufferGeometry, boneOf: (y: number) => number): void {
    const first = this.p.length / 3;
    this.part(g, 0);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) this.si[(first + i) * 4] = boneOf(p.getY(i));
  }

  /** Like `part`, but every vertex follows several bones, by where it is. It throws no shadow. */
  sheet(g: BufferGeometry, follow: (x: number, z: number) => Weights): void {
    const first = this.p.length / 3;
    this.part(g, 0, false);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) follow(p.getX(i), p.getZ(i)).forEach(([bone, weight], k) => {
      this.si[(first + i) * 4 + k] = bone;
      this.sw[(first + i) * 4 + k] = weight;
    });
  }

  /**
   * A tube through rings from top to bottom. `area` is its place in the sheet: across once around it from the front
   * over the left side, down between two heights. `flip`: the picture is turned over. `n`: 2 is round, more is boxier.
   * `skip`: for the shadow, take every so many rings; 0 for none. `lying`: it is laid forwards onto
   * the ground, with its front up.
   */
  tube(rings: readonly Ring[], seg: number, follow: (y: number) => Weights, area: Area, [y0, y1]: readonly [number, number], o: { flip?: boolean; n?: number; skip?: number; tint?: number; swell?: (a: number, y: number) => number; open?: boolean; lying?: boolean } = {}): void {
    const { flip = false, n = 2.2, skip = 2, tint = 0xffffff, swell, open = false, lying = false } = o;
    const first = this.p.length / 3;
    const row = seg + 1;
    const [ax, ay, aw, ah] = area;
    const own = new Color(tint);
    for (const ring of rings) {
      const v = Math.min(1, Math.max(0, (y0 - ring.y) / (y0 - y1)));
      const weights = follow(ring.y);
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        const [s, c] = [Math.sin(a), Math.cos(a)];
        const r = (Math.abs(s) ** n + Math.abs(c) ** n) ** (-1 / n) * (1 + (swell?.(a % (Math.PI * 2), ring.y) ?? 0));
        const deep = ring.z + (c > 0 ? ring.f : ring.b) * c * r;
        if (lying) this.p.push(ring.x + ring.w * s * r, Math.max(0, deep), -ring.y);
        else this.p.push(ring.x + ring.w * s * r, ring.y, deep);
        const u = flip ? 1 - k / seg : k / seg;
        this.uv.push((ax + 1 + (aw - 2) * u) / SHEET_W, 1 - (ay + 1 + (ah - 2) * v) / SHEET_H);
        this.c.push(own.r, own.g, own.b);
        for (let b = 0; b < 4; b++) {
          this.si.push(weights[b]?.[0] ?? 0);
          this.sw.push(weights[b]?.[1] ?? 0);
        }
      }
    }
    const faces: number[] = [];
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < seg; k++) {
        const a = first + i * row + k;
        faces.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
    if (!open) for (const [ring, turn] of [[0, 1], [rings.length - 1, -1]] as const) this.close(first + ring * row, seg, turn, faces);
    this.smooth(first, faces, row, rings.length);
    this.faces.push(...faces);
    if (!skip) return;
    const picked = rings.map((_, i) => i).filter((i) => i % skip === 0 || i === rings.length - 1);
    for (let i = 0; i < picked.length - 1; i++) {
      for (let k = 0; k < seg; k += 2) {
        const [a, b] = [first + picked[i]! * row + k, first + picked[i + 1]! * row + k];
        this.dark.push(a, b, a + 2, a + 2, b, b + 2);
      }
    }
  }

  /** Closes a ring with a fan of its own corners. */
  private close(at: number, seg: number, turn: 1 | -1, faces: number[]): void {
    for (let k = 1; k < seg - 1; k++) faces.push(at, turn > 0 ? at + k : at + k + 1, turn > 0 ? at + k + 1 : at + k);
  }

  /** Normals of a tube, the same on both sides of its seam. */
  private smooth(first: number, faces: readonly number[], row: number, count: number): void {
    const n = this.n;
    const p = this.p;
    for (let i = n.length; i < p.length; i++) n.push(0);
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [faces[i]! * 3, faces[i + 1]! * 3, faces[i + 2]! * 3];
      const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
      const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
      const m = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
      for (const at of [a, b, c]) for (let k = 0; k < 3; k++) n[at + k] = n[at + k]! + m[k]!;
    }
    for (let i = 0; i < count; i++) {
      const [a, b] = [(first + i * row) * 3, (first + i * row + row - 1) * 3];
      for (let k = 0; k < 3; k++) n[a + k] = n[b + k] = n[a + k]! + n[b + k]!;
    }
    for (let i = first * 3; i < p.length; i += 3) {
      const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1;
      for (let k = 0; k < 3; k++) n[i + k] = n[i + k]! / l;
    }
  }

  /** The mesh, and how many of its indices are for the picture; those for the shadow follow. */
  build(): { geometry: BufferGeometry; seen: number } {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.si), 4));
    g.setAttribute('skinWeight', new Float32BufferAttribute(this.sw, 4));
    g.setIndex([...this.faces, ...this.dark]);
    return { geometry: g, seen: this.faces.length };
  }
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** From the first bone over the ones between them to the last, each taking over around its height. */
const blend = (bones: readonly number[], turns: readonly (readonly [number, number])[]) => (y: number): Weights => {
  for (let i = turns.length - 1; i >= 0; i--) {
    const [from, to] = turns[i]!;
    if (y > from) continue;
    const w = clamp((from - y) / (from - to));
    return w === 1 ? [[bones[i + 1]!, 1]] : [[bones[i]!, 1 - w], [bones[i + 1]!, w]];
  }
  return [[bones[0]!, 1]];
};

/** What sets one crew member apart. */
export interface Person {
  /** The thumb of the right hand lies flat beside the palm. */
  flatThumb?: boolean;
  kit: Kit;
  /** Size against 1.80 m, and how broad. */
  large: number;
  broad: number;
  helmet: 'full' | 'peak' | 'headset';
  /** Which of the helmet pictures: dark, with goggles, light. */
  shell: 0 | 1 | 2;
  /** Shade of the helmet. */
  tint?: number;
  /** Wears a lighter vest. */
  vest?: boolean;
  /** Light shoulders over the overalls: the one who cleans the windscreen. */
  cape?: boolean;
}

type Row = readonly [y: number, w: number, f: number, b: number, z?: number];
const stack = (rows: readonly Row[], x = 0, z = 0, wide = 1): Ring[] => rows.map(([y, w, f, b, dz = 0]) => ({ y, w: w * wide, f: f * (wide * 0.6 + 0.4), b: b * (wide * 0.6 + 0.4), x, z: z + dz }));

const TORSO: readonly Row[] = [
  [1.562, 0.07, 0.068, 0.072, 0.008], [1.535, 0.078, 0.076, 0.078, 0.004], [1.508, 0.082, 0.074, 0.084, -0.002], [1.494, 0.118, 0.084, 0.1, -0.006], [1.474, 0.17, 0.1, 0.118, -0.01], [1.435, 0.208, 0.12, 0.134, -0.01],
  [1.385, 0.21, 0.136, 0.142, -0.006], [1.32, 0.21, 0.145, 0.146], [1.25, 0.2, 0.14, 0.14], [1.19, 0.194, 0.138, 0.134], [1.145, 0.194, 0.145, 0.138], [1.115, 0.188, 0.144, 0.137], [1.1, 0.168, 0.125, 0.12],
  [1.04, 0.17, 0.126, 0.126], [1.025, 0.183, 0.133, 0.14], [0.97, 0.194, 0.13, 0.158], [0.9, 0.196, 0.126, 0.16], [0.845, 0.168, 0.11, 0.135], [0.81, 0.09, 0.07, 0.08],
];
const VEST: readonly Row[] = [[1.42, 0.2, 0.115, 0.13, -0.01], [1.4, 0.216, 0.138, 0.146, -0.008], [1.32, 0.218, 0.152, 0.153], [1.25, 0.208, 0.147, 0.148], [1.19, 0.202, 0.146, 0.142], [1.15, 0.2, 0.15, 0.144], [1.14, 0.18, 0.13, 0.13]];
/** The light shoulders: over the collar bones and blades, and over the upper arms. */
const CAPE: readonly Row[] = [[1.512, 0.086, 0.079, 0.089, -0.002], [1.497, 0.124, 0.09, 0.106, -0.006], [1.476, 0.176, 0.106, 0.124, -0.01], [1.436, 0.214, 0.126, 0.14, -0.01], [1.385, 0.217, 0.143, 0.149, -0.006], [1.335, 0.217, 0.151, 0.153], [1.328, 0.2, 0.13, 0.135]];
const CAPE_ARM: readonly Row[] = [[1.468, 0.032, 0.04, 0.042], [1.454, 0.054, 0.064, 0.066], [1.42, 0.072, 0.082, 0.084], [1.37, 0.08, 0.091, 0.093], [1.32, 0.08, 0.088, 0.089], [1.275, 0.077, 0.085, 0.084], [1.268, 0.066, 0.074, 0.074]];
const HEM: readonly Row[] = [[1.16, 0.188, 0.138, 0.132], [1.115, 0.2, 0.153, 0.148], [1.05, 0.197, 0.15, 0.16], [0.985, 0.204, 0.146, 0.172], [0.955, 0.202, 0.143, 0.172], [0.95, 0.18, 0.12, 0.145]];
const LEG: readonly Row[] = [
  [1.0, 0.06, 0.06, 0.08], [0.95, 0.094, 0.108, 0.125], [0.88, 0.108, 0.122, 0.138], [0.8, 0.11, 0.12, 0.128], [0.71, 0.102, 0.113, 0.114], [0.64, 0.095, 0.104, 0.108], [0.585, 0.093, 0.104, 0.098],
  [0.555, 0.087, 0.104, 0.085], [0.51, 0.084, 0.101, 0.078], [0.465, 0.084, 0.098, 0.083], [0.435, 0.087, 0.09, 0.096], [0.37, 0.087, 0.084, 0.104], [0.3, 0.085, 0.082, 0.102], [0.235, 0.082, 0.082, 0.092], [0.195, 0.084, 0.088, 0.09],
  [0.17, 0.072, 0.074, 0.076], [0.155, 0.054, 0.058, 0.06], [0.1, 0.05, 0.054, 0.054],
];
const ARM: readonly Row[] = [
  [1.462, 0.028, 0.036, 0.038], [1.45, 0.048, 0.058, 0.06], [1.418, 0.066, 0.076, 0.078], [1.37, 0.074, 0.085, 0.087], [1.32, 0.074, 0.082, 0.083], [1.26, 0.07, 0.078, 0.076], [1.2, 0.069, 0.075, 0.073],
  [1.165, 0.066, 0.068, 0.074], [1.13, 0.063, 0.063, 0.074], [1.095, 0.064, 0.067, 0.071], [1.055, 0.066, 0.071, 0.07], [1.0, 0.061, 0.066, 0.064], [0.95, 0.056, 0.06, 0.06], [0.918, 0.058, 0.063, 0.062], [0.9, 0.046, 0.049, 0.05],
];

/** Cloth is never smooth: a few slow waves around a limb, stronger where it is loose. */
const loose = (phase: number, strength: number) => (a: number, y: number) =>
  strength * (Math.sin(y * 41 + a + phase) * Math.sin(a * 2 + phase * 1.7) + 0.6 * Math.sin(y * 23 - a * 3 + phase));

/** Rounded solid of revolution-like rings for the helmet: shell, chin bar at the front, open at the neck. */
const SHELL: readonly Row[] = [
  [1.829, 0.03, 0.035, 0.04, -0.012], [1.822, 0.066, 0.078, 0.09, -0.012], [1.804, 0.094, 0.11, 0.124, -0.011], [1.776, 0.115, 0.134, 0.146, -0.009], [1.741, 0.127, 0.148, 0.159, -0.007], [1.706, 0.131, 0.153, 0.162, -0.005],
  [1.671, 0.131, 0.155, 0.16, -0.004], [1.634, 0.128, 0.158, 0.152, -0.002], [1.606, 0.123, 0.166, 0.142], [1.578, 0.115, 0.168, 0.128, 0.002], [1.557, 0.103, 0.157, 0.112, 0.004], [1.55, 0.08, 0.125, 0.09, 0.004],
];
/** Head without a helmet: crown, brow, cheeks, jaw and neck. */
const FACE: readonly Row[] = [
  [1.816, 0.026, 0.03, 0.036, -0.004], [1.808, 0.052, 0.062, 0.07, -0.004], [1.785, 0.07, 0.086, 0.094, -0.003], [1.75, 0.078, 0.098, 0.102], [1.72, 0.078, 0.096, 0.1, 0.002], [1.702, 0.077, 0.093, 0.094, 0.003], [1.68, 0.075, 0.094, 0.086, 0.004],
  // The jaw: from the ears down to a narrow chin, while the nape already goes back out to the neck.
  [1.655, 0.071, 0.095, 0.074, 0.005], [1.632, 0.064, 0.097, 0.064, 0.005], [1.612, 0.052, 0.09, 0.064, 0.003], [1.598, 0.056, 0.058, 0.066, 0], [1.572, 0.058, 0.053, 0.063, 0.002], [1.54, 0.062, 0.054, 0.062, 0.004], [1.505, 0.062, 0.056, 0.058, 0.004],
];

/** Adds a body whose bones are counted from `base`. */
export function addBody(shape: Shape, base: number, person: Person): void {
  const { kit, broad, helmet, shell } = person;
  const at = (bones: readonly number[]) => bones.map((b) => base + b);
  const area = (name: 'torso' | 'leg' | 'arm'): Area => {
    const [x, y, w, h] = AREA[name];
    return [x + kit * AREA.kitWidth, y, w, h];
  };
  const J = JOINT;
  shape.tube(stack(TORSO, 0, 0, broad), 20, blend(at([HEAD, CHEST, BELLY, PELVIS]), [[1.57, 1.5], [1.33, 1.15], [1.13, 1.01]]), area('torso'), TORSO_Y, { n: 2.35, swell: loose(base, 0.008) });
  // A vest in the car controller's grey over the overalls, to tell him from others who stand close.
  if (person.vest) shape.tube(stack(VEST, 0, 0, broad), 20, blend(at([HEAD, CHEST, BELLY, PELVIS]), [[1.57, 1.5], [1.33, 1.15], [1.13, 1.01]]), [AREA.kitWidth, AREA.torso[1], AREA.torso[2], AREA.torso[3]], TORSO_Y, { n: 2.35, swell: loose(base, 0.008), skip: 0 });
  if (person.cape) shape.tube(stack(CAPE, 0, 0, broad), 20, blend(at([HEAD, CHEST, BELLY]), [[1.57, 1.5], [1.33, 1.15]]), AREA.cape, CAPE_Y, { n: 2.35, swell: loose(base, 0.008), skip: 0, open: true });
  // A jacket's hem hangs over the belt.
  if (kit === 3) shape.tube(stack(HEM, 0, 0, broad), 20, blend(at([CHEST, BELLY, PELVIS]), [[1.33, 1.15], [1.13, 0.98]]), AREA.plain, TORSO_Y, { n: 2.35, swell: loose(base, 0.02), skip: 0, tint: 0x1a656b });
  // Neck: a hood of dark cloth between collar and helmet.
  if (helmet !== 'headset') shape.tube(stack([[1.62, 0.08, 0.09, 0.09, 0.012], [1.56, 0.074, 0.082, 0.08, 0.012], [1.51, 0.068, 0.07, 0.074]]), 10, () => [[base + HEAD, 1]], AREA.black, [2, 1], { skip: 0 });

  for (const [side, s] of [[0, 1], [1, -1]] as const) {
    const flip = side === 1;
    const [ax, az] = [s * J.shoulder[0], J.shoulder[2]];
    shape.tube(stack(ARM, ax, az, broad), 12, blend(at([CHEST, SHOULDER_MID + side, UPPER_ARM + side, ELBOW_MID + side, FOREARM + side]), [[1.55, 1.43], [1.4, 1.31], [1.185, 1.125], [1.135, 1.075]]), area('arm'), LIMB_Y.arm, { flip, swell: loose(base + 2 + side, 0.022) });
    if (person.cape) shape.tube(stack(CAPE_ARM, ax, az, broad), 12, blend(at([CHEST, SHOULDER_MID + side, UPPER_ARM + side, ELBOW_MID + side]), [[1.55, 1.43], [1.4, 1.31], [1.185, 1.125]]), AREA.cape, CAPE_Y, { flip, swell: loose(base + 2 + side, 0.022), skip: 0 });
    addHand(shape, base, side, side === 1 && person.flatThumb);
    const lx = s * J.hipX;
    shape.tube(stack(LEG, lx, 0, broad), 14, blend(at([PELVIS, HIP_MID + side, THIGH + side, KNEE_MID + side, SHIN + side]), [[1.0, 0.95], [0.93, 0.82], [0.57, 0.51], [0.51, 0.45]]), area('leg'), LIMB_Y.leg, { flip, swell: loose(base + 5 + side * 2, 0.02) });
    addShoe(shape, base, side);
  }

  if (kit !== 3) belongings(shape, base, base % 60 ? 1 : -1);
  const head = () => [[base + HEAD, 1]] as const;
  if (helmet === 'headset') {
    // Cap, face with glasses, and a headset over it.
    shape.tube(stack(FACE), 18, head, AREA.hood, [HEAD_Y[0] - SIT, HEAD_Y[1] - SIT], { n: 2, swell: (a, y) => (Math.min(a, Math.PI * 2 - a) < 0.2 && y < 1.702 && y > 1.655 ? 0.13 : 0) });
    const bone = base + HEAD;
    for (const s of [1, -1]) {
      shape.part(colored(limb([s * 0.07, 1.685, -0.004], [s * 0.108, 1.685, -0.004], 0.04, 12), 0x15191b), bone);
      shape.part(colored(limb([s * 0.108, 1.685, -0.004], [s * 0.114, 1.685, -0.004], 0.026, 10), 0xf0b020), bone, false);
      for (const [from, to] of [[0, 1], [1, 2], [2, 3]] as const) {
        const over = (k: number): [number, number, number] => [s * 0.1 * Math.cos((k / 3) * 1.5708), 1.72 + 0.105 * Math.sin((k / 3) * 1.5708), -0.006];
        shape.part(colored(limb(over(from), over(to), 0.0085, 6), 0x15191b), bone, false);
      }
    }
    shape.part(colored(limb([0.1, 1.67, 0.02], [0.04, 1.62, 0.115], 0.0045, 5), 0x15191b), bone, false);
    shape.part(colored(box(0.13, 0.008, 0.075, 0, 1.742, 0.125), 0x155055), bone);
    return;
  }
  const low = (rows: readonly Row[]): Row[] => rows.map(([y, w, f, b, z = 0]) => [y - DROP, w * 0.97, f * 0.96, b * 0.96, z + 0.012]);
  shape.tube(stack(low(SHELL)), 22, head, AREA[`shell${shell}`], [HEAD_Y[0] - DROP, HEAD_Y[1] - DROP], { n: 2.05, swell: brow, tint: person.tint });
  if (helmet === 'peak') shape.part(peak().translate(0, -DROP, 0.012), base + HEAD);
}

/** How deep a bare head sits between the shoulders, against its picture. */
const SIT = 0.02;
/** How far a helmet is pulled down over the collar. */
const DROP = 0.022;
/** The opening of a helmet lies a little deeper than its rim, and the chin bar juts out. */
function brow(a: number, height: number): number {
  const y = height + DROP;
  const off = Math.min(a, Math.PI * 2 - a);
  const open = y < 1.76 && y > 1.62 ? clamp((1.35 - off) * 5) : 0;
  const chin = y < 1.615 ? clamp((0.95 - off) * 1.6) : 0;
  return -0.045 * open + 0.03 * chin;
}

/** The peak of the second kind of helmet: a thin shield over the eyes, bent around the brow. */
function peak(): BufferGeometry {
  const rows: number[] = [];
  const index: number[] = [];
  const N = 8;
  for (let k = 0; k <= N; k++) {
    const a = ((k / N) * 2 - 1) * 0.95;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    // At the shell, at the tip, and the same a little lower.
    for (const low of [0, 1]) {
      rows.push(0.125 * s, 1.772 - 0.018 * low - 0.012 * (1 - c), 0.118 * c + 0.012);
      rows.push(0.105 * s, 1.762 - 0.006 * low - 0.05 * (1 - c), 0.15 + 0.125 * Math.max(0, c - 0.42));
    }
    if (k === N) break;
    const i = k * 4;
    index.push(i, i + 1, i + 4, i + 4, i + 1, i + 5, i + 2, i + 6, i + 3, i + 6, i + 7, i + 3, i + 1, i + 3, i + 5, i + 5, i + 3, i + 7);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(rows, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return colored(flat, 0x12191c);
}

/** A radio with its aerial and a pouch, on the belt behind. */
function belongings(shape: Shape, base: number, side: 1 | -1): void {
  const bone = base + BELLY;
  shape.part(colored(box(0.05, 0.09, 0.03, side * 0.085, 1.065, -0.137).rotateY(side * 0.18), 0x15191b), bone);
  shape.part(colored(limb([side * 0.105, 1.1, -0.12], [side * 0.11, 1.22, -0.14], 0.0045, 5), 0x15191b), bone, false);
  shape.part(colored(box(0.028, 0.07, 0.085, side * 0.172, 1.04, 0.0), 0x101416), bone);
}

const HAND_AREA = () => AREA.glove;
function addHand(shape: Shape, base: number, side: 0 | 1, flat = false): void {
  const s = side ? -1 : 1;
  const J = JOINT;
  const [x, z] = [s * J.shoulder[0], J.shoulder[2]];
  const W = J.wrist;
  const flip = side === 1;
  // Cuff over the sleeve, wrist, back of the hand up to the knuckles.
  const hand = blend([base + FOREARM + side, base + PALM + side], [[W + 0.012, W - 0.02]]);
  shape.tube(stack([
    [W + 0.075, 0.045, 0.049, 0.049], [W + 0.07, 0.055, 0.058, 0.058], [W + 0.03, 0.046, 0.049, 0.049], [W + 0.004, 0.033, 0.039, 0.039], [W - 0.02, 0.029, 0.041, 0.039], [W - 0.055, 0.026, 0.05, 0.046], [W - 0.088, 0.024, 0.05, 0.047], [W - 0.1, 0.015, 0.043, 0.041],
  ], x, z), 10, hand, HAND_AREA(), [W + 0.08, W - 0.19], { flip, n: 2.6, skip: 3 });
  // Four fingers, each bent at two joints.
  const K = J.knuckle;
  const M = J.middle;
  const digit = blend([base + PALM + side, base + FINGERS + side, base + TIPS + side], [[K + 0.012, K - 0.008], [M + 0.01, M - 0.008]]);
  ([[0.034, 0.95], [0.0115, 1.06], [-0.0115, 1], [-0.033, 0.82]] as const).forEach(([dz, long]) => {
    const end = M - 0.048 * long;
    shape.tube(stack([
      [K + 0.016, 0.0125, 0.012, 0.012], [K, 0.0145, 0.0125, 0.0125], [M, 0.0135, 0.012, 0.012], [end + 0.012, 0.012, 0.011, 0.011], [end, 0.006, 0.006, 0.006],
    ], x, z + dz), 6, digit, HAND_AREA(), [W + 0.08, W - 0.19], { flip, skip: 0 });
  });
  // The thumb stands across to them, or lies beside a palm that presses on something flat.
  const across = flat ? 0.0035 : 0.0115;
  shape.tube([[-0.018, 0.012, 0.03], [-0.045, 0.0155, 0.052], [-0.072, 0.0145, 0.062], [-0.098, 0.0125, 0.06], [-0.11, 0.006, 0.056]].map(([dy, r, dz], i) => ({ y: W + dy!, w: r!, f: r!, b: r!, x: x - s * (0.008 + across * i), z: z + dz! })), 7, () => [[base + PALM + side, 1]], HAND_AREA(), [W + 0.08, W - 0.19], { flip, skip: 0 });
}

/** A shoe from heel to toe with a flat sole, and its shaft. */
const SHOE: readonly Row[] = [
  [0.08, 0.016, 0.025, 0.04, 0.045], [0.073, 0.032, 0.05, 0.055, 0.045], [0.045, 0.041, 0.068, 0.06, 0.045], [0.0, 0.043, 0.075, 0.06, 0.045], [-0.04, 0.043, 0.06, 0.06, 0.045], [-0.08, 0.047, 0.04, 0.06, 0.045],
  [-0.12, 0.053, 0.027, 0.055, 0.04], [-0.16, 0.052, 0.022, 0.05, 0.035], [-0.187, 0.044, 0.019, 0.045, 0.028], [-0.201, 0.032, 0.015, 0.04, 0.027], [-0.207, 0.018, 0.01, 0.03, 0.025],
];
function addShoe(shape: Shape, base: number, side: 0 | 1): void {
  const x = (side ? -1 : 1) * JOINT.hipX;
  const foot = base + FOOT + side;
  const flip = side === 1;
  shape.tube(stack([[0.185, 0.04, 0.044, 0.046], [0.178, 0.05, 0.055, 0.056], [0.13, 0.046, 0.054, 0.056], [0.085, 0.041, 0.05, 0.06]], x), 10, () => [[foot, 1]], AREA.black, [2, 1], { flip, skip: 0 });
  shape.tube(stack(SHOE, x), 12, blend([foot, base + TOES + side], [[-0.1, -0.14]]), AREA.shoe, [0.08, -0.205], { flip, n: 2.6, skip: 3, lying: true });
}
