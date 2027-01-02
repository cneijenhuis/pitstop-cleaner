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
  Quaternion,
  Scene,
  Vector2,
  Vector3,
} from 'three';
import type { Texture } from 'three';
import { handLayout, restingPlace } from '../camera/hand-layout.ts';
import { createHandMotion, motionX, motionY, stepHandMotion } from '../camera/hand-motion.ts';
import type { HandMotion } from '../camera/hand-motion.ts';
import type { HandPlacement } from '../camera/hand-layout.ts';
import { createSwing, stepSwing } from '../camera/swing.ts';
import { SPRAY_DWELL, createReach, eased, stepReach } from '../tools/reach.ts';
import type { Reach } from '../tools/reach.ts';
import { isSunny, lampTint } from './daylight.ts';
import type { LightingParams } from './time-of-day.ts';
import type { Tool } from '../tools/controls.ts';
import type { ToolState } from '../tools/tools.ts';
import { SPRAY_RADIUS } from '../tools/values.ts';
import { glassFrame } from './glass-surface.ts';
import { bottleShell, bottleSolid, NOZZLE_TIP, TRIGGER_PIVOT, triggerMesh, triggerTurn } from './hand-bottle.ts';
import { FIST, clothMesh, hangFor } from './hand-cloth.ts';
import { clothScale, mixHandPose, newHandPose, sprayingHand, wipingHand } from './hand-reach.ts';
import type { HandPose as HandPlace } from './hand-reach.ts';
import { ClothSheet } from './hand-sheet.ts';
import type { Laid } from './hand-sheet.ts';
import { MIST_BURST, MIST_FLIGHT, createMist } from './mist.ts';
import { ARM_FADE, FADE, HAND_STYLE } from './hand-style.ts';
import { Glove, GloveTrack, openness } from './hand-glove.ts';
import { at, smoothNormals } from './hand-mesh.ts';
import type { Arm } from './hand-arm.ts';
import type { RawMesh, V3 } from './hand-mesh.ts';
import { BOTTLE_IN_HAND, GRIP_HEIGHT, GRIP_TURN, GRIP_WRIST, HOLD_POSE, HOLD_TURN, HOLD_WRIST, WIPE_CENTRE, WIPE_POSE, gripPose, openPose } from './hand-poses.ts';
import { handCapsules, poseSkeleton } from './hand-skeleton.ts';
import type { Capsule, HandPose } from './hand-skeleton.ts';
import { clothTextures, gloveTextures } from './hand-textures.ts';

/** The hand models are built in millimetres. */
const MM = 0.001;

/** Seconds: the bottle's lag behind the aim, the change of the chosen hand, and the trigger's pull and spring. */
const FOLLOW = 0.04;
const CHOICE_TIME = 0.06;
const SQUEEZE_TIME = 0.06;
/** Fully out again within the shortest pause between two squirts. */
const RELEASE_TIME = 0.2;

/** How low a hand goes while the other one works, in steps of `restingPlace`. */
const OUT_OF_THE_WAY = -2;
/** Seconds in which the hands come together again on the hood, or part beside the car. */
const BESIDE_TIME = 0.35;

