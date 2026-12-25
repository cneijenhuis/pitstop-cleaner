import { Group, Mesh, MeshStandardMaterial } from 'three';
import type { BufferGeometry } from 'three';
import { daylight, join, paint, sheet, tube } from './cockpit-mesh.ts';
import type { Shade } from './cockpit-mesh.ts';
import { carShape, onShape } from '../cars/current.ts';
import { headGeometry, visorGeometry } from './driver-helmet.ts';
import { limb } from './geo.ts';
import { TEAL, YELLOW } from './hand-glove.ts';
import { add, cross, dot, len, mix, mul, norm, num, step, sub } from './hand-mesh.ts';
import type { V3 } from './hand-mesh.ts';
import { poseSkeleton } from './hand-skeleton.ts';
import type { HandPose } from './hand-skeleton.ts';
import { CAGE_POINTS, gloveCage, placeCage } from './hand-skin.ts';
import { WHEEL, wheelPoint } from './steering.ts';

/*
 * The driver: reclined in the seat, strapped in, both hands on the steering wheel. Everything hangs off
 * `DRIVER_EYE`. The body and the head are separate nodes, so the head can turn later.
 */

const SUIT = 0x14949c;
const SUIT_DARK = 0x0c5a63;
const GLOVE = 0x3b4449;
const BELT = 0xf2b524;
const HARDWARE = 0xc3cccf;
const DARK = 0x22282b;
const CARBON_LIGHT = 0x3b464c;
const SEAT = 0x333b40;
const SEAT_PAD = 0x4d585e;

/*
 * All of it for the driver of the class there is: the eyes, where the head turns (the top of the neck), and the spine
 * from the hips to the neck with the frame of the reclined torso.
 */
let X: number, EY: number, EZ: number;
let HEAD_PIVOT: V3, HIP: V3, NECK: V3, SPINE: V3;
/** Out of the chest: up and forward. */
let CHEST: V3;
let LENGTH: number;
/** The knees are under the dashboard, so far out, high and forward. */
let KNEE: V3;
onShape(({ eye, driver: { head, neck, hips, knee } }) => {
  ({ x: X, y: EY, z: EZ } = eye);
  HEAD_PIVOT = [X, EY + head.y, EZ + head.z];
  HIP = [X, EY + hips.y, EZ + hips.z];
  NECK = [X, EY + neck.y, EZ + neck.z];
  SPINE = norm(sub(NECK, HIP));
  CHEST = [0, SPINE[2], -SPINE[1]];
  LENGTH = len(sub(NECK, HIP));
  KNEE = [knee.x, knee.y, knee.z];
});

/** Torso sections along the spine (0 hips, 1 neck): half width, half depth. */
const TORSO: [t: number, w: number, d: number][] = [
  [-0.12, 0.1, 0.06], [-0.04, 0.165, 0.095], [0.12, 0.172, 0.102], [0.34, 0.158, 0.1], [0.55, 0.172, 0.112],
  [0.72, 0.192, 0.114], [0.84, 0.196, 0.1], [0.92, 0.165, 0.084], [0.98, 0.105, 0.07], [1.04, 0.068, 0.062],
];

function torsoSize(t: number): [number, number] {
  let i = 0;
  while (i < TORSO.length - 2 && (TORSO[i + 1] as V3)[0] < t) i++;
  const [a, b] = [TORSO[i] as V3, TORSO[i + 1] as V3];
  const k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  return [num(a[1], b[1], k), num(a[2], b[2], k)];
}

/** Point on the torso: `a` is the angle around it (0 middle of the chest, positive to the driver's left). */
function onTorso(t: number, a: number, lift = 0): V3 {
  const [w, d] = torsoSize(t);
  const p = (v: number) => Math.sign(v) * Math.abs(v) ** 0.85;
  const [sx, sy] = [-(w + lift) * p(Math.sin(a)), (d + lift) * p(Math.cos(a))];
  return add(add(add(HIP, mul(SPINE, t * LENGTH)), [sx, 0, 0]), mul(CHEST, sy));
}

/** The suit keeps some light even where the cockpit is dark. */
const suitShade: Shade = (p, n) => 0.12 + 0.88 * daylight(p, n);

/** The display lights the driver from below: a touch of brightness on what faces it. */
const displayGlow = (p: V3, n: V3): number => {
  const d = sub(wheelPoint(0, 0, 0.02), p);
  const l = len(d);
  return Math.max(0, dot(n, mul(d, 1 / l))) * Math.max(0, 1 - l / 0.42);
};
const litShade: Shade = (p, n) => suitShade(p, n) * (1 + 0.8 * displayGlow(p, n));

