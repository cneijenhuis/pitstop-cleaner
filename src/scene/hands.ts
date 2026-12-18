import {
  BufferGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
} from 'three';
import type { Texture } from 'three';
import { handLayout } from '../camera/hand-layout.ts';
import type { HandPlacement } from '../camera/hand-layout.ts';
import { box, capsule, colored, cylinderY, limb, merge } from './geo.ts';

const GLOVE = 0x2b3438;
const GLOVE_PAD = 0x3c484e;
const SLEEVE = 0x0c6a72;
const CUFF = 0xf4b81c;
const CLOTH = 0xf7ce2c;
const CLOTH_EDGE = 0xdcaa1a;
const BODY_DARK = 0x2a3136;

type V3 = [number, number, number];

/** Forearm in a teal sleeve with a yellow cuff, from the wrist `w` towards the lower screen edge. */
function forearm(w: V3, elbow: V3): BufferGeometry[] {
  const dir = [elbow[0] - w[0], elbow[1] - w[1], elbow[2] - w[2]];
  const len = Math.hypot(dir[0] as number, dir[1] as number, dir[2] as number);
  const cuffEnd: V3 = [w[0] + ((dir[0] as number) / len) * 0.035, w[1] + ((dir[1] as number) / len) * 0.035, w[2] + ((dir[2] as number) / len) * 0.035];
  return [
    colored(limb(cuffEnd, elbow, 0.043, 12), SLEEVE),
    colored(limb(w, cuffEnd, 0.047, 12), CUFF),
  ];
}

/** Left hand: fist round a bottle that stands upright in the grip (we see the back of the hand). */
function leftHandParts(): BufferGeometry[] {
  const parts: BufferGeometry[] = [
    colored(capsule([-0.03, 0.07, 0.012], [0.03, 0.07, 0.012], 0.043, 10), GLOVE),
    colored(capsule([-0.03, 0.045, 0.02], [0.03, 0.045, 0.02], 0.03, 10), GLOVE),
    ...forearm([0.0, 0.03, 0.035], [-0.045, -0.36, 0.24]),
  ];
  // Four fingers wrapping round the bottle body (radius 0.03 at z = -0.05), one above the other.
  for (let i = 0; i < 4; i++) {
    const y = 0.033 + i * 0.0245;
    const r = 0.0125;
    parts.push(
      colored(capsule([-0.03, y, 0.03], [-0.046, y, -0.02], r, 6), i % 2 ? GLOVE_PAD : GLOVE),
      colored(capsule([-0.046, y, -0.02], [-0.03, y, -0.078], r, 6), GLOVE),
    );
  }
  // Thumb along the right side of the bottle.
  parts.push(
    colored(capsule([0.038, 0.05, 0.015], [0.046, 0.1, -0.035], 0.0135, 6), GLOVE),
    colored(capsule([0.046, 0.1, -0.035], [0.034, 0.125, -0.07], 0.012, 6), GLOVE_PAD),
  );
  return parts;
}

/** Right hand: flat glove over a folded cloth, fingers pointing away from the camera. */
function rightHandParts(): BufferGeometry[] {
  const parts: BufferGeometry[] = [
    colored(capsule([-0.03, 0.0, 0.03], [0.03, 0.0, 0.03], 0.04, 10), GLOVE),
    colored(capsule([-0.032, 0.0, -0.015], [0.032, 0.0, -0.015], 0.036, 10), GLOVE_PAD),
    ...forearm([0.0, -0.01, 0.07], [0.04, -0.2, 0.36]),
    // Thumb tucked on the inner side.
    colored(capsule([-0.04, -0.005, 0.02], [-0.065, -0.02, -0.03], 0.0145, 6), GLOVE),
  ];
  for (let i = 0; i < 4; i++) {
    const x = -0.0285 + i * 0.019;
    const l = i === 0 || i === 3 ? 0.058 : 0.068;
    parts.push(
      colored(capsule([x, 0.0, -0.035], [x, -0.012, -0.035 - l * 0.55], 0.0105, 6), i % 2 ? GLOVE_PAD : GLOVE),
      colored(capsule([x, -0.012, -0.035 - l * 0.55], [x, -0.04, -0.035 - l], 0.0098, 6), GLOVE),
    );
  }
  return parts;
}

