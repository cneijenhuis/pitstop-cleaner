import { BufferGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three';
import { box, capsule, colored, cylinderX, cylinderY, limb, merge, sphere } from './geo.ts';
import { FRONT_AXLE, REAR_AXLE } from './car.ts';
import { createGroundTexture } from './textures.ts';

export const GROUND_SIZE = 30;

const SUIT = 0x20262b;
const SUIT_LIGHT = 0x2e363c;
const TEAL = 0x0c6a72;
const YELLOW = 0xf4b81c;
const HELMET = 0xb4bcc0;
const CONCRETE = 0x5b6166;
const CONCRETE_DARK = 0x353a3f;
const TYRE = 0x0d0e0f;
const STEEL = 0x70787d;

type V3 = [number, number, number];

/** Where the fuel nozzle meets the car: its left flank behind the door. */
const FUEL_PORT: V3 = [-0.337, 0.78, 0.3];
/** Outward direction of the bodywork there. */
const FUEL_PORT_NORMAL: V3 = [-0.86, 0.49, 0.13];

/** Place a figure built facing +z at (x, z) turned by `yaw` (forward becomes (sin yaw, cos yaw)). */
function place(parts: BufferGeometry[], x: number, z: number, yaw: number): BufferGeometry[] {
  const m = new Matrix4().makeTranslation(x, 0, z).multiply(new Matrix4().makeRotationY(yaw));
  return parts.map((g) => g.applyMatrix4(m));
}

/** Two-segment arm from the shoulder over the elbow to the hand. */
function arm(shoulder: V3, elbow: V3, hand: V3): BufferGeometry[] {
  return [colored(capsule(shoulder, elbow, 0.062, 6), SUIT), colored(capsule(elbow, hand, 0.052, 6), SUIT)];
}

/** A standing crew member in a dark suit with a light helmet and a team-coloured shoulder band. */
function standing(handL: V3, handR: V3): BufferGeometry[] {
  return [
    colored(capsule([-0.11, 0.1, 0], [-0.11, 0.85, 0], 0.095, 8), SUIT),
    colored(capsule([0.11, 0.1, 0], [0.11, 0.85, 0], 0.095, 8), SUIT),
    colored(box(0.42, 0.62, 0.26, 0, 1.17, 0), SUIT_LIGHT),
    colored(box(0.44, 0.1, 0.28, 0, 1.4, 0), TEAL),
    colored(box(0.14, 0.08, 0.1, 0, 1.52, 0), SUIT),
    colored(sphere(0.13, 0, 1.64, 0, 12), HELMET),
    colored(box(0.19, 0.06, 0.08, 0, 1.63, 0.1), SUIT),
    ...arm([-0.25, 1.38, 0], [-0.29, 1.15, 0.12], handL),
    ...arm([0.25, 1.38, 0], [0.29, 1.15, 0.12], handR),
  ];
}

/** Crouched on one knee with both hands forward on a wheel gun. */
function kneeling(): BufferGeometry[] {
  return [
    colored(capsule([-0.11, 0.58, 0], [-0.11, 0.48, 0.4], 0.1, 8), SUIT),
    colored(capsule([-0.11, 0.48, 0.4], [-0.11, 0.1, 0.42], 0.08, 8), SUIT),
    colored(capsule([0.11, 0.58, 0], [0.11, 0.1, -0.22], 0.1, 8), SUIT),
    colored(box(0.42, 0.6, 0.26, 0, 0.92, 0.05), SUIT_LIGHT),
    colored(box(0.44, 0.1, 0.28, 0, 1.15, 0.05), TEAL),
    colored(sphere(0.13, 0, 1.36, 0.12, 12), HELMET),
    colored(box(0.19, 0.06, 0.08, 0, 1.35, 0.22), SUIT),
    ...arm([-0.25, 1.12, 0.05], [-0.3, 0.76, 0.24], [-0.02, 0.42, 0.5]),
    ...arm([0.25, 1.12, 0.05], [0.32, 0.76, 0.24], [0.13, 0.4, 0.58]),
    // Wheel gun: body, handle and a socket pointing at the wheel.
    colored(box(0.12, 0.13, 0.3, 0.06, 0.34, 0.6), STEEL),
    colored(capsule([0.06, 0.32, 0.52], [0.06, 0.16, 0.48], 0.028, 6), SUIT),
    colored(cylinderY(0.045, 0.045, 0.13, 0, 0, 0, 8).rotateX(Math.PI / 2).translate(0.06, 0.34, 0.8), YELLOW),
  ];
}

/** The nozzle from the fuel man's hand: a slim pipe with a dark coupling, plugged into a dark filler ring. */
function fuelNozzle(hand: V3): BufferGeometry[] {
  const along = (from: V3, dir: V3, d: number): V3 => [from[0] + dir[0] * d, from[1] + dir[1] * d, from[2] + dir[2] * d];
  const back: V3 = [hand[0] - FUEL_PORT[0], hand[1] - FUEL_PORT[1], hand[2] - FUEL_PORT[2]];
  const coupling = along(FUEL_PORT, back, 0.18);
  return [
    colored(limb(along(FUEL_PORT, FUEL_PORT_NORMAL, -0.015), along(FUEL_PORT, FUEL_PORT_NORMAL, 0.014), 0.06, 16), TYRE),
    colored(limb(FUEL_PORT, coupling, 0.044, 10), SUIT),
    colored(limb(hand, coupling, 0.03), STEEL),
  ];
}

function crew(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const A = Math.PI / 2;
  // Four wheel-gun mechanics kneeling at the wheels, facing the car.
  out.push(...place(kneeling(), -1.76, FRONT_AXLE.z + 0.06, A));
  out.push(...place(kneeling(), 1.76, FRONT_AXLE.z - 0.06, -A));
  out.push(...place(kneeling(), -1.76, REAR_AXLE.z + 0.06, A));
  out.push(...place(kneeling(), 1.76, REAR_AXLE.z - 0.06, -A));
  // Fuel man holding the nozzle, with the rig behind him.
  out.push(...place(standing([-0.12, 0.98, 0.36], [0.14, 1.02, 0.36]), -1.3, 0.24, A));
  out.push(...fuelNozzle([-1.05, 1.0, 0.27]));
  // Engineer at the pit wall and a mechanic with a spare wheel waiting at the garage.
  out.push(...place(standing([-0.2, 1.1, 0.3], [0.22, 1.2, 0.26]), 5.5, -2.4, -0.5));
  out.push(...place(standing([-0.18, 1.0, 0.3], [0.18, 1.0, 0.3]), -3.2, 3.2, 1.0));
  out.push(colored(cylinderX(0.33, 0.32, 0, 0, 0, 20).rotateY(0.3), TYRE).applyMatrix4(new Matrix4().makeTranslation(-3.45, 0.33, 3.6)));
  return out;
}

function fuelRig(): BufferGeometry[] {
  const parts: BufferGeometry[] = [
    colored(box(0.7, 0.12, 0.7, -2.6, 0.06, 0.2), CONCRETE_DARK),
    colored(box(0.5, 1.5, 0.5, -2.6, 0.87, 0.2), TEAL),
    colored(box(0.52, 0.12, 0.52, -2.6, 1.68, 0.2), YELLOW),
    colored(box(0.14, 2.0, 0.14, -2.6, 2.2, 0.2), STEEL),
    colored(limb([-2.6, 3.1, 0.2], [-2.0, 2.4, 0.3], 0.05), STEEL),
  ];
  // Hose sagging from the mast to the car's fuel port.
  const pts: V3[] = [
    [-2.0, 2.4, 0.3],
    [-1.6, 1.7, 0.36],
    [-1.25, 1.12, 0.32],
    [-1.05, 1.0, 0.27],
  ];
  for (let i = 0; i < pts.length - 1; i++) parts.push(colored(limb(pts[i] as V3, pts[i + 1] as V3, 0.032), SUIT));
  return parts;
}

function wall(): BufferGeometry[] {
  const parts: BufferGeometry[] = [
    colored(box(0.6, 1.0, 30, 6.4, 0.5, 0), CONCRETE),
    colored(box(0.64, 0.08, 30, 6.4, 1.04, 0), CONCRETE_DARK),
  ];
  // Alternating yellow and dark kerb blocks on the lane side of the wall.
  for (let z = -14; z < 14; z += 1.2) parts.push(colored(box(0.04, 0.12, 0.6, 6.08, 0.9, z + 0.3), YELLOW));
  // Pit board stand and a tool cart on the wall.
  parts.push(
    colored(box(0.08, 1.3, 0.08, 6.4, 1.7, -3.4), STEEL),
    colored(box(0.1, 0.6, 0.9, 6.4, 2.45, -3.4), SUIT),
    colored(box(0.12, 0.5, 0.8, 6.37, 2.45, -3.4), YELLOW),
    colored(box(0.7, 0.5, 1.2, 6.4, 1.3, 3.0), TEAL),
    colored(box(0.72, 0.06, 1.24, 6.4, 1.58, 3.0), STEEL),
  );
  return parts;
}

function garage(lamps: BufferGeometry[]): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const fx = -8.4; // facade plane
  const baysAt = [-6, 0, 6];
  parts.push(colored(box(1.4, 1.6, 21, fx, 3.7, 0), CONCRETE_DARK)); // lintel over all bays
  parts.push(colored(box(1.42, 0.35, 21.04, fx, 4.3, 0), TEAL));
  parts.push(colored(box(1.44, 0.1, 21.08, fx, 4.12, 0), YELLOW));
  for (const z of [-10, -3, 3, 10]) parts.push(colored(box(1.4, 2.9, 1, fx, 1.45, z), CONCRETE));
  for (const z of baysAt) {
    // Warm lit interior: back wall, ceiling light strip and a shelf of tyres.
    lamps.push(colored(box(0.1, 2.8, 5, -11.6, 1.4, z), 0x6a4a2a));
    lamps.push(colored(box(0.5, 0.08, 4.4, -9.4, 2.85, z), 0xfff0d0));
    parts.push(colored(box(5, 0.06, 3.2, -10, 0.03, z), CONCRETE_DARK));
    for (let k = 0; k < 3; k++) parts.push(colored(cylinderY(0.32, 0.32, 0.28, -10.6, 0.17 + k * 0.28, z - 1.6 + k * 0.05, 14), TYRE));
    parts.push(colored(box(0.8, 0.9, 1.4, -10.4, 0.45, z + 1.4), TEAL), colored(box(0.84, 0.06, 1.44, -10.4, 0.92, z + 1.4), STEEL));
  }
  // Floodlight heads under the lintel, shining at the box.
  for (const z of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) {
    parts.push(colored(box(0.6, 0.12, 0.5, -7.4, 3.12, z), SUIT));
    lamps.push(colored(box(0.5, 0.06, 0.4, -7.15, 3.04, z), 0xffffff));
  }
  return parts;
}

