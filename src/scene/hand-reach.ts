import { Matrix4, Quaternion, Vector3 } from 'three';
import { carShape } from '../cars/current.ts';
import { glassFrame } from './glass-surface.ts';
import type { GlassFrame } from './glass-surface.ts';
import { aimArm } from './hand-arm.ts';
import type { Arm, Elbow } from './hand-arm.ts';
import { NOZZLE_TIP } from './hand-bottle.ts';
import { CLOTH } from './hand-cloth.ts';
import { HAND_STYLE } from './hand-style.ts';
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
  fold: number;
  elbow: Elbow;
}

export const newHandPose = (): HandPose => ({
  position: new Vector3(), turn: new Quaternion(), scale: 1, side: 0, back: 0, stretch: 0,
  fold: 0, elbow: { forearm: 0, end: new Vector3(), girth: [1, 1] },
});

/** The picture the hands are drawn in: half its height at distance 1, and its width over its height. */
export interface Picture {
  tan: number;
  aspect: number;
}

/** Blend from the corner to the glass. */
export function mixHandPose(a: HandPose, b: HandPose, t: number, out: HandPose): void {
  out.position.lerpVectors(a.position, b.position, t);
  out.turn.slerpQuaternions(a.turn, b.turn, t);
  out.scale = a.scale + (b.scale - a.scale) * t;
  out.side = a.side + (b.side - a.side) * t;
  out.back = a.back + (b.back - a.back) * t;
  out.stretch = a.stretch + (b.stretch - a.stretch) * t;
  out.fold = a.fold + (b.fold - a.fold) * t;
  // Only the hand at work has an elbow in the picture.
  out.elbow.forearm = b.elbow.forearm;
  out.elbow.end.copy(b.elbow.end);
  out.elbow.girth[0] = b.elbow.girth[0];
  out.elbow.girth[1] = b.elbow.girth[1];
}

/*
 * The GT3's wide glass on an upright phone is seen from 1.8 m, further than an arm is long. A straight arm to there is
 * a thin pole across half the picture. So there the hand is drawn larger, and the arm has an elbow above the hood: a
 * short forearm, and an upper arm that comes in from the lower corner on the arm's own side and grows towards the eye.
 */
const FAR_GLASS = {
  /** Hand and forearm, and the cloth on the glass: it outgrows what is wiped by 17 mm at each side (25 at the ends), 5 to 7 pixels there. */
  hand: 1.4,
  cloth: 1.25,
  /** Share of the way from the hand to the shoulder at which the elbow is, across and up the picture and in depth. */
  wipe: { x: 0.36, y: 0.42, z: 0.45 },
  spray: { x: 0.5, y: 0.36, z: 0.5 },
  /** The shoulders, outside the lower corners: shares of half the picture, and metres from the eye. */
  shoulder: { x: 1.3, y: -1.5, z: 0.5 },
  /** The larger hand with the bottle needs more room at the side, and there is some below the glass. */
  held: { aside: 0.2, x: 0.68, y: 0.7 },
  girth: [1.12, 1.2] as [number, number],
};
/** Without an arm: the GT3's hand and cloth nearer to real size, the turn of the hand, and what its wrist does (degrees). */
const ALONE = { hand: 1.3, cloth: 1.18, turn: 0.2, lean: 0.45, most: 0.55, back: -14, sleeve: -30, wristShare: 14 };
const farGlass = (aspect: number) => (aspect < 1 && carShape().cleanerPose === 'kneel' ? FAR_GLASS : null);

/** How much larger than on the glass itself the cloth at work is drawn. */
export const clothScale = (aspect: number): number => (farGlass(aspect) && HAND_STYLE !== 'arm' ? ALONE.cloth : farGlass(aspect)?.cloth) ?? 1;