export interface Hands {
  scene: Scene;
  camera: PerspectiveCamera;
  left: Group;
  right: Group;
  resize(aspect: number, fovY: number): void;
  /** Idle motion; `t` in seconds. */
  update(t: number): void;
}

function place(group: Group, p: HandPlacement): void {
  group.position.set(p.x, p.y, p.z);
  group.scale.setScalar(p.scale);
}

export function createHands(environment: Texture | null): Hands {
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.05, 5);
  scene.environment = environment;
  scene.environmentIntensity = 0.5;
  const key = new DirectionalLight(0xfff0d8, 2.4);
  key.position.set(-0.7, 1, 0.9);
  scene.add(key, new HemisphereLight(0xa9bcf0, 0x3a2c22, 1.6));

  const gloveMat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });

  // Left hand with the spray bottle.
  const left = new Group();
  left.name = 'hand-left';
  const leftHand = new Mesh(merge(leftHandParts()), gloveMat);
  const bottle = new Group();
  bottle.name = 'spray-bottle';
  const plastic = new MeshStandardMaterial({ color: 0xd4eaee, roughness: 0.2, metalness: 0, transparent: true, opacity: 0.6 });
  const liquid = new MeshStandardMaterial({ color: 0x4fc3cf, roughness: 0.3, metalness: 0 });
  const darkMat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 });
  const body = new Mesh(cylinderY(0.03, 0.032, 0.2, 0, 0.075, -0.05, 18), plastic);
  const fluid = new Mesh(cylinderY(0.025, 0.027, 0.115, 0, 0.032, -0.05, 14), liquid);
  const head = new Mesh(
    merge([
      colored(cylinderY(0.016, 0.027, 0.032, 0, 0.19, -0.05, 14), BODY_DARK),
      colored(capsule([0, 0.212, -0.05], [0, 0.212, -0.105], 0.019, 10), BODY_DARK),
      colored(cylinderY(0.008, 0.008, 0.025, 0, 0, 0, 8).rotateX(Math.PI / 2).translate(0, 0.212, -0.135), CUFF),
      colored(capsule([0, 0.19, -0.075], [0, 0.155, -0.05], 0.007, 6), CUFF),
    ]),
    darkMat,
  );
  bottle.add(body, fluid, head);
  left.add(leftHand, bottle);
  left.rotation.set(0.18, 0.0, -0.12);

  // Right hand with the cloth.
  const right = new Group();
  right.name = 'hand-right';
  const rightHand = new Mesh(merge(rightHandParts()), gloveMat);
  const cloth = new Mesh(
    merge([
      // Cloth under the glove, a sheet draped over the fingers, and a flap hanging off the fingertips.
      colored(box(0.115, 0.014, 0.13, 0, -0.045, -0.04).rotateY(-0.1), CLOTH_EDGE),
      colored(box(0.12, 0.014, 0.1, 0, 0.03, -0.07).rotateX(0.18), CLOTH),
      colored(box(0.12, 0.014, 0.05, 0, 0.012, -0.135).rotateX(0.9), CLOTH),
      colored(box(0.05, 0.012, 0.08, -0.03, 0.046, -0.02).rotateZ(0.2), CLOTH),
    ]),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  );
  cloth.name = 'cloth';
  right.add(rightHand, cloth);
  right.rotation.set(0.5, 0.0, 0.1);

  scene.add(left, right);

  function resize(aspect: number, fovY: number): void {
    camera.aspect = aspect;
    camera.fov = fovY;
    camera.updateProjectionMatrix();
    const l = handLayout(aspect, fovY);
    place(left, l.left);
    place(right, l.right);
    left.userData['base'] = { x: l.left.x, y: l.left.y };
    right.userData['base'] = { x: l.right.x, y: l.right.y };
  }
  resize(1, 60);

  return {
    scene,
    camera,
    left,
    right,
    resize,
    update(t: number) {
      for (const [g, phase] of [[left, 0], [right, 1.7]] as const) {
        const base = g.userData['base'] as { x: number; y: number };
        g.position.x = base.x + Math.sin(t * 0.9 + phase) * 0.002;
        g.position.y = base.y + Math.sin(t * 1.3 + phase) * 0.003;
      }
    },
  };
}