function masts(lamps: BufferGeometry[]): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  // Light masts along the lane and an overhead gantry across the box.
  for (const [x, z] of [[-5.6, -7.5], [-5.6, 7.5], [5.4, -9], [5.4, 9]] as const) {
    parts.push(colored(cylinderY(0.08, 0.1, 7.6, x, 3.8, z, 8), STEEL), colored(box(1.4, 0.18, 0.5, x, 7.7, z), SUIT));
    for (let k = -2; k <= 2; k++) lamps.push(colored(box(0.22, 0.1, 0.34, x + k * 0.26, 7.55, z), 0xffffff));
  }
  for (const x of [-5.4, 5.4]) parts.push(colored(box(0.22, 6.6, 0.22, x, 3.3, -0.4), STEEL));
  parts.push(colored(box(11.4, 0.28, 0.5, 0, 6.6, -0.4), SUIT));
  parts.push(colored(box(11.4, 0.06, 0.06, 0, 6.9, -0.4), STEEL));
  for (let i = -4; i <= 4; i++) {
    parts.push(colored(box(0.5, 0.06, 0.44, i * 1.2, 6.43, -0.4), SUIT));
    lamps.push(colored(box(0.4, 0.05, 0.34, i * 1.2, 6.39, -0.4), 0xffffff));
  }
  return parts;
}

