import {
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
} from 'three';
import type { Texture } from 'three';
import { handLayout } from '../camera/hand-layout.ts';
import { createHandMotion, motionX, motionY, stepHandMotion } from '../camera/hand-motion.ts';
import type { HandMotion } from '../camera/hand-motion.ts';
import type { HandPlacement } from '../camera/hand-layout.ts';
import { bottleShell, bottleSolid, NOZZLE_TIP, TRIGGER_PIVOT, triggerMesh, triggerTurn } from './hand-bottle.ts';
import { clothMesh } from './hand-cloth.ts';
import { Glove, GloveTrack, openness } from './hand-glove.ts';
import { at, smoothNormals } from './hand-mesh.ts';
import type { RawMesh, V3 } from './hand-mesh.ts';
import { BOTTLE_IN_HAND, GRIP_HEIGHT, GRIP_TURN, GRIP_WRIST, WIPE_CENTRE, WIPE_POSE, WIPE_TURN, WIPE_WRIST, gripPose } from './hand-poses.ts';
import { handCapsules, poseSkeleton } from './hand-skeleton.ts';
import type { Capsule, HandPose } from './hand-skeleton.ts';
import { clothTextures, gloveTextures } from './hand-textures.ts';

/** The hand models are built in millimetres. */
const MM = 0.001;

export interface Hands {
  scene: Scene;
  camera: PerspectiveCamera;
  left: Group;
  right: Group;
  /** The cloth's own node inside the right hand. */
  cloth: Group;
  resize(aspect: number, fovY: number): void;
  /** Fixed step: idle motion at `t` seconds, plus the answer to the body: view direction (radians) and jump. */
  update(t: number, dt?: number, yaw?: number, pitch?: number, jumping?: boolean): void;
  /** Place the hands between the last two steps (0..1), as `CameraRig.apply` does for the view. */
  apply(alpha: number): void;
  /** Pull the trigger: 0 is released, 1 fully pulled. Index finger and trigger move together. */
  setTrigger(pull: number): void;
  /** Bend the fingers of a hand into another pose. */
  setPose(side: 'left' | 'right', pose: HandPose): void;
  /** The nozzle outlet in the hands' camera space (metres), and the direction it points. */
  nozzle(position: Vector3, direction?: Vector3): Vector3;
}

function place(group: Group, p: HandPlacement): void {
  group.position.set(p.x, p.y, p.z);
  group.scale.setScalar(p.scale);
}

function geometryOf(m: RawMesh, normals?: Float32Array): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new BufferAttribute(normals ?? smoothNormals(m.pos, m.idx), 3));
  g.setAttribute('uv', new Float32BufferAttribute(m.uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(m.col, 3));
  g.setIndex(m.idx);
  return g;
}

/** Mirror a mesh in x: left-hand coordinates to the right hand. */
function mirrored(m: RawMesh, normals: Float32Array): { mesh: RawMesh; normals: Float32Array } {
  const idx = [...m.idx];
  for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2] as number, idx[t + 1] as number];
  return {
    mesh: { ...m, pos: m.pos.map((v, i) => (i % 3 ? v : -v)), idx },
    normals: normals.map((v, i) => (i % 3 ? v : -v)),
  };
}

/** A glove mesh whose moving vertices are rewritten when the pose changes. */
function gloveMesh(glove: Glove, material: MeshStandardMaterial) {
  const g = new BufferGeometry();
  const position = new BufferAttribute(glove.position, 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(glove.normal, 3).setUsage(DynamicDrawUsage);
  const color = new BufferAttribute(glove.color, 3).setUsage(DynamicDrawUsage);
  g.setAttribute('position', position);
  g.setAttribute('normal', normal);
  g.setAttribute('color', color);
  g.setAttribute('uv', new BufferAttribute(glove.uv, 2));
  g.setIndex(new BufferAttribute(glove.index, 1));
  const mesh = new Mesh(g, material);
  // The hands are always on screen, so skip bounds that would go stale with the pose.
  mesh.frustumCulled = false;
  const range = { start: 0, count: 0 };
  return {
    mesh,
    /** Any pose, with fresh contact shading. Allocates: for a change of pose, not for every frame. */
    pose(p: HandPose) {
      glove.setPose(p);
      for (const a of [position, normal, color]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, glove.movingVertices * 3);
        a.needsUpdate = true;
      }
    },
    /** A prepared movement; cheap enough for every frame. */
    play(track: GloveTrack, t: number) {
      track.play(t);
      // The renderer empties the list after an upload; the same range object is used every time.
      range.start = track.from * 3;
      range.count = (track.to - track.from) * 3;
      if (!position.updateRanges.includes(range)) position.updateRanges.push(range);
      if (!normal.updateRanges.includes(range)) normal.updateRanges.push(range);
      position.needsUpdate = true;
      normal.needsUpdate = true;
    },
  };
}

