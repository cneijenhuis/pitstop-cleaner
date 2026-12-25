import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import type { BufferGeometry, Texture } from 'three';
import { carShape, onShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';
import type { Fit } from '../cars/fit.ts';
import { canopyHeight, canopyProfile, inGlass } from './canopy.ts';
import { curve, daylight, join, paint, sheet, tube } from './cockpit-mesh.ts';
import type { Shade } from './cockpit-mesh.ts';
import { cutHole } from './cut.ts';
import { DRIVER_EYE } from './driver-eye.ts';
import { buildDriver, seatParts } from './driver.ts';
import { box, colored, cylinderX, limb, prism } from './geo.ts';
import { add, step } from './hand-mesh.ts';
import type { V3 } from './hand-mesh.ts';
import { resample, samples } from './loft.ts';
import type { P2 } from './loft.ts';
import { WHEEL, gripLine, onWheel, wheelPoint } from './steering.ts';
import { glassPoint } from './windscreen.ts';

/*
 * What the player sees through the windscreen: a closed dark tub with dashboard, steering wheel, seat,
 * roll cage and an empty passenger side, and the driver in it. One vertex-coloured mesh; its light is
 * the scene's, shaped by shading baked into the colours. Shapes are original.
 */

const TUB = 0x2a3237;
const DASH = 0x14191c;
const DASH_EDGE = 0x3c464b;
const TUBE = 0x727c81;
const CARBON = 0x262c30;
const GRIP = 0x8f999d;
const PLATE = 0x465157;
const HANDLE = 0x9aa5a9;
const GREY = 0x454e54;
const YELLOW = 0xf0b322;
const TEAL = 0x139aa0;

/*
 * Measures for the class there is: what belongs to the glass moves with its foot, what belongs to the driver with
 * the eyes, what stands at the flanks with the width.
 */
let fit: Fit;
let FLOOR: number, FRONT: number, REAR: number, DASH_REAR: number;
onShape((shape) => {
  fit = fitOf(shape);
  FLOOR = 0.2 + fit.eyeY;
  FRONT = -1.142 + fit.glassZ;
  REAR = -0.1 + fit.eyeZ;
  DASH_REAR = -0.985 + fit.glassZ;
});

/** Half-profile of the tub's inside: the canopy, moved inwards by its thickness, down to the floor. */
function insideProfile(z: number): P2[] {
  const p = canopyProfile(z).slice(2); // without the floor
  const wall = p.map(([x, y], i): P2 => {
    const [a, b] = [p[Math.max(0, i - 1)] as P2, p[Math.min(p.length - 1, i + 1)] as P2];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [Math.max(0, x - ((b[1] - a[1]) / l) * 0.016), y - (Math.abs(b[0] - a[0]) / l) * 0.016];
  });
  const [x, y] = wall[0] as P2;
  return [[0, FLOOR], [x * 0.55, FLOOR], [x - 0.04, FLOOR + 0.02], [x, FLOOR + 0.08], [x, (FLOOR + y) / 2], ...resample(wall, 13)];
}

/** The closed shell around the cockpit, seen from the inside, open under the glass. */
function tub(): BufferGeometry[] {
  const ring = (z: number): V3[] => {
    const half = insideProfile(z);
    return [...half.map(([x, y]): V3 => [x, y, z]), ...half.slice(1, -1).reverse().map(([x, y]): V3 => [-x, y, z])];
  };
  const wall = sheet(samples(FRONT, REAR, 0.115).map(ring), true, true);
  const cap = (z: number, flip: boolean) => {
    const r = ring(z);
    return sheet([r, r.map((): V3 => [0, 0.45 + fit.eyeY, z])], true, flip);
  };
  return [paint(cutHole(wall.toNonIndexed(), inGlass), TUB), paint(cap(REAR, true), TUB), paint(cap(FRONT, false), CARBON)];
}

/** Black band printed around the edge of the glass; it hides the cut edges of canopy and tub. */
function band(): BufferGeometry[] {
  const N = 44;
  const loop: P2[] = [];
  for (let i = 0; i < N; i++) loop.push([i / N, 0]);
  for (let i = 0; i < 8; i++) loop.push([1, i / 8]);
  for (let i = 0; i < 16; i++) loop.push([1 - i / 16, 1]);
  for (let i = 0; i < 8; i++) loop.push([0, 1 - i / 8]);
  /** `k` is 0 at the edge of the glass and 1 at the inner edge: widest at the bottom, a line at the roof. */
  const row = (k: number, lift: number) =>
    loop.map(([s, t]): V3 => {
      const [side, low, high] = [0.007 * k, 0.022 * k, 0.007 * k];
      const p = glassPoint(side + s * (1 - 2 * side), low + t * (1 - low - high), lift);
      return [p.x, p.y, p.z];
    });
  return [paint(sheet([row(0, 0.007), row(1, 0.007), row(1, -0.018)], true), 0x0b0e10, () => 1)];
}

/** Highest point of the dashboard at x: a low shelf with a hump in front of the driver. */
const dashTop = (x: number) => 0.648 + fit.glassY + 0.016 * Math.exp(-(((x - DRIVER_EYE.x) / 0.13) ** 2));

function dashboard(): BufferGeometry[] {
  const xs = Array.from({ length: 21 }, (_, i) => -0.4 + i * 0.04 + fit.wide * ((i - 10) / 10));
  /** The lower edge of the glass curves back towards the sides; the shelf starts just behind it. */
  const front = (x: number) => {
    let z = FRONT;
    while (z < DASH_REAR - 0.03 && canopyHeight(x, z) < dashTop(x) + 0.004) z += 0.004;
    return z;
  };
  const lip = (x: number) => DASH_REAR - 0.02 * step(0, 0.2, x);
  const rows = [
    (x: number): V3 => [x, dashTop(x) - 0.025, front(x) - 0.012],
    (x: number): V3 => [x, dashTop(x) - 0.012, front(x)],
    (x: number): V3 => [x, dashTop(x) - 0.004, (front(x) + lip(x)) / 2],
    (x: number): V3 => [x, dashTop(x), lip(x) - 0.012],
    (x: number): V3 => [x, dashTop(x) - 0.004, lip(x)],
    (x: number): V3 => [x, dashTop(x) - 0.02, lip(x) + 0.004],
    (x: number): V3 => [x, 0.5 + fit.glassY, lip(x) - 0.03],
    (x: number): V3 => [x, 0.24 + fit.eyeY, lip(x) - 0.06],
  ].map((f) => xs.map(f));
  const [edge0, edge1] = [rows[3] as V3[], rows[4] as V3[]];
  const lift = (r: V3[], y: number): V3[] => r.map((p) => add(p, [0, y, 0]));
  return [
    paint(sheet(rows, false, true), DASH, (p, n) => 0.6 * daylight(p, n)),
    // A lighter edge draws the outline of the dashboard.
    paint(sheet([lift(edge0, 0.0015), lift(edge1, 0.0015), lift(rows[5] as V3[], 0).map((p) => add(p, [0, 0, 0.0015]))], false, true), DASH_EDGE),
    // Air vents on the shelf and a small sensor box.
    ...[0.08, 0.19].map((x) => paint(box(0.075, 0.008, 0.022, x, dashTop(x) - 0.002, -1.045 + fit.glassZ), 0x0d1012)),
  ];
}

/** Steering wheel: a flat plate full of electronics between two side grips, with paddles and column. */
function steeringWheel(): BufferGeometry[] {
  const outline = (grow: number): P2[] =>
    ([[-0.05, -0.062], [0.05, -0.062], [0.08, -0.03], [0.084, 0.05], [0.074, 0.066], [-0.074, 0.066], [-0.084, 0.05], [-0.08, -0.03]] as P2[])
      .map(([x, y]) => [x + Math.sign(x) * grow, y + Math.sign(y) * grow]);
  const plate = (grow: number, z0: number, z1: number) => onWheel(prism(outline(grow), 'z', z0, z1));
  const full: Shade = () => 1;
  const parts = [
    paint(plate(0, -0.012, 0.012), PLATE, full),
    // Housing on its back with the quick release, and the column.
    paint(onWheel(prism([[-0.05, -0.035], [0.05, -0.035], [0.058, 0.03], [-0.058, 0.03]], 'z', -0.03, -0.012)), GREY, full),
    paint(limb(wheelPoint(0, 0, -0.01), wheelPoint(0, -0.012, -0.05), 0.03, 12), HANDLE),
    paint(limb(wheelPoint(0, -0.012, -0.05), wheelPoint(0, -0.03, -0.16), 0.019, 8), GREY),
  ];
  for (const s of [-1, 1] as const) {
    parts.push(paint(tube(curve(gripLine(s), 2), WHEEL.rim, 7, [0, 0, 1]), GRIP, full));
    parts.push(paint(onWheel(box(0.04, 0.03, 0.004, s * 0.07, 0.02, -0.022)), TEAL, () => 1.2));
    // Knobs on the face.
    for (const y of [-0.04, 0.035]) parts.push(paint(limb(wheelPoint(s * 0.066, y, 0.012), wheelPoint(s * 0.066, y, 0.02), 0.008, 6), s > 0 ? TEAL : YELLOW, full));
  }
  return parts;
}

/** Roll cage: a frame around the glass, the main hoop behind the seats, and its braces. */
export function cage(): BufferGeometry[] {
  const r = 0.0115;
  /** Point just inside the canopy at height fraction `phi` of the section at z. */
  const inside = (z: number, k: number, side: number): V3 => {
    const p = insideProfile(z).slice(5);
    const [x, y] = p[Math.round(k * (p.length - 1))] as P2;
    return [side * Math.max(0, x - 0.018 * (1 - k)), y - 0.004 - 0.014 * k, z];
  };
  const hoop = (z: number): V3[] => {
    const h = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((k) => inside(z, k, 1));
    const foot = 0.26 + fit.eyeY;
    return [[(h[0] as V3)[0], foot, z], ...h, ...h.slice(0, -1).reverse().map(([x, y]): V3 => [-x, y, z]), [-(h[0] as V3)[0], foot, z]];
  };
  const bar = (path: V3[], hex = TUBE) => paint(tube(path, r, 6, [0.3, 0.1, 1]), hex);
  const { wide, high, glassZ, eyeY, eyeZ } = fit;
  const main = hoop(-0.27 + eyeZ);
  const left = main.at(-3) as V3;
  const right = main[2] as V3;
  /** Along the edge of the glass, from the dashboard up and across under the front edge of the roof. */
  const edge = (e: number, t: number): V3 => {
    const p = glassPoint(e, t, -0.034);
    return [p.x, p.y, p.z];
  };
  /** Hidden behind the front edge of the roof, clear of the helmet. */
  const roof = (x: number): V3 => [x, canopyHeight(x, -0.61 + eyeZ) - 0.032, -0.61 + eyeZ];
  const pillar = (e: number): V3[] => {
    const up = [0.02, 0.35, 0.7, 0.92].map((t) => edge(e, t));
    // Its foot stands outside the driver's arm; under a squarer glass it is there already, close to the flank.
    const outside = (carShape().glass.square ?? 2) > 2 ? -0.012 : 0.045;
    return [add(up[0] as V3, [e < 0.5 ? outside : -outside, -0.2, -0.03]), ...up];
  };
  return [
    bar([...pillar(0.045), ...[0.27, 0.14, 0, -0.14, -0.27].map(roof), ...pillar(0.955).reverse()]),
    bar(main),
    bar([right, [-0.02, 0.24 + eyeY, -0.25 + eyeZ]]),
    bar([[0.03, 0.9 + high, -0.27 + eyeZ], [0.34 + wide, 0.24 + eyeY, -0.25 + eyeZ]]),
    bar([left, [left[0], 0.3 + eyeY, -0.62 + eyeZ]]),
    // The narrower cabin of a squarer glass leaves its front end less room beside the driver's legs.
    bar([right, [right[0] - ((carShape().glass.square ?? 2) > 2 ? 0.15 : 0), 0.34 + eyeY, -0.95 + glassZ]]),
  ];
}

/** The unused side: floor panel, electronics box with a lit switch panel, a bottle and a cable. */
function passengerSide(): { parts: BufferGeometry[]; glow: BufferGeometry[] } {
  const parts = [
    // Electronics box, strapped to the floor, with its plugs.
    paint(prism([[-0.86, 0.2], [-0.5, 0.2], [-0.47, 0.33], [-0.82, 0.36]], 'x', 0.13, 0.32), GREY),
    ...[-0.77, -0.56].map((z) => paint(prism([[z, 0.2], [z + 0.035, 0.2], [z + 0.035, 0.359 - (z + 0.857) * 0.0857], [z, 0.362 - (z + 0.82) * 0.0857]], 'x', 0.122, 0.328), CARBON)),
    ...[0.17, 0.225, 0.28].map((x) => paint(limb([x, 0.33, -0.7], [x, 0.366, -0.703], 0.016, 8), CARBON)),
    paint(cylinderX(0.045, 0.2, 0.22, 0.42, -0.37, 12), 0x626c70),
    paint(cylinderX(0.047, 0.02, 0.17, 0.42, -0.37, 12), CARBON),
    paint(cylinderX(0.047, 0.02, 0.27, 0.42, -0.37, 12), CARBON),
    // Middle console between the seats, sloping up to the dashboard, with the switch panel.
    paint(prism([[-0.99, 0.24], [-0.6, 0.24], [-0.6, 0.36], [-0.8, 0.44], [-0.99, 0.56]], 'x', 0.035, 0.095), DASH_EDGE),
    paint(tube(curve([[0.13, 0.38, -0.8], [0.12, 0.47, -0.88], [0.17, 0.52, -0.97]], 4), 0.008, 6), YELLOW),
  ];
  const glow: BufferGeometry[] = [];
  const colours = [0x37e0d8, 0xffc23a, 0x7df08a, 0x37e0d8, 0xffffff, 0xffc23a];
  colours.forEach((hex, i) => {
    const k = Math.floor(i / 2) / 2;
    glow.push(colored(box(0.013, 0.008, 0.013, 0.052 + (i % 2) * 0.026, 0.472 + 0.055 * k, -0.846 - 0.08 * k), hex));
  });
  // All of it is where the driver can reach it, on the other side of them.
  const { eyeX, eyeY, eyeZ } = fit;
  // Not moved by nothing: that would still work the normals over.
  if (eyeX || eyeY || eyeZ) for (const g of [...parts, ...glow]) g.translate(-eyeX, eyeY, eyeZ);
  return { parts, glow };
}

/** Lit parts of the steering wheel: the display and, on the top edge, the row of shift lights. */
function wheelGlow(): BufferGeometry[] {
  const out = [colored(onWheel(box(0.108, 0.06, 0.003, 0, 0.012, 0.013)), 0x2fd8d2)];
  for (let i = 0; i < 7; i++) {
    out.push(colored(onWheel(box(0.009, 0.003, 0.009, (i - 3) * 0.0165, 0.0665, 0.002)), i < 3 ? 0x5df08c : i < 5 ? 0xffc43c : 0x49d9ff));
  }
  return out;
}

export interface Cockpit {
  /** The interior with the driver (named 'driver') in it. */
  group: Group;
  /** Unlit parts for the car's lamp mesh. */
  glow: BufferGeometry[];
  /** Without a map of its own a material ignores its `envMapIntensity`. */
  reflect(env: Texture | null): void;
}

/** `cabin`: what is around the driver, if not the prototypes' tub. */
export function buildCockpit(cabin?: BufferGeometry[]): Cockpit {
  const group = new Group();
  group.name = 'cockpit';
  // Little specular: under the floodlights the sheen of a normal surface turns every black part brown-grey.
  const material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, specularIntensity: 0.3, envMapIntensity: 0.6 });
  const passenger = cabin ? { parts: [], glow: [] } : passengerSide();
  const interior = new Mesh(
    join(cabin ? [...cabin, ...steeringWheel(), ...seatParts()] : [...tub(), ...band(), ...dashboard(), ...steeringWheel(), ...cage(), ...passenger.parts, ...seatParts()]),
    material,
  );
  interior.name = 'cockpit-interior';
  // No shadows in here: the shadow of the roof would hide the driver. The baked shading stands in for it.
  group.add(interior, buildDriver(material));
  const glow = [...wheelGlow(), ...passenger.glow];
  for (const g of glow) {
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
  }
  const reflect = (env: Texture | null) =>
    group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const m = o.material as MeshStandardMaterial;
      m.envMap = env;
      m.needsUpdate = true;
    });
  return { group, glow, reflect };
}