function torso(): BufferGeometry[] {
  const seg = 18;
  const rows = TORSO.map(([t]) => Array.from({ length: seg }, (_, k) => onTorso(t, (k / seg) * Math.PI * 2)));
  return [paint(sheet(rows, true, true), SUIT, litShade)];
}

/** A strap lying on the torso along points (t, angle): a slightly raised band with edges. */
function strap(path: [t: number, a: number][], width: number, hex = BELT, lift = 0.006): BufferGeometry {
  const pts = path.map(([t, a]) => onTorso(t, a, lift));
  const out = path.map(([t, a]) => norm(sub(onTorso(t, a, 0.05), onTorso(t, a, 0))));
  const rows = pts.map((p, i) => {
    const dir = norm(sub(pts[Math.min(pts.length - 1, i + 1)] as V3, pts[Math.max(0, i - 1)] as V3));
    const side = mul(norm(cross(dir, out[i] as V3)), width / 2);
    const o = mul(out[i] as V3, -0.007);
    return [add(sub(p, side), o), sub(p, side), add(p, side), add(add(p, side), o)] as V3[];
  });
  return paint(sheet(rows), hex, (p, n) => 0.25 + 0.75 * daylight(p, n));
}

function belts(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const buckleT = 0.27;
  for (const s of [-1, 1]) {
    parts.push(
      strap([[1.0, s * 1.25], [0.94, s * 0.92], [0.86, s * 0.68], [0.74, s * 0.56], [0.58, s * 0.5], [0.42, s * 0.34], [buckleT + 0.02, s * 0.1]], 0.048),
      strap([[buckleT, s * 0.1], [0.2, s * 0.5], [0.12, s * 0.95], [0.04, s * 1.45]], 0.046),
      // Adjuster on each shoulder strap.
      strap([[0.62, s * 0.51], [0.55, s * 0.47]], 0.06, HARDWARE, 0.01),
    );
  }
  const b = onTorso(buckleT, 0, 0.004);
  parts.push(paint(limb(b, add(b, mul(CHEST, 0.02)), 0.031, 12), HARDWARE, () => 0.45));
  parts.push(paint(limb(b, add(b, mul(CHEST, 0.024)), 0.013, 8), DARK, () => 1));
  return parts;
}

/** Head-and-neck restraint: a yoke behind the helmet, two legs under the belts, and straps to the helmet. */
function restraint(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const back = add(HEAD_PIVOT, [0, 0.0, 0.1]);
  const yoke: V3[] = [];
  for (let k = 0; k <= 10; k++) {
    const a = -1.7 + (k / 10) * 3.4;
    yoke.push([back[0] + 0.112 * Math.sin(a), back[1] - 0.012 + 0.012 * Math.cos(a), back[2] - 0.09 + 0.11 * Math.cos(a)]);
  }
  parts.push(paint(tube(yoke, yoke.map((): [number, number] => [0.009, 0.026]), 6, [0, 1, 0]), CARBON_LIGHT, suitShade));
  for (const s of [-1, 1]) {
    parts.push(strap([[1.0, s * 1.3], [0.95, s * 0.95], [0.86, s * 0.68], [0.72, s * 0.56], [0.64, s * 0.52]], 0.074, CARBON_LIGHT, 0.002));
    const tether: V3[] = [[X + s * 0.112, EY - 0.05, EZ + 0.13], [X + s * 0.114, EY - 0.1, EZ + 0.17]];
    parts.push(paint(tube(tether, [[0.004, 0.011], [0.004, 0.011]], 6, [0, 0, 1]), DARK, () => 1));
  }
  return parts;
}

/**
 * Standing collar of the suit: closes the gap between shoulders and helmet, higher at the back. Its foot
 * runs out inside the torso at a flat angle, so that no edge shows on the chest.
 */
