import { Matrix4, Quaternion, Vector3 } from 'three';
import { carShape } from '../cars/current.ts';
import { glassFrame } from './glass-surface.ts';
import type { GlassFrame } from './glass-surface.ts';
import { aimArm } from './hand-arm.ts';
import type { Arm } from './hand-arm.ts';
import { NOZZLE_TIP } from './hand-bottle.ts';
import { CLOTH } from './hand-cloth.ts';
import { BOTTLE_IN_HAND, GRIP_HEIGHT, WIPE_CENTRE } from './hand-poses.ts';

/*
 * Where the hands are while they work on the windscreen, in the space of the hands' camera (metres, x right,
 * y up, the view along -z): the glass is where the world's camera sees it, so everything lands on the pixel
 * the finger points at. Pure mathematics, no garbage per frame.
 */

/** Place of a hand's group, and its forearm. */
export interface HandPose extends Arm {
  position: Vector3;
  turn: Quaternion;
  scale: number;
}

export const newHandPose = (): HandPose => ({ position: new Vector3(), turn: new Quaternion(), scale: 1, side: 0, back: 0, stretch: 0 });

/** Blend from the corner to the glass. */
export function mixHandPose(a: HandPose, b: HandPose, t: number, out: HandPose): void {
  out.position.lerpVectors(a.position, b.position, t);
  out.turn.slerpQuaternions(a.turn, b.turn, t);
  out.scale = a.scale + (b.scale - a.scale) * t;
  out.side = a.side + (b.side - a.side) * t;
  out.back = a.back + (b.back - a.back) * t;
  out.stretch = a.stretch + (b.stretch - a.stretch) * t;
}

/** Where the arms come from: below the picture, close to the player's body. */
const RIGHT_ELBOW = new Vector3(0.3, -0.44, -0.2);
/** The body leans after a hand on the left: metres the wiping elbow moves along per metre left of `LEAN_FROM`. */
const LEAN = 0.55;
const LEAN_FROM = 0.1;
const LEFT_ELBOW = new Vector3(-0.26, -0.46, -0.16);
/** What the wrists can do (degrees). The wiping arm always rises from the glass, which bulges towards it. */
const WIPE_LIMITS = { side: 32, back: [-58, -12] as [number, number] };
const GRIP_LIMITS = { side: 40, back: [-55, 50] as [number, number] };
/** How far the hand itself turns with the arm and with the cloth; the wrist takes the rest. */
const ARM_SHARE = 0.75;
const CLOTH_SHARE = 0.2;
const MAX_TURN = 0.95;
/** Metres the hand moves inward on a cloth at the side of the glass. */
const INWARD = 0.03;

const frame: GlassFrame = { p: new Vector3(), right: new Vector3(), up: new Vector3(), normal: new Vector3() };
const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const v = new Vector3();
const q = new Quaternion();
const basis = new Matrix4();

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The lower face of the cloth at the middle of the hand and its slope there, in the hand's millimetres. */
const PALM = CLOTH.glass + CLOTH.slope * WIPE_CENTRE;
const TILT = Math.atan(-CLOTH.slope);

/**
 * The flat right hand with its middle on (x, y) mm of the glass, square to the surface, fingers up and to the
 * left as far as the arm asks for. Returns the hand's turn on the glass (radians, anticlockwise from up).
 */
export function wipingHand(view: Matrix4, x: number, y: number, clothTurn: number, out: HandPose): number {
  glassFrame(view, x, y, frame);
  // So the forearm stays steep and crosses less of the glass.
  elbow.copy(RIGHT_ELBOW);
  elbow.x -= LEAN * Math.max(0, LEAN_FROM - frame.p.x);
  v.copy(elbow).sub(frame.p);
  const arm = Math.atan2(v.dot(frame.right), Math.max(0.05, -v.dot(frame.up)));
  const free = clamp(arm * ARM_SHARE, -0.15, MAX_TURN);
  // Equal for a cloth turned by half a turn, so the hand never has to flip.
  const turn = free + CLOTH_SHARE * Math.sin(2 * (clothTurn - free));

  Y.copy(frame.right).multiplyScalar(-Math.sin(turn)).addScaledVector(frame.up, Math.cos(turn));
  Z.copy(frame.normal).multiplyScalar(Math.cos(TILT)).addScaledVector(Y, -Math.sin(TILT));
  Y.multiplyScalar(Math.cos(TILT)).addScaledVector(frame.normal, Math.sin(TILT));
  X.crossVectors(Y, Z);
  out.turn.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  out.scale = 1;
  // At the sides the back of the hand would look as if it hung outside the cloth: put it a little further in.
  out.position.copy(frame.p).addScaledVector(Z, -PALM / 1000).addScaledVector(frame.right, -frame.normal.x * INWARD);

  v.copy(elbow).sub(out.position).applyQuaternion(q.copy(out.turn).invert()).multiplyScalar(1000);
  // From the wrist, in left-hand coordinates.
  v.set(-v.x, v.y + WIPE_CENTRE, v.z);
  aimArm(v, WIPE_LIMITS, out);
  return turn;
}