/** A grandstand and light towers across the track: dark shapes with lit windows for depth at dusk. */
function distant(lamps: BufferGeometry[]): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const x = 46;
  for (let k = 0; k < 3; k++) {
    // Stepped terraces, each a little taller and further back.
    parts.push(colored(box(5, 4 + k * 3, 90, x + k * 5, (4 + k * 3) / 2, 0), k === 1 ? 0x2a2f40 : 0x232736));
  }
  parts.push(colored(box(24, 0.6, 94, x + 4, 12.3, 0), 0x1b1e2b));
  // Lit windows and tiny crowd lights in a regular grid with some gaps.
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let row = 0; row < 3; row++) {
    for (let z = -42; z < 42; z += 1.6) {
      if (rnd() < 0.35) continue;
      const y = 2.4 + row * 3;
      lamps.push(colored(box(0.1, 0.5, 0.9, x - 2.55 + row * 5, y, z), rnd() < 0.2 ? 0xbcd6ff : 0x8a6a40));
    }
  }
  for (const z of [-30, -10, 12, 34]) {
    parts.push(colored(cylinderY(0.25, 0.4, 20, x - 6, 10, z, 6), 0x20242f));
    for (let k = -2; k <= 2; k++) lamps.push(colored(box(0.5, 0.3, 0.7, x - 6.4, 19.4 + (k % 2) * 0.4, z + k * 0.75), 0xffffff));
  }
  return parts;
}