/** The bottle neck, body and head as blockers for the contact shading, in left-hand coordinates. */
function bottleBlockers(): Capsule[] {
  const p = (x: number, y: number): V3 => at(BOTTLE_IN_HAND, x, y, 0);
  return [
    { a: p(0, 160), b: p(0, 225), ra: 17, rb: 16 },
    { a: p(0, 60), b: p(0, 130), ra: 35, rb: 30 },
    { a: p(-30, 248), b: p(28, 252), ra: 8, rb: 11 },
  ];
}

/** Darken bottle parts where the hand covers them. `origin` moves mesh points to bottle coordinates. */
function shadeBottle(m: RawMesh, normals: Float32Array, hand: readonly Capsule[], origin: V3 = [0, 0, 0], depth = 0.75): void {
  const inHand = (x: number, y: number, z: number): V3 => at(BOTTLE_IN_HAND, x, y, z);
  for (let i = 0; i < m.pos.length; i += 3) {
    const p = inHand((m.pos[i] as number) + origin[0], (m.pos[i + 1] as number) + origin[1], (m.pos[i + 2] as number) + origin[2]);
    const n = at({ ...BOTTLE_IN_HAND, o: [0, 0, 0] }, normals[i] as number, normals[i + 1] as number, normals[i + 2] as number);
    const o = openness(p, n, hand);
    for (let c = 0; c < 3; c++) m.col[i + c] = (m.col[i + c] as number) * (1 - depth + depth * o);
  }
}

