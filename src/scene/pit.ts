import { BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three';
import { box, colored, cylinderX, cylinderY, limb, merge } from './geo.ts';
import { HOSE_TOP } from './crew.ts';
import { createGroundTexture } from './textures.ts';

export const GROUND_SIZE = 30;

const SUIT = 0x20262b;
const TEAL = 0x0c6a72;
const YELLOW = 0xf4b81c;
const CONCRETE = 0x5b6166;
const CONCRETE_DARK = 0x353a3f;
const TYRE = 0x0d0e0f;
const STEEL = 0x70787d;

function fuelRig(): BufferGeometry[] {
  const parts: BufferGeometry[] = [
    colored(box(0.7, 0.12, 0.7, -2.6, 0.06, 0.2), CONCRETE_DARK),
    colored(box(0.5, 1.5, 0.5, -2.6, 0.87, 0.2), TEAL),
    colored(box(0.52, 0.12, 0.52, -2.6, 1.68, 0.2), YELLOW),
    colored(box(0.14, 2.0, 0.14, -2.6, 2.2, 0.2), STEEL),
    colored(limb([-2.6, 3.1, 0.2], [...HOSE_TOP], 0.05), STEEL),
    colored(limb([HOSE_TOP[0], HOSE_TOP[1] + 0.04, HOSE_TOP[2]], [HOSE_TOP[0], HOSE_TOP[1] - 0.12, HOSE_TOP[2]], 0.05), YELLOW),
    // A spare wheel leaning at the garage.
    colored(cylinderX(0.33, 0.3, 0, 0, 0, 20).rotateZ(0.2).rotateY(0.3).translate(-4.5, 0.36, 4.1), TYRE),
  ];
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

/** The pit lane goes on to both sides of the box and ends in dark underpasses, where the car comes from and goes to. */
const LANE_START = 41.8;
const LANE_END = -34.2;

function lane(lamps: BufferGeometry[]): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const half = GROUND_SIZE / 2;
  for (const [from, to] of [[half, LANE_START], [LANE_END, -half]] as const) {
    const length = to - from;
    const mid = (from + to) / 2;
    // Asphalt with the lines of the lane, the wall, and the front of the garages further down.
    parts.push(
      colored(box(14.6, 0.02, length, -0.9, -0.014, mid), 0x272b2f),
      colored(box(0.22, 0.02, length, 4.71, -0.008, mid), 0xd7dbdc),
      colored(box(0.18, 0.02, length, -4.91, -0.008, mid), YELLOW),
      colored(box(0.6, 1.0, length, 6.4, 0.5, mid), CONCRETE),
      colored(box(0.64, 0.08, length, 6.4, 1.04, mid), CONCRETE_DARK),
      colored(box(1.4, 1.6, length, -8.4, 3.7, mid), CONCRETE_DARK),
      colored(box(1.42, 0.35, length, -8.4, 4.3, mid), TEAL),
      colored(box(1.4, 2.9, length, -9.2, 1.45, mid), 0x1a1d20),
    );
    for (let z = from + 1.5; z < to - 2; z += 6) {
      parts.push(colored(box(1.4, 2.9, 1, -8.4, 1.45, z), CONCRETE));
      lamps.push(colored(box(0.1, 2.3, 3.6, -8.45, 1.2, z + 3), 0x5a3f25));
    }
    // The underpass: a bridge over the lane with a black mouth.
    const end = from > 0 ? to : from;
    const out = Math.sign(end);
    parts.push(
      colored(box(18, 2.6, 5, -1.3, 4.7, end + out * 2.4), CONCRETE_DARK),
      colored(box(18.1, 0.3, 5.1, -1.3, 3.6, end + out * 2.4), YELLOW),
      colored(box(1.2, 3.5, 5, 6.7, 1.75, end + out * 2.4), CONCRETE),
      colored(box(2.4, 3.5, 5, -8.6, 1.75, end + out * 2.4), CONCRETE),
    );
    lamps.push(colored(box(13.6, 3.4, 0.05, -0.8, 1.7, end + out * 0.05), 0x020304));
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
  const props: BufferGeometry[] = [...wall(), ...garage(lamps), ...masts(lamps), ...fuelRig(), ...lane(lamps), ...distant(lamps)];

  const propsMesh = new Mesh(merge(props), new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1 }));
  propsMesh.castShadow = true;
  propsMesh.receiveShadow = true;
  propsMesh.name = 'props';
  const lampMaterial = new MeshBasicMaterial({ vertexColors: true });
  const lampMesh = new Mesh(merge(lamps), lampMaterial);
  lampMesh.name = 'lamps';

  group.add(outer, ground, propsMesh, lampMesh);
  return { group, lampMaterial };
}