/** Where the elbow and the shoulder of a far arm are, from the place of its hand (metres). `hand` is -1 for the left. */
function farArm(from: Vector3, share: { x: number; y: number; z: number }, hand: -1 | 1, { tan, aspect }: Picture): void {
  const { x, y, z } = FAR_GLASS.shoulder;
  shoulder.set(hand * x * tan * aspect * z, y * tan * z, -z);
  // On the picture, so that the bend is seen where it is meant to be at any distance.
  const near = -from.z + (z + from.z) * share.z;
  const hx = from.x / -from.z;
  const hy = from.y / -from.z;
  elbow.set((hx + (hand * x * tan * aspect - hx) * share.x) * near, (hy + (y * tan - hy) * share.y) * near, -near);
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
export function wipingHand(view: Matrix4, x: number, y: number, clothTurn: number, picture: Picture, out: HandPose): number {
  glassFrame(view, x, y, frame);
  const far = farGlass(picture.aspect);
  // So the forearm stays steep and crosses less of the glass.
  elbow.copy(RIGHT_ELBOW);
  elbow.x -= LEAN * Math.max(0, LEAN_FROM - frame.p.x);
  if (far) farArm(frame.p, far.wipe, 1, picture);
  v.copy(elbow).sub(frame.p);
  const arm = Math.atan2(v.dot(frame.right), Math.max(0.05, -v.dot(frame.up)));
  const alone = HAND_STYLE !== 'arm';
  // Nothing shows where the arm would come from: a relaxed hand, which turns a little with the side it is on.
  const free = alone ? clamp(ALONE.turn - (ALONE.lean * frame.p.x) / -frame.p.z, 0, ALONE.most) : clamp(arm * ARM_SHARE, -0.15, MAX_TURN);
  // Equal for a cloth turned by half a turn, so the hand never has to flip.
  const turn = free + CLOTH_SHARE * Math.sin(2 * (clothTurn - free));

  Y.copy(frame.right).multiplyScalar(-Math.sin(turn)).addScaledVector(frame.up, Math.cos(turn));
  Z.copy(frame.normal).multiplyScalar(Math.cos(TILT)).addScaledVector(Y, -Math.sin(TILT));
  Y.multiplyScalar(Math.cos(TILT)).addScaledVector(frame.normal, Math.sin(TILT));
  X.crossVectors(Y, Z);
  out.turn.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  out.scale = far ? (alone ? ALONE.hand : far.hand) : 1;
  // At the sides the back of the hand would look as if it hung outside the cloth: put it a little further in.
  out.position.copy(frame.p).addScaledVector(Z, (-PALM / 1000) * out.scale).addScaledVector(frame.right, -frame.normal.x * (alone ? 1.5 : 1) * INWARD);

  q.copy(out.turn).invert();
  aimArm(fromWrist(v.copy(elbow), out), WIPE_LIMITS, out);
  if (alone) still(HAND_STYLE === 'a' ? 0 : clamp(out.side, -ALONE.wristShare, ALONE.wristShare), HAND_STYLE === 'a' ? ALONE.back : ALONE.sleeve, out);
  out.fold = far && !alone ? 1 : 0;
  if (far && !alone) foldTo(v.length(), fromWrist(shoulder, out), far.girth, out);
  return turn;
}

/** A place in the camera's space as seen from the wrist of the wiping hand, in left-hand coordinates; `q` undoes its turn. */
function fromWrist(p: Vector3, hand: HandPose): Vector3 {
  p.sub(hand.position).applyQuaternion(q).multiplyScalar(1000 / hand.scale);
  return p.set(-p.x, p.y + WIPE_CENTRE, p.z);
}

/** The same for the hand on the bottle: in the bottle's millimetres, then in the hand's, whose wrist is at the origin. */
function fromGrip(p: Vector3, hand: HandPose): Vector3 {
  const b = BOTTLE_IN_HAND;
  v.copy(p).sub(hand.position).applyQuaternion(q).multiplyScalar(1000 / hand.scale);
  v.y += GRIP_HEIGHT;
  return side.set(
    b.o[0] + b.x[0] * v.x + b.y[0] * v.y + b.z[0] * v.z,
    b.o[1] + b.x[1] * v.x + b.y[1] * v.y + b.z[1] * v.z,
    b.o[2] + b.x[2] * v.x + b.y[2] * v.y + b.z[2] * v.z,
  );
}

/** A short arm as modelled. */
function still(side: number, back: number, out: HandPose): void {
  out.side = side;
  out.back = back;
  out.stretch = 0;
}

function foldTo(forearm: number, end: Vector3, girth: readonly [number, number], out: HandPose): void {
  out.stretch = 0;
  out.elbow.forearm = forearm;
  out.elbow.end.copy(end);
  out.elbow.girth[0] = girth[0];
  out.elbow.girth[1] = girth[1];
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
const shoulder = new Vector3();

/**
 * The left hand with the raised bottle: held below and to the left of the point (nearX, nearY), which follows
 * the aim softly, with the nozzle pointing exactly at the aim (x, y), both in mm on the glass. `scale` is the
 * size of the hand in its corner.
 */
export function sprayingHand(view: Matrix4, x: number, y: number, nearX: number, nearY: number, picture: Picture, scale: number, out: HandPose): void {
  const { tan, aspect } = picture;
  const far = farGlass(aspect);
  glassFrame(view, x, y, frame);
  target.copy(frame.p);
  glassFrame(view, nearX, nearY, frame);
  const depth = -frame.p.z;
  const px = frame.p.x / depth;
  const py = frame.p.y / depth;
  const wide = far ? FAR_GLASS.held : carShape().cleanerPose === 'kneel' ? WIDE_GLASS : undefined;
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
  const alone = HAND_STYLE !== 'arm';
  out.scale = scale * Math.min(1, near / 0.5) * (far ? (alone ? ALONE.hand : far.hand) : 1);
  v.set(NOZZLE_TIP[0], NOZZLE_TIP[1] - GRIP_HEIGHT, NOZZLE_TIP[2]).multiplyScalar(out.scale / 1000).applyQuaternion(out.turn);
  out.position.copy(nozzle).sub(v);

  q.copy(out.turn).invert();
  if (far) farArm(out.position, far.spray, -1, picture);
  aimArm(fromGrip(far ? elbow : LEFT_ELBOW, out), GRIP_LIMITS, out);
  if (alone) still(clamp(out.side, -25, 10), HAND_STYLE === 'a' ? 0 : clamp(out.back, -30, 30), out);
  out.fold = far && !alone ? 1 : 0;
  if (far && !alone) {
    const forearm = side.length();
    foldTo(forearm, fromGrip(shoulder, out), far.girth, out);
  }
}