export interface Hands {
  scene: Scene;
  camera: PerspectiveCamera;
  left: Group;
  right: Group;
  /** The cloth: in the right hand's space at rest, in the camera's while it is on the glass. */
  cloth: Group;
  resize(aspect: number, fovY: number): void;
  /** The light of an hour, with the reflections of that hour. */
  light(p: LightingParams, environment: Texture | null): void;
  /** Fixed step: idle motion at `t` seconds, plus the answer to the body: view direction (radians) and jump. */
  update(t: number, dt?: number, yaw?: number, pitch?: number, jumping?: boolean): void;
  /**
   * Fixed step: what the tools do. `tool` is the active one, null away from the hood, where the hands show no
   * choice and come back at once.
   */
  use(dt: number, tool: Tool | null, tools: Readonly<ToolState>): void;
  /**
   * Place the hands between the last two steps (0..1), as `CameraRig.apply` does for the view. `view` takes the
   * car's space to the drawn camera's.
   */
  apply(alpha: number, view: Matrix4): void;
  /** Pull the trigger: 0 is released, 1 fully pulled. Index finger and trigger move together. */
  setTrigger(pull: number): void;
  /** Bend the fingers of a hand into another pose. */
  setPose(side: 'left' | 'right', pose: HandPose): void;
  /** The nozzle outlet in the hands' camera space (metres), and the direction it points. */
  nozzle(position: Vector3, direction?: Vector3): Vector3;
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
  if (glove.along) g.setAttribute('along', new BufferAttribute(glove.along, 1));
  g.setIndex(new BufferAttribute(glove.index, 1));
  const mesh = new Mesh(g, material);
  // The hands are always on screen, so skip bounds that would go stale with the pose.
  mesh.frustumCulled = false;
  const range = { start: 0, count: 0 };
  const sleeve = { start: glove.movingVertices * 3, count: glove.position.length - glove.movingVertices * 3 };
  const arm: Arm = { side: NaN, back: 0, stretch: 0, fold: 0 };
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
    /** Turn the forearm; cheap enough for every frame, and free while it keeps still. */
    bend(to: Arm) {
      if (!to.fold && !arm.fold && Math.abs(to.side - arm.side) < 0.01 && Math.abs(to.back - arm.back) < 0.01 && Math.abs(to.stretch - arm.stretch) < 0.1) return;
      arm.side = to.side;
      arm.back = to.back;
      arm.stretch = to.stretch;
      arm.fold = to.fold;
      arm.elbow = to.elbow;
      glove.bendArm(arm);
      for (const a of [position, normal]) if (!a.updateRanges.includes(sleeve)) a.updateRanges.push(sleeve);
      position.needsUpdate = true;
      normal.needsUpdate = true;
    },
    /** A prepared movement; cheap enough for every frame. */
    play(track: GloveTrack, t: number) {
      track.play(t);
      // The renderer empties the list after an upload; the same range object is used every time.
      range.start = track.from * 3;
      range.count = (track.to - track.from) * 3;
      if (!position.updateRanges.includes(range)) position.updateRanges.push(range);
      if (!normal.updateRanges.includes(range)) normal.updateRanges.push(range);
      if (track.shaded) {
        if (!color.updateRanges.includes(range)) color.updateRanges.push(range);
        color.needsUpdate = true;
      }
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
  const around = new HemisphereLight(0xa8b0c4, 0x5a5048, 1.5);
  scene.add(key, around);

  const textures = gloveTextures();
  const gloveMat = new MeshStandardMaterial({
    vertexColors: true,
    map: textures.map,
    normalMap: textures.normalMap,
    normalScale: new Vector2(1, 1),
    roughness: 0.95,
    metalness: 0,
  });

  /** A glove material whose arm can go, by blending: no draw call more, and no grain. `gone` is 0 with the arm, 1 without. */
  const fading = (gone: { value: number }, span: readonly [number, number]): MeshStandardMaterial => {
    if (HAND_STYLE === 'arm') return gloveMat;
    const m = gloveMat.clone();
    m.transparent = true;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.gone = gone;
      shader.uniforms.span = { value: new Vector2(...span) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float along;\nvarying float vAlong;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = along;');
      // The arm goes from its far end on, so that it never ends in an edge; the closed cuff comes instead.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float gone;\nuniform vec2 span;\nvarying float vAlong;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.a *= vAlong < -500.0 ? gone : 1.0 - smoothstep(mix(312.0, span.x, gone), mix(450.0, span.y, gone), vAlong);
          if (diffuseColor.a < 0.01) discard;`);
    };
    return m;
  };
  const leftGone = { value: 0 };
  const rightGone = { value: 0 };

  // Left hand: the group stands on the bottle (nozzle +x, up +y), the hand is placed round it.
  const left = new Group();
  left.name = 'hand-left';
  const bottle = new Group();
  bottle.name = 'spray-bottle';
  bottle.scale.setScalar(MM);
  bottle.position.y = -GRIP_HEIGHT * MM;
  const gripGlove = new Glove(gripPose(0), GRIP_WRIST, false, bottleBlockers(), HAND_STYLE === 'a' ? 'slim' : undefined);
  const squeeze = new GloveTrack(gripGlove, gripPose);
  const leftGlove = gloveMesh(gripGlove, fading(leftGone, FADE.left));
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
  // Gloves that blend come before the clear bottle and the mist.
  if (HAND_STYLE !== 'arm') leftGlove.mesh.renderOrder = -1;
  const nozzle = new Object3D();
  nozzle.name = 'nozzle';
  nozzle.position.set(...NOZZLE_TIP);
  bottle.add(leftGlove.mesh, new Mesh(geometryOf(solid, solidNormals), plastic), triggerNode, shellMesh, nozzle);
  left.add(bottle);

  // Right hand, closed round the cloth or flat on it. Built in left-hand coordinates and mirrored.
  const right = new Group();
  right.name = 'hand-right';
  const wipe = new Group();
  wipe.scale.setScalar(MM);
  const holdGlove = new Glove(HOLD_POSE, HOLD_WRIST, true, [], HAND_STYLE === 'a' ? 'padded' : undefined);
  const opening = new GloveTrack(holdGlove, openPose, 12, true);
  const rightGlove = gloveMesh(holdGlove, fading(rightGone, FADE.right));
  rightGlove.mesh.position.y = -WIPE_CENTRE;
  if (HAND_STYLE !== 'arm') rightGlove.mesh.renderOrder = -1;
  const holdTurn = new Quaternion().setFromEuler(new Euler(...HOLD_TURN, 'ZXY'));
  const cloth = new Group();
  cloth.name = 'cloth';
  cloth.matrixAutoUpdate = false;
  const axis = (x: number, y: number, z: number): V3 => new Vector3(x, y, z).applyQuaternion(holdTurn).toArray();
  const folded = clothMesh(handCapsules(poseSkeleton(HOLD_POSE)), hangFor(axis(-1, 0, 0), axis(0, 1, 0), axis(0, 0, 1)));
  const sheet = new ClothSheet(folded, handCapsules(poseSkeleton(WIPE_POSE)));
  const clothGeometry = new BufferGeometry();
  const clothBuffers = [sheet.position, sheet.normal, sheet.color].map((a) => new BufferAttribute(a, 3).setUsage(DynamicDrawUsage));
  ['position', 'normal', 'color'].forEach((name, i) => clothGeometry.setAttribute(name, clothBuffers[i] as BufferAttribute));
  clothGeometry.setAttribute('uv', new Float32BufferAttribute(folded.uv, 2));
  // Mirrored in x, so the triangles turn the other way.
  clothGeometry.setIndex(folded.idx.map((_, i, all) => all[i % 3 ? i - (i % 3) + 3 - (i % 3) : i] as number));
  const clothSheet = new Mesh(
    clothGeometry,
    new MeshStandardMaterial({ vertexColors: true, ...clothTextures(), roughness: 1, metalness: 0, side: DoubleSide }),
  );
  clothSheet.frustumCulled = false;
  cloth.add(clothSheet);
  wipe.add(rightGlove.mesh);
  right.add(wipe);

  const mist = createMist();
  scene.add(left, right, cloth, mist.points);

  // Made from the first view, so that the hands do not slide in from another direction.
  let motion: HandMotion | null = null;
  let before = 0;
  let now = 0;
  let { left: l, right: r, aside } = handLayout(1, 60);
  let pulled = 0;

  // The two hands on their way between corner and glass.
  const wiping = createReach();
  const spraying = createReach();
  /** The place the bottle is held at follows the aim softly (mm on the glass). */
  const near = { x: 0, y: 0, prevX: 0, prevY: 0 };
  let onHood = false;
  /** -1 with the bottle active, 1 with the cloth, 0 away from the hood; and one step earlier. */
  let choice = 0;
  let prevChoice = 0;
  /** 1 beside the car, 0 on its hood; and one step earlier. */
  let beside = 1;
  let prevBeside = 1;
  /** How much of each arm is gone, and one step earlier. */
  const off = { left: 0, right: 0, prevLeft: 0, prevRight: 0 };
  let squeezed = 0;
  let prevSqueezed = 0;
  let drawnSqueeze = 0;
  /** The latest squirt: where on the glass, the seconds since it began (and one step earlier), still on. */
  const puff = { x: 0, y: 0, age: Infinity, prevAge: Infinity, on: false };
  /** The hood's view. Kept while the player hops off, so that the hands come back smoothly. */
  const hoodView = new Matrix4();
  const spot: HandPlacement = { x: 0, y: 0, z: 0, scale: 1 };
  const corner = newHandPose();
  const work = newHandPose();
  const shown = newHandPose();
  const gripTurn = new Quaternion().setFromEuler(new Euler(...GRIP_TURN, 'ZXY'));
  /** The fist sits where the middle of the flat hand would: from there to the hand's own origin, in metres. */
  const fist = new Vector3(-FIST[0], FIST[1] - WIPE_CENTRE, FIST[2]).multiplyScalar(-MM);
  /** The hand's millimetres in the right group. */
  const inHand = new Matrix4().makeScale(MM, MM, MM).setPosition(0, -WIPE_CENTRE * MM, 0);
  const held = new Matrix4();
  const cornerHeld = new Matrix4();
  const scratch = new Vector3();
  const swing = createSwing();
  const swung = new Vector3();
  const swungBefore = new Vector3(Infinity, 0, 0);
  const laid: Laid = { x: 0, y: 0, turn: 0, handTurn: 0, way: 0, spread: 0, scale: 1 };
  /** How far the right hand is drawn open; -1 after another pose. */
  let opened = 0;
  const unturn = new Quaternion();
  const wet = { p: new Vector3(), right: new Vector3(), up: new Vector3(), normal: new Vector3() };
  let working = false;
  const picture = { tan: 1, aspect: 1 };

  const between = (a: number, b: number, alpha: number) => a + (b - a) * alpha;

  /**
   * The resting place of a hand into `corner`: idle sway, dip and lag, and whether its tool is chosen. While the
   * other hand works, it goes lower still and leaves the view of the glass free.
   */
  function rest(base: HandPlacement, side: -1 | 1, turn: Quaternion, wrist: { side: number; back: number }, phase: number, chosen: number, alpha: number): void {
    const t = between(before, now, alpha);
    restingPlace(base, chosen, spot);
    const out = eased(between(prevBeside, beside, alpha));
    spot.x += side * aside.x * out;
    spot.y += aside.y * out;
    // The answer to the body scales with the hands, so that it looks the same on narrow screens.
    corner.position.set(
      spot.x + Math.sin(t * 0.9 + phase) * 0.002 + (motion ? motionX(motion, alpha) : 0) * base.scale,
      spot.y + Math.sin(t * 1.3 + phase) * 0.003 + (motion ? motionY(motion, alpha) : 0) * base.scale,
      spot.z,
    );
    corner.turn.copy(turn);
    corner.scale = spot.scale;
    corner.side = wrist.side;
    corner.back = wrist.back;
    corner.stretch = 0;
    corner.fold = 0;
  }

  function put(group: Group, pose: HandPlace): void {
    group.position.copy(pose.position);
    group.quaternion.copy(pose.turn);
    group.scale.setScalar(pose.scale);
    group.updateMatrix();
  }

  const amount = (reach: Reach, alpha: number) => eased(between(reach.prevK, reach.k, alpha));

  function placeRight(alpha: number): void {
    rest(r, 1, holdTurn, HOLD_WRIST, 1.7, between(between(prevChoice, choice, alpha), OUT_OF_THE_WAY, amount(spraying, alpha)), alpha);
    corner.position.add(scratch.copy(fist).multiplyScalar(corner.scale).applyQuaternion(holdTurn));
    const k = amount(wiping, alpha);
    const open = eased(between(wiping.prevOpen, wiping.open, alpha));
    laid.x = between(wiping.prevX, wiping.x, alpha);
    laid.y = between(wiping.prevY, wiping.y, alpha);
    laid.turn = between(wiping.prevTurn, wiping.turn, alpha);
    laid.way = k;
    laid.spread = open;
    if (k > 0) {
      laid.handTurn = wipingHand(hoodView, laid.x, laid.y, laid.turn, picture, work);
      laid.scale = clothScale(picture.aspect);
      // A hand that is still closing or opening is thicker: hold it off the glass.
      const lift = Math.max(0, opening.low(1) - opening.low(open)) * MM * work.scale;
      work.position.add(scratch.set(0, 0, lift).applyQuaternion(work.turn));
    }
    mixHandPose(corner, k > 0 ? work : corner, k, shown);
    put(right, shown);
    rightGlove.bend(shown);
    if (open !== opened) {
      if (opened < 0) rightGlove.pose(HOLD_POSE);
      rightGlove.play(opening, open);
      opened = open;
    }

    held.multiplyMatrices(right.matrix, inHand);
    swung.set(between(swing.prevX, swing.x, alpha), between(swing.prevY, swing.y, alpha), 0);
    swung.multiplyScalar(1 / (MM * shown.scale)).applyQuaternion(unturn.copy(shown.turn).invert());
    sheet.swing(swung);
    if (k > 0) {
      cornerHeld.compose(corner.position, corner.turn, scratch.setScalar(corner.scale)).multiply(inHand);
      sheet.lay(hoodView, held, cornerHeld, laid);
      cloth.matrix.identity();
      for (const a of clothBuffers) a.needsUpdate = true;
    } else {
      cloth.matrix.copy(held);
      // At rest only the ends move, and only when it shows.
      if (working || swungBefore.distanceToSquared(swung) > 0.04) {
        sheet.hang();
        swungBefore.copy(swung);
        clothBuffers[0]!.needsUpdate = true;
      }
      if (working) {
        sheet.settle();
        for (const a of clothBuffers) a.needsUpdate = true;
      }
    }
    cloth.matrixWorldNeedsUpdate = true;
    working = k > 0;
  }

  function placeLeft(alpha: number): void {
    rest(l, -1, gripTurn, GRIP_WRIST, 0, between(-between(prevChoice, choice, alpha), OUT_OF_THE_WAY, amount(wiping, alpha)), alpha);
    const k = amount(spraying, alpha);
    const x = between(spraying.prevX, spraying.x, alpha);
    const y = between(spraying.prevY, spraying.y, alpha);
    if (k > 0) {
      sprayingHand(hoodView, x, y, between(near.prevX, near.x, alpha), between(near.prevY, near.y, alpha), picture, l.scale, work);
    }
    mixHandPose(corner, k > 0 ? work : corner, k, shown);
    put(left, shown);
    leftGlove.bend(shown);

    const age = between(puff.prevAge, puff.age, alpha);
    mist.points.visible = k > 0.01 && age < MIST_BURST + MIST_FLIGHT;
    if (mist.points.visible) {
      const u = mist.uniforms;
      // Where the glass gets wet, not where the bottle is still swinging to.
      glassFrame(hoodView, puff.x, puff.y, wet);
      u.strength.value = k;
      u.age.value = age;
      u.time.value = between(before, now, alpha) % 100;
      u.target.value.copy(wet.p);
      u.right.value.copy(wet.right).multiplyScalar(SPRAY_RADIUS * MM);
      u.up.value.copy(wet.up).multiplyScalar(SPRAY_RADIUS * MM);
      u.nozzle.value.set(NOZZLE_TIP[0], NOZZLE_TIP[1] - GRIP_HEIGHT, NOZZLE_TIP[2]).multiplyScalar(MM).applyMatrix4(left.matrix);
    }
  }

  function setTrigger(pull: number): void {
    const p = Math.min(1, Math.max(0, pull));
    if (p === pulled) return;
    triggerNode.rotation.z = triggerTurn(p);
    // After another pose the whole hand has to come back to the bottle, not just the index finger.
    if (pulled < 0) leftGlove.pose(gripPose(p));
    else leftGlove.play(squeeze, p);
    pulled = p;
  }

  function resize(aspect: number, fovY: number): void {
    camera.aspect = aspect;
    camera.fov = fovY;
    camera.updateProjectionMatrix();
    picture.tan = Math.tan((fovY * Math.PI) / 360);
    picture.aspect = aspect;
    const layout = handLayout(aspect, fovY);
    l = layout.left;
    r = layout.right;
    aside = layout.aside;
    placeLeft(1);
    placeRight(1);
  }
  resize(1, 60);

  return {
    scene,
    camera,
    left,
    right,
    cloth,
    resize,
    light(p, reflections) {
      scene.environment = reflections;
      const [strong, soft] = p.hands;
      key.intensity = strong;
      around.intensity = soft;
      // From lamps the colour of the lamps, by day that of the sun.
      if (isSunny(p)) key.color.set(p.sunColor);
      else key.color.set(0xfff0d8).multiply(lampTint(p));
    },
    update(t, dt = 0, yaw = 0, pitch = 0, jumping = false) {
      motion ??= createHandMotion(yaw, pitch);
      stepHandMotion(motion, dt, yaw, pitch, jumping);
      before = now;
      now = t;
    },
    use(dt, tool, tools) {
      onHood = tool !== null;
      const path = tools.speed * dt;
      stepReach(wiping, dt, tools.action === 'wipe', tools.aim, tools.direction, path, !onHood);
      const start = spraying.k <= 0;
      stepReach(spraying, dt, tools.action === 'spray', tools.aim, tools.direction, path, !onHood, SPRAY_DWELL);
      // It goes while the hand is on its way out and is back before the hand is.
      const fade = (from: number, reach: Reach) => Math.min(1, Math.max(0, from + (reach.k > 0 && reach.k >= reach.prevK ? dt : -dt) / ARM_FADE));
      off.prevLeft = off.left;
      off.prevRight = off.right;
      off.left = fade(off.left, spraying);
      off.right = fade(off.right, wiping);
      puff.prevAge = puff.age;
      puff.age += dt;
      const squirting = tools.action === 'spray' && tools.aim !== null;
      if (squirting && !puff.on) {
        puff.x = tools.aim!.x;
        puff.y = tools.aim!.y;
        puff.age = puff.prevAge = 0;
      }
      puff.on = squirting;
      near.prevX = near.x;
      near.prevY = near.y;
      const follow = 1 - Math.exp(-dt / FOLLOW);
      near.x += (spraying.x - near.x) * follow;
      near.y += (spraying.y - near.y) * follow;
      if (start) {
        near.x = near.prevX = spraying.x;
        near.y = near.prevY = spraying.y;
      }
      prevChoice = choice;
      const wanted = tool === null ? 0 : tool === 'cloth' ? 1 : -1;
      choice += (wanted - choice) * (1 - Math.exp(-dt / CHOICE_TIME));
      if (Math.abs(wanted - choice) < 0.002) choice = wanted;
      prevBeside = beside;
      beside = onHood ? Math.max(0, beside - dt / BESIDE_TIME) : Math.min(1, beside + dt / BESIDE_TIME);
      prevSqueezed = squeezed;
      stepSwing(
        swing,
        dt,
        (motion ? motionX(motion, 1) : 0) * r.scale - eased(wiping.k) * 0.06,
        (motion ? motionY(motion, 1) : 0) * r.scale + eased(wiping.k) * 0.1 + choice * 0.03,
      );
      squeezed = spraying.touching ? Math.min(1, squeezed + dt / SQUEEZE_TIME) : Math.max(0, squeezed - dt / RELEASE_TIME);
    },
    apply(alpha, view) {
      if (onHood) hoodView.copy(view);
      if (squeezed !== prevSqueezed || drawnSqueeze !== squeezed) setTrigger(drawnSqueeze = between(prevSqueezed, squeezed, alpha));
      placeLeft(alpha);
      placeRight(alpha);
      leftGone.value = 1 - (1 - between(off.prevLeft, off.left, alpha)) ** 2;
      rightGone.value = 1 - (1 - between(off.prevRight, off.right, alpha)) ** 2;
    },
    setTrigger,
    setPose(side, pose) {
      (side === 'left' ? leftGlove : rightGlove).pose(pose);
      // The next movement starts from the own grip again.
      if (side === 'left') pulled = -1;
      else opened = -1;
    },
    nozzle(position, direction) {
      nozzle.updateWorldMatrix(true, false);
      direction?.set(1, 0, 0).transformDirection(nozzle.matrixWorld);
      return nozzle.getWorldPosition(position);
    },
  };
}