export function createHands(environment: Texture | null): Hands {
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.05, 5);
  scene.environment = environment;
  scene.environmentIntensity = 0.5;
  const key = new DirectionalLight(0xfff0d8, 2.7);
  key.position.set(-0.7, 1, 0.9);
  scene.add(key, new HemisphereLight(0xa8b0c4, 0x5a5048, 1.5));

  const textures = gloveTextures();
  const gloveMat = new MeshStandardMaterial({
    vertexColors: true,
    map: textures.map,
    normalMap: textures.normalMap,
    normalScale: new Vector2(1, 1),
    roughness: 0.95,
    metalness: 0,
  });

  // Left hand: the group stands on the bottle (nozzle +x, up +y), the hand is placed round it.
  const left = new Group();
  left.name = 'hand-left';
  const bottle = new Group();
  bottle.name = 'spray-bottle';
  bottle.scale.setScalar(MM);
  bottle.position.y = -GRIP_HEIGHT * MM;
  const gripGlove = new Glove(gripPose(0), GRIP_WRIST, false, bottleBlockers());
  const squeeze = new GloveTrack(gripGlove, gripPose);
  const leftGlove = gloveMesh(gripGlove, gloveMat);
  const b = BOTTLE_IN_HAND;
  leftGlove.mesh.applyMatrix4(
    new Matrix4().set(b.x[0], b.y[0], b.z[0], b.o[0], b.x[1], b.y[1], b.z[1], b.o[1], b.x[2], b.y[2], b.z[2], b.o[2], 0, 0, 0, 1).invert(),
  );

  const grip = handCapsules(poseSkeleton(gripPose(0)));
  const plastic = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
  const solid = bottleSolid();
  const solidNormals = smoothNormals(solid.pos, solid.idx);
  shadeBottle(solid, solidNormals, grip);
  const trigger = triggerMesh();
  const triggerNormals = smoothNormals(trigger.pos, trigger.idx);
  shadeBottle(trigger, triggerNormals, grip, TRIGGER_PIVOT);
  const shell = bottleShell();
  const shellNormals = smoothNormals(shell.pos, shell.idx);
  shadeBottle(shell, shellNormals, grip, [0, 0, 0], 0.35);
  const triggerNode = new Mesh(geometryOf(trigger, triggerNormals), plastic);
  triggerNode.name = 'trigger';
  triggerNode.position.set(...TRIGGER_PIVOT);
  const shellMesh = new Mesh(
    geometryOf(shell, shellNormals),
    new MeshStandardMaterial({ vertexColors: true, color: 0xd9eef2, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  const nozzle = new Object3D();
  nozzle.name = 'nozzle';
  nozzle.position.set(...NOZZLE_TIP);
  bottle.add(leftGlove.mesh, new Mesh(geometryOf(solid, solidNormals), plastic), triggerNode, shellMesh, nozzle);
  left.add(bottle);

  // Right hand, flat on the cloth. Built in left-hand coordinates and mirrored.
  const right = new Group();
  right.name = 'hand-right';
  const wipe = new Group();
  wipe.scale.setScalar(MM);
  const rightGlove = gloveMesh(new Glove(WIPE_POSE, WIPE_WRIST, true), gloveMat);
  rightGlove.mesh.position.y = -WIPE_CENTRE;
  const cloth = new Group();
  cloth.name = 'cloth';
  cloth.position.y = -WIPE_CENTRE;
  const sheet = clothMesh(handCapsules(poseSkeleton(WIPE_POSE)));
  const flipped = mirrored(sheet, sheet.nor);
  cloth.add(new Mesh(
    geometryOf(flipped.mesh, flipped.normals),
    new MeshStandardMaterial({ vertexColors: true, ...clothTextures(), roughness: 1, metalness: 0, side: DoubleSide }),
  ));
  wipe.add(rightGlove.mesh, cloth);
  right.add(wipe);

  left.setRotationFromEuler(new Euler(...GRIP_TURN, 'ZXY'));
  right.setRotationFromEuler(new Euler(...WIPE_TURN, 'ZXY'));
  scene.add(left, right);

  // Made from the first view, so that the hands do not slide in from another direction.
  let motion: HandMotion | null = null;
  let before = 0;
  let now = 0;
  let { left: l, right: r } = handLayout(1, 60);
  let pulled = 0;
  function sway(g: Group, base: HandPlacement, phase: number, alpha: number): void {
    const t = before + (now - before) * alpha;
    // The answer to the body scales with the hands, so that it looks the same on narrow screens.
    g.position.x = base.x + Math.sin(t * 0.9 + phase) * 0.002 + (motion ? motionX(motion, alpha) : 0) * base.scale;
    g.position.y = base.y + Math.sin(t * 1.3 + phase) * 0.003 + (motion ? motionY(motion, alpha) : 0) * base.scale;
  }

  function resize(aspect: number, fovY: number): void {
    camera.aspect = aspect;
    camera.fov = fovY;
    camera.updateProjectionMatrix();
    const layout = handLayout(aspect, fovY);
    l = layout.left;
    r = layout.right;
    place(left, l);
    place(right, r);
  }
  resize(1, 60);

  return {
    scene,
    camera,
    left,
    right,
    cloth,
    resize,
    update(t, dt = 0, yaw = 0, pitch = 0, jumping = false) {
      motion ??= createHandMotion(yaw, pitch);
      stepHandMotion(motion, dt, yaw, pitch, jumping);
      before = now;
      now = t;
    },
    apply(alpha) {
      sway(left, l, 0, alpha);
      sway(right, r, 1.7, alpha);
    },
    setTrigger(pull: number) {
      const p = Math.min(1, Math.max(0, pull));
      if (p === pulled) return;
      triggerNode.rotation.z = triggerTurn(p);
      // After another pose the whole hand has to come back to the bottle, not just the index finger.
      if (pulled < 0) leftGlove.pose(gripPose(p));
      else leftGlove.play(squeeze, p);
      pulled = p;
    },
    setPose(side, pose) {
      (side === 'left' ? leftGlove : rightGlove).pose(pose);
      // The next setTrigger puts the hand back on the bottle.
      if (side === 'left') pulled = -1;
    },
    nozzle(position, direction) {
      nozzle.updateWorldMatrix(true, false);
      direction?.set(1, 0, 0).transformDirection(nozzle.matrixWorld);
      return nozzle.getWorldPosition(position);
    },
  };
}