function collar(): BufferGeometry[] {
  const ring = (r: number, y: number, tip: number): V3[] =>
    Array.from({ length: 22 }, (_, k) => {
      const a = (k / 22) * Math.PI * 2; // 0 at the front
      return [X + r * Math.sin(a), y - tip * Math.cos(a), EZ + 0.128 - r * 1.04 * Math.cos(a)];
    });
  const [low, high] = [EY - 0.19, EY - 0.115];
  return [
    paint(sheet([ring(0.088, low, 0.022), ring(0.083, (low + high) / 2, 0.014), ring(0.08, high, 0.008)], true, true), SUIT, litShade),
    paint(sheet([ring(0.081, high - 0.006, 0.008), ring(0.081, high + 0.004, 0.008), ring(0.068, high + 0.003, 0.008)], true, true), YELLOW, (p, n) => 0.2 + 0.8 * daylight(p, n)),
  ];
}

// ---------------------------------------------------------------------------------------------------
// Arms, hands and legs

/** Fist around the rim: fingers hooked round the front, thumb along the top. */
const GRIP: HandPose = {
  fingers: [
    { flex: [58, 72, 42], splay: 1 },
    { flex: [64, 76, 44], splay: 0 },
    { flex: [66, 76, 44], splay: -2 },
    { flex: [66, 72, 42], splay: -5 },
  ],
  thumb: { out: 34, palmar: 42, roll: 78, flex: [18, 26] },
  cup: 4,
};

/** The point of the hand (mm: x to the thumb, y to the fingers, z to the back) that holds the rim's centre line. */
const HOLD: V3 = [2, 82, -26];
const HAND_SCALE = 0.00098;

/** Frame of the driver's left hand in the car: x up along the rim, y forward, z outwards. */
function handFrame() {
  // The back of the hand turns a little towards the player and the wrist drops towards the elbow.
  const y = norm([0.3, 0.12, -1]);
  const up = norm([0.12, 1, -0.05]);
  const z = norm(cross(up, y));
  const x = cross(y, z);
  const rim = wheelPoint(-WHEEL.half[0], 0.012, 0);
  const o = [HOLD[0], HOLD[1], HOLD[2]].reduce<V3>((p, v, i) => sub(p, mul([x, y, z][i] as V3, v * HAND_SCALE)), rim);
  return { o, x, y, z };
}

/** The control cage of the player's glove, used as it is: light enough for a hand seen from a metre away. */
function hand(): { geometry: BufferGeometry; wrist: V3; back: V3 } {
  const f = handFrame();
  const cage = new Float64Array(CAGE_POINTS * 3);
  placeCage(poseSkeleton(GRIP), GRIP, cage);
  const toCar = (x: number, y: number, z: number): V3 =>
    add(add(add(f.o, mul(f.x, x * HAND_SCALE)), mul(f.y, y * HAND_SCALE)), mul(f.z, z * HAND_SCALE));
  const pos: V3[] = [];
  for (let i = 0; i < CAGE_POINTS; i++) pos.push(toCar(cage[i * 3] as number, cage[i * 3 + 1] as number, cage[i * 3 + 2] as number));
  const g = sheet([pos]);
  g.setIndex(gloveCage().quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]));
  g.computeVertexNormals();
  return { geometry: g, wrist: f.o, back: f.z };
}

const mirrored = (g: BufferGeometry): BufferGeometry => {
  const m = g.clone().scale(-1, 1, 1).translate(2 * X, 0, 0);
  // Mirroring turns the faces inside out: swap two corners of each.
  for (const name of Object.keys(m.attributes)) {
    const a = m.getAttribute(name);
    for (let i = 0; i < a.count; i += 3) {
      for (let c = 0; c < a.itemSize; c++) {
        const v = a.getComponent(i + 1, c);
        a.setComponent(i + 1, c, a.getComponent(i + 2, c));
        a.setComponent(i + 2, c, v);
      }
    }
  }
  return m;
};