export interface PitScene {
  group: Group;
  lampMaterial: MeshBasicMaterial;
}

export function buildPit(): PitScene {
  const group = new Group();
  group.name = 'pit';

  const groundTex = createGroundTexture(GROUND_SIZE);
  const ground = new Mesh(
    new PlaneGeometry(GROUND_SIZE, GROUND_SIZE).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ map: groundTex, roughness: 0.82, metalness: 0.05 }),
  );
  ground.receiveShadow = true;
  ground.name = 'ground';
  const outer = new Mesh(
    new PlaneGeometry(600, 600).rotateX(-Math.PI / 2).translate(0, -0.03, 0),
    new MeshStandardMaterial({ color: 0x22262a, roughness: 1 }),
  );
  outer.name = 'ground-outer';

  const lamps: BufferGeometry[] = [];
  const props: BufferGeometry[] = [...wall(), ...garage(lamps), ...masts(lamps), ...fuelRig(), ...distant(lamps)];
  const crewParts = crew();

  const propsMesh = new Mesh(merge(props), new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1 }));
  propsMesh.castShadow = true;
  propsMesh.receiveShadow = true;
  propsMesh.name = 'props';
  const crewMesh = new Mesh(merge(crewParts), new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 }));
  crewMesh.castShadow = true;
  crewMesh.receiveShadow = true;
  crewMesh.name = 'crew';
  const lampMaterial = new MeshBasicMaterial({ vertexColors: true });
  const lampMesh = new Mesh(merge(lamps), lampMaterial);
  lampMesh.name = 'lamps';

  group.add(outer, ground, propsMesh, crewMesh, lampMesh);
  return { group, lampMaterial };
}