/** Nozzle to the left of and below the aimed point as seen on screen (tangents of the view angle). */
const ASIDE = 0.2;
const BELOW = 0.19;
/** How far in front of the aimed point the nozzle is held, as a share of the distance to the eye. */
const CLOSER = 0.32;
/** The bottle stays inside this share of the picture's half width and height. */
const EDGE_X = 0.62;
const EDGE_Y = 0.42;
/**
 * The GT3's glass reaches nearly to the edges of a wide picture and low in it: there the hand may go further out and
 * lower, or it would have nowhere to be but on the aim.
 */
const WIDE_GLASS = { aside: 0.3, x: 0.9, y: 0.68 };
const nozzle = new Vector3();
const target = new Vector3();
const side = new Vector3();
const elbow = new Vector3();

/**
 * The left hand with the raised bottle: held below and to the left of the point (nearX, nearY), which follows
 * the aim softly, with the nozzle pointing exactly at the aim (x, y), both in mm on the glass. `tan` is half
 * the height of the picture at distance 1 and `scale` the size of the hand in its corner.
 */
export function sprayingHand(view: Matrix4, x: number, y: number, nearX: number, nearY: number, tan: number, aspect: number, scale: number, out: HandPose): void {
  glassFrame(view, x, y, frame);
  target.copy(frame.p);
  glassFrame(view, nearX, nearY, frame);
  const depth = -frame.p.z;
  const px = frame.p.x / depth;
  const py = frame.p.y / depth;
  const wide = carShape().cleanerPose === 'kneel' ? WIDE_GLASS : undefined;
  const ny = clamp(py - BELOW, -tan * (wide?.y ?? EDGE_Y), tan);
  // Where the lower edge leaves no room below, step aside instead: the hand never covers the aim.
  const missing = clamp((BELOW - (py - ny)) / BELOW, 0, 1);
  const nx = Math.max(px - (wide?.aside ?? ASIDE) - 0.16 * missing, -tan * aspect * (wide?.x ?? EDGE_X));
  const near = depth * (1 - CLOSER);
  nozzle.set(nx * near, ny * near, -near);

  X.copy(target).sub(nozzle).normalize();
  // Upright, the top leaning a little towards the eye.
  Y.set(0, 1, 0.45);
  Y.addScaledVector(X, -Y.dot(X)).normalize();
  Z.crossVectors(X, Y);
  out.turn.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  // Held nearer to the eye than in the corner it would look larger: keep its size on screen.
  out.scale = scale * Math.min(1, near / 0.5);
  v.set(NOZZLE_TIP[0], NOZZLE_TIP[1] - GRIP_HEIGHT, NOZZLE_TIP[2]).multiplyScalar(out.scale / 1000).applyQuaternion(out.turn);
  out.position.copy(nozzle).sub(v);

  // The elbow in the bottle's millimetres, then in the hand's, whose wrist is at the origin.
  v.copy(LEFT_ELBOW).sub(out.position).applyQuaternion(q.copy(out.turn).invert()).multiplyScalar(1000 / out.scale);
  v.y += GRIP_HEIGHT;
  const b = BOTTLE_IN_HAND;
  side.set(
    b.o[0] + b.x[0] * v.x + b.y[0] * v.y + b.z[0] * v.z,
    b.o[1] + b.x[1] * v.x + b.y[1] * v.y + b.z[1] * v.z,
    b.o[2] + b.x[2] * v.x + b.y[2] * v.y + b.z[2] * v.z,
  );
  aimArm(side, GRIP_LIMITS, out);
}