/** The driver's left arm with its hand; the right one is its mirror image. */
function arm(): BufferGeometry[] {
  const { geometry, wrist, back } = hand();
  const shoulder = onTorso(0.86, 1.45, -0.03);
  // Two bones of fixed length: the elbow hangs down and slightly outwards.
  const [upper, fore] = [0.27, 0.25];
  const line = sub(wrist, shoulder);
  const d = Math.min(len(line), upper + fore - 0.01);
  const dir = norm(line);
  const a = (upper * upper - fore * fore + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, upper * upper - a * a));
  const hang: V3 = [(carShape().glass.square ?? 2) > 2 ? -0.05 : -0.35, -1, 0.1];
  const pole = norm(sub(hang, mul(dir, dot(hang, dir))));
  const elbow = add(add(shoulder, mul(dir, a)), mul(pole, h));
  const toHand = norm(sub(wrist, elbow));
  const cuffEnd = add(wrist, mul(toHand, 0.012));
  const cuffStart = add(wrist, mul(toHand, -0.055));
  const sleeve = tube(
    [
      add(shoulder, mul(dir, -0.045)), mix(shoulder, elbow, 0.2), mix(shoulder, elbow, 0.55), mix(shoulder, elbow, 0.86),
      add(elbow, mul(pole, -0.008)), mix(elbow, wrist, 0.16), mix(elbow, wrist, 0.42), mix(elbow, wrist, 0.8),
    ],
    [0.044, 0.064, 0.056, 0.052, 0.052, 0.05, 0.047, 0.04],
    10,
  );
  const shade: Shade = (p, n) => litShade(p, n) * 0.72;
  return [
    paint(sleeve, SUIT, shade),
    // Stripe down the outside of the upper arm.
    paint(geometry, GLOVE, (p, n) => 0.35 + 0.75 * step(0.5, 0.66, p[1]) + 0.9 * displayGlow(p, n) + 0.25 * Math.max(0, n[1])),
    paint(tube([cuffStart, cuffEnd], [[0.041, 0.036], [0.036, 0.029]], 10, back), YELLOW, (p, n) => 0.2 + 0.8 * daylight(p, n)),
    paint(tube([add(cuffStart, mul(toHand, -0.02)), cuffStart], [[0.045, 0.04], [0.044, 0.039]], 10, back), TEAL, litShade),
  ];
}

function legs(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const hip = add(HIP, [s * 0.085, 0.01, -0.02]);
    const knee: V3 = [X + s * KNEE[0], KNEE[1], KNEE[2]];
    out.push(paint(tube([hip, mix(hip, knee, 0.5), knee], [0.088, 0.078, 0.06], 7), SUIT_DARK, suitShade));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------

/** The seat follows the driver's back: a shell with bolsters at the sides and beside the helmet. */
export function seatParts(): BufferGeometry[] {
  const row = (t: number, grow: number, reach: number): V3[] =>
    Array.from({ length: 13 }, (_, k) => onTorso(t, reach + (k / 12) * (2 * Math.PI - 2 * reach), grow));
  const shell = (grow: number) => [row(-0.05, grow, 1.25), row(0.2, grow, 1.4), row(0.5, grow, 1.5), row(0.75, grow, 1.62), row(0.9, grow, 1.75)];
  const [inner, outer] = [shell(0.014), shell(0.034)];
  const rim = inner.map((r, i) => [r[0] as V3, (outer[i] as V3[])[0] as V3]);
  const rim2 = inner.map((r, i) => [r.at(-1) as V3, (outer[i] as V3[]).at(-1) as V3]);
  // Padded head surround: a horseshoe behind and beside the helmet, open to the front.
  const head: V3[] = [];
  const c = add(HEAD_PIVOT, [0, 0.07, 0.03]);
  for (let k = 0; k <= 12; k++) {
    const a = -1.6 + (k / 12) * 3.2;
    head.push([c[0] + 0.15 * Math.sin(a), c[1], c[2] + 0.19 * Math.cos(a)]);
  }
  return [
    paint(sheet(inner), SEAT_PAD),
    paint(sheet(rim), HARDWARE),
    paint(sheet(rim2, false, true), HARDWARE),
    paint(tube(head, head.map((_, i): [number, number] => [0.016, 0.03 + 0.045 * Math.sin((i / 12) * Math.PI)]), 8, [0, 1, 0]), SEAT),
  ];
}

/** The driver as a node of its own, with the head as a child that turns about the neck. */
export function buildDriver(material: MeshStandardMaterial): Group {
  const driver = new Group();
  driver.name = 'driver';
  const left = arm();
  const body = new Mesh(join([...torso(), ...collar(), ...restraint(), ...belts(), ...legs(), ...left, ...left.map(mirrored)]), material);
  body.name = 'driver-body';

  const head = new Group();
  head.name = 'driver-head';
  head.position.set(...HEAD_PIVOT);
  const eye: V3 = sub([X, EY, EZ], HEAD_PIVOT);
  const helmet = new Mesh(headGeometry(eye), material);
  helmet.name = 'driver-helmet';
  const visor = new Mesh(
    visorGeometry(eye),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.2, envMapIntensity: 1.3 }),
  );
  visor.name = 'driver-visor';
  head.add(helmet, visor);
  driver.add(body, head);
  return driver;
}
