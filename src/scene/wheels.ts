import { DROOP } from '../round/stop-plan.ts';
import { carShape, onShape } from '../cars/current.ts';
import { fitOf } from '../cars/fit.ts';
import type { Axle } from '../cars/shape.ts';
import { BufferAttribute, LatheGeometry, MeshStandardMaterial, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { boneMesh, hideBone, setBone } from './bones.ts';
import type { BoneMesh } from './bones.ts';
import { box, colored, cylinderY, limb, merge } from './geo.ts';

/** The axles of the class there is: the same two objects for every class, so that who holds one holds the right one. */
export const FRONT_AXLE: Axle = { ...carShape().front };
export const REAR_AXLE: Axle = { ...carShape().rear };
onShape(({ front, rear }) => {
  Object.assign(FRONT_AXLE, front);
  Object.assign(REAR_AXLE, rear);
});
export type { Axle };

/** The four places of the car, in the order of the stop plan: front left, front right, rear left, rear right. */
export const CORNERS: readonly { axle: Axle; side: 1 | -1 }[] = [
  { axle: FRONT_AXLE, side: -1 },
  { axle: FRONT_AXLE, side: 1 },
  { axle: REAR_AXLE, side: -1 },
  { axle: REAR_AXLE, side: 1 },
];
export { DROOP };

const YELLOW = 0xe0a410;
const TYRE = 0x111213;
const RIM = 0x1d2124;
const WELL = 0x040505;
const STEEL = 0x5d656a;
const CALIPER = 0x9a7a1c;
const RIM_R = 0.229; // 18 inch

/** Height of their feet when they are drawn in. */
const JACK_IN = 0.06;

/** Without UVs and indexed, so that all parts merge. */
function plain(g: BufferGeometry, hex: number): BufferGeometry {
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
  return colored(g, hex);
}

const lathe = (points: [number, number][], seg: number) => new LatheGeometry(points.map(([r, h]) => new Vector2(r, h)), seg);

/**
 * Tyre, rim with spokes and centre-lock nut around the origin; the outer face towards +z. A `rim` of the car's own has
 * its colours, a face towards +z that ends at 0, and spokes: it takes the place of the thin ones and of the hub.
 */
function wheel({ r, w }: Axle, rim?: BufferGeometry): BufferGeometry[] {
  const h = w / 2;
  /** Real spokes reach further in. */
  const deep = rim ? 0.07 : 0;
  // Built around y with the outer face up, then turned.
  const out: BufferGeometry[] = [
    plain(lathe([[RIM_R, -h + 0.01], [r - 0.05, -h], [r - 0.018, -h + 0.012], [r, -h + 0.045], [r, h - 0.045], [r - 0.018, h - 0.012], [r - 0.05, h], [RIM_R, h - 0.01]], 24), TYRE),
    plain(lathe([[RIM_R - 0.004, h - 0.012], [RIM_R - 0.02, h - 0.02], [RIM_R - 0.02, -h + 0.03], [RIM_R - 0.004, -h + 0.02]], 20), RIM),
    // An opaque dark well behind the spokes, closed towards the inside too.
    plain(lathe([[RIM_R - 0.012, h - 0.075 - deep], [0.03, h - 0.06 - deep], [0.03, h - 0.09 - deep], [RIM_R - 0.012, h - 0.095 - deep]], 18), WELL),
    ...(rim ? [] : [plain(lathe([[0.055, h - 0.055], [0.045, h - 0.02], [0.001, h - 0.014]], 14), RIM)]),
    plain(lathe([[0.034, h - 0.05], [0.03, h - 0.012], [0.001, h - 0.005]], 12), YELLOW),
  ];
  // Fine spokes from the hub to the rim lip, set near the outer face.
  const SPOKES = rim ? 0 : 15;
  for (let k = 0; k < SPOKES; k++) {
    out.push(plain(box(0.012, 0.018, RIM_R - 0.04, 0, h - 0.034, (RIM_R + 0.04) / 2 - 0.008).rotateY((k / SPOKES) * Math.PI * 2), RIM));
  }
  // Two painted arcs on the sidewall: they show that the wheel turns.
  for (const from of [0, Math.PI]) {
    out.push(plain(new LatheGeometry([new Vector2(r - 0.04, h + 0.0015), new Vector2(r - 0.062, h - 0.0005)], 7, from, 0.9), YELLOW));
  }
  for (const g of out) g.rotateX(Math.PI / 2);
  if (rim) out.push(rim.clone().translate(0, 0, h));
  return out;
}

/** What a removed wheel leaves: brake disc with its caliper, axle stub and the wishbones. Part of the car. */
export function hub({ x, y, z }: Axle, side: 1 | -1): BufferGeometry[] {
  const at = (a: number) => side * a;
  /** Where the wishbones leave the body, further out on a wider one. */
  const inner = at(0.42 + fitOf(carShape()).wide);
  return [
    plain(limb([at(x - 0.075), y, z], [at(x - 0.045), y, z], 0.178, 20), STEEL),
    plain(limb([at(x - 0.05), y, z], [at(x - 0.02), y, z], 0.085, 14), RIM),
    plain(limb([at(x - 0.03), y, z], [at(x + 0.06), y, z], 0.028, 10), STEEL),
    plain(box(0.075, 0.17, 0.075, at(x - 0.06), y + 0.02, z + 0.15), CALIPER),
    plain(limb([inner, y + 0.09, z - 0.12], [at(x - 0.08), y + 0.1, z], 0.014, 6), RIM),
    plain(limb([inner, y - 0.12, z + 0.14], [at(x - 0.08), y - 0.12, z], 0.014, 6), RIM),
    plain(limb([inner, y - 0.12, z - 0.14], [at(x - 0.08), y - 0.12, z], 0.014, 6), RIM),
  ];
}

/** Position of a wheel's centre, its heading and its tilt: 0 upright, a quarter turn is lying with the outer face up. */
export interface WheelPlace {
  x: number;
  y: number;
  z: number;
  yaw: number;
  tilt: number;
}

export interface Wheels extends Pick<BoneMesh, 'mesh'> {
  /**
   * Places a wheel: 0 to 3 are the old ones, 4 to 7 the new ones, in the order of `CORNERS`. `yaw` is the heading of
   * someone who looks at its outer face; `spin` turns it about its axle.
   */
  place(wheel: number, at: WheelPlace, spin?: number): void;
  hide(wheel: number): void;
  /** The feet of the jacks are this far out: 0 drawn in, 1 on the ground; null while there is no car. */
  jacks(at: { x: number; y: number; z: number; yaw: number }, out: number | null): void;
}

/** Heading of someone who stands at the side and looks at the wheel. */
export const facing = (side: 1 | -1): number => (-side * Math.PI) / 2;

/** All wheels, with a rim of the car's own if it has one, and the jacks in one mesh. As built, the old wheels are on the car and there are no new ones. */
export function buildWheels(rim?: BufferGeometry): Wheels {
  const parts: BufferGeometry[] = [];
  const rigged = (g: BufferGeometry, bone: number) => {
    const n = g.getAttribute('position').count;
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      index[i * 4] = bone;
      weight[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
    parts.push(g);
  };
  for (let k = 0; k < 8; k++) for (const g of wheel(CORNERS[k % 4]!.axle, rim)) rigged(g, k);
  for (const [x, z] of carShape().jacks) {
    rigged(plain(cylinderY(0.022, 0.022, 0.13, x, 0.075, z, 10), 0xaab2b6), 8);
    rigged(plain(cylinderY(0.045, 0.05, 0.014, x, 0.007, z, 12), STEEL), 8);
  }
  const { mesh, bones } = boneMesh('car-wheels', merge(parts), new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }), Array.from({ length: 9 }, () => [0, 0, 0] as const));

  const wheels: Wheels = {
    mesh,
    place(wheel, { x, y, z, yaw, tilt }, spin = 0) {
      const sy = Math.sin(yaw);
      const cy = Math.cos(yaw);
      const st = Math.sin(tilt);
      const ct = Math.cos(tilt);
      const ss = Math.sin(spin);
      const cs = Math.cos(spin);
      // Outer face against the heading; `u` is up while the wheel stands upright.
      const gx = cy;
      const gz = -sy;
      const ax = -sy * ct;
      const ay = st;
      const az = -cy * ct;
      const ux = sy * st;
      const uy = ct;
      const uz = cy * st;
      setBone(bones[wheel]!, x, y, z, gx * -cs + ux * ss, uy * ss, gz * -cs + uz * ss, gx * ss + ux * cs, uy * cs, gz * ss + uz * cs, ax, ay, az);
    },
    hide: (wheel) => hideBone(bones[wheel]!),
    jacks({ x, y, z, yaw }, out) {
      if (out === null) return hideBone(bones[8]!);
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      setBone(bones[8]!, x, y + JACK_IN * (1 - out), z, c, 0, -s, 0, 1, 0, s, 0, c);
    },
  };
  CORNERS.forEach(({ axle, side }, k) => {
    wheels.place(k, { x: side * axle.x, y: axle.y, z: axle.z, yaw: facing(side), tilt: 0 });
    wheels.hide(k + 4);
  });
  wheels.jacks({ x: 0, y: 0, z: 0, yaw: 0 }, 0);
  return wheels;
}
