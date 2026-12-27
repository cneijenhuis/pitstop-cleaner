import { carShape } from '../cars/current.ts';
import { newSurface, surfaceAt } from '../scene/glass-surface.ts';
import { GLASS_UV_SIZE } from '../scene/windscreen.ts';
import type { GlassPoint } from '../tools/glass-hit.ts';
import type { Pose } from './pose.ts';
import { DEG } from './math.ts';
import type { Vec3 } from './math.ts';

/*
 * How the player leans over the hood to where the hand works: the eyes move over to that side and nearer to it, and
 * the view turns so that the place worked at keeps its point on the screen. Pure; poses are in the car's coordinates.
 *
 * Two things keep the finger on its place. The pose for a smoothed place of work holds that place where the resting
 * view has it. What is left between this and the finger is made up by a turn, exactly, for as long as the finger is
 * down; it goes away again under the moving finger, where nobody sees it, or once the finger is lifted.
 */

/**
 * The largest lean. To the side it is given by the turn it brings with it (radians), at the edge of the glass: so he
 * leans far over to a far place, and hardly to one low before him, where the same way would whirl the view round.
 * Towards the place it is a share of the way there, on an upright and on a wide screen, which has no room to spare.
 */
interface Size {
  turn: number;
  near: number;
  nearWide: number;
}
const LOW: Size = { turn: 12 * DEG, near: 0.17, nearWide: 0.12 };
const KNEELING: Size = { turn: 9 * DEG, near: 0.17, nearWide: 0.1 };
/** What of it a squirt gets: the bottle needs not be near, and taps at changing places need a calm picture. */
const SPRAYING = 0.4;
/** And players who asked for reduced motion. */
export const CALM = 0.2;
/** Seconds the lean stays after a stroke and after a squirt, before it goes back. */
const STAY = { wipe: 0.5, spray: 0.9 } as const;
/** Time of each of the three equal filters in a row that everything goes through (s): soft at both ends, never past the end. */
const SOFT = 0.2;
/** Way of the finger, as a share of the height of the screen, over which the turn that held it goes away. */
const LET_GO = 0.3;
/** And how fast at most (radians/s): a few mm on the glass in a step, should the finger have just stopped. */
const UNSEEN = 0.11;
/** How fast it goes away without a finger (1/s, critically damped). */
const BACK = 5;

/** A point on the screen as tangents of the angles from its middle: to the right and up. */
export interface Ray {
  x: number;
  y: number;
}

/** What the hands do on the glass, after each step. */
export interface Work {
  /** Null while no tool is on the glass. */
  action: 'wipe' | 'spray' | null;
  /** Where the tool is. */
  aim: GlassPoint | null;
  /** The finger that holds the cloth, and the place it touches as `Lean.pose` shows it. */
  finger: Ray | null;
  under: GlassPoint | null;
}

const AXES = ['x', 'y', 'z'] as const;
const surface = newSurface();
/** The point of the glass in the car's coordinates. */
export function glassPlace(at: GlassPoint, out: Vec3): Vec3 {
  surfaceAt(at.x, at.y, 0, surface);
  out.x = surface.px;
  out.y = surface.py;
  out.z = surface.pz;
  return out;
}

/** The ray from a pose to a point. */
export function rayTo({ position, yaw, pitch }: Readonly<Pose>, p: Readonly<Vec3>, out: Ray): Ray {
  const [dx, dy, dz] = [p.x - position.x, p.y - position.y, p.z - position.z];
  const flat = dz * Math.cos(yaw) - dx * Math.sin(yaw);
  const ahead = flat * Math.cos(pitch) + dy * Math.sin(pitch);
  out.x = (-dx * Math.cos(yaw) - dz * Math.sin(yaw)) / ahead;
  out.y = (dy * Math.cos(pitch) - flat * Math.sin(pitch)) / ahead;
  return out;
}

/**
 * Turns a pose so that it sees the point `p` along `ray`. No turn does it for a place nearly below the eyes that is seen
 * far to the side: then the eyes move by what is missing, a few centimetres.
 */
export function aimAt(pose: Pose, p: Readonly<Vec3>, ray: Readonly<Ray>): void {
  const { position } = pose;
  const [dx, dy, dz] = [p.x - position.x, p.y - position.y, p.z - position.z];
  const far = Math.hypot(dx, dy, dz);
  const long = Math.hypot(1, ray.x, ray.y);
  const up = ((dy / far) * long) / Math.hypot(1, ray.y);
  pose.pitch = Math.asin(Math.min(1, Math.max(-1, up))) - Math.atan(ray.y);
  const [cos, sin] = [Math.cos(pose.pitch), Math.sin(pose.pitch)];
  const ahead = cos - ray.y * sin;
  pose.yaw = Math.atan2(-dx, dz) - Math.atan2(ray.x, ahead);
  if (Math.abs(up) <= 1) return;
  const [cy, sy] = [Math.cos(pose.yaw), Math.sin(pose.yaw)];
  const k = far / long;
  position.x = p.x + k * (sy * ahead + cy * ray.x);
  position.y = p.y - k * (sin + ray.y * cos);
  position.z = p.z - k * (cy * ahead - sy * ray.x);
}

/** Three equal low passes in a row, exact for a value that keeps still during the step. */
class Soft {
  private a = 0;
  private b = 0;
  value = 0;

  set(v: number): void {
    this.a = this.b = this.value = v;
  }

  step(to: number, dt: number): void {
    const u = dt / SOFT;
    const e = Math.exp(-u);
    const [a, b, c] = [this.a - to, this.b - to, this.value - to];
    this.a = to + a * e;
    this.b = to + (b + a * u) * e;
    this.value = to + (c + b * u + (a * u * u) / 2) * e;
  }
}

export class Lean {
  /** The view on the hood with the lean. */
  readonly pose: Pose = { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 };
  /** The place worked at, softly, and how far he leans there. */
  private readonly x = new Soft();
  private readonly y = new Soft();
  private readonly much = new Soft();
  private readonly aim: GlassPoint = { x: 0, y: 0 };
  private action: 'wipe' | 'spray' = 'wipe';
  private since = Infinity;
  /** The turn that keeps the finger on its place, and how fast it changes (radians, 1/s). */
  private yaw = 0;
  private pitch = 0;
  /** What the eyes had to move for that. */
  private readonly moved: Vec3 = { x: 0, y: 0, z: 0 };
  private yawing = 0;
  private pitching = 0;
  /** What the finger holds, and how far it has gone since the last step. */
  private held = false;
  private readonly under: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly finger: Ray = { x: 0, y: 0 };
  private way = 0;
  /** The turn has let go of a little in the last step. */
  private slid = false;
  private wide = false;
  private readonly spot: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly ray: Ray = { x: 0, y: 0 };
  private readonly at: GlassPoint = { x: 0, y: 0 };

  /** Upright, as the player lands or once he is off. */
  reset(rest: Readonly<Pose>): void {
    this.much.set(0);
    this.since = Infinity;
    this.yaw = this.pitch = this.yawing = this.pitching = 0;
    this.moved.x = this.moved.y = this.moved.z = 0;
    this.held = false;
    this.way = 0;
    this.put(rest);
  }

  /** What was done on the glass in this step, for the next one. `height`: half that of the picture as a tangent. */
  work({ action, aim, finger, under }: Readonly<Work>, height: number): void {
    if (action && aim) {
      this.aim.x = aim.x;
      this.aim.y = aim.y;
      this.action = action;
      this.since = 0;
      // Nothing to move over from while upright.
      if (this.much.value < 0.004) {
        this.x.set(aim.x);
        this.y.set(aim.y);
      }
    }
    const holds = finger !== null && under !== null;
    if (holds) {
      const moved = this.held ? Math.hypot(finger.x - this.finger.x, finger.y - this.finger.y) / (2 * height) : 0;
      // Resting, it holds the place it first had: measured anew each time, small errors would add up.
      if (!this.held || moved > 0 || this.slid) glassPlace(under, this.under);
      this.way += moved;
      this.finger.x = finger.x;
      this.finger.y = finger.y;
    }
    this.held = holds;
  }

  /** One step from `rest`, the view without any lean. */
  step(dt: number, rest: Readonly<Pose>, wide: boolean, calm: boolean): void {
    this.wide = wide;
    const busy = this.since < STAY[this.action];
    this.since += dt;
    this.x.step(this.aim.x, dt);
    this.y.step(this.aim.y, dt);
    this.much.step(busy ? (this.action === 'spray' ? SPRAYING : 1) * (calm ? CALM : 1) : 0, dt);
    const { pose, moved } = this;
    const { position } = pose;
    this.put(rest);
    // It stays as it was for a moment: what is needed of it is found anew while the finger is down.
    const gone = Math.exp(-BACK * dt);
    for (const c of AXES) position[c] += moved[c] = moved[c] * gone;
    if (this.held) {
      const [yaw, pitch] = [pose.yaw - this.yaw, pose.pitch - this.pitch];
      const [yawBefore, pitchBefore] = [this.yaw, this.pitch];
      const { x, y, z } = position;
      aimAt(pose, this.under, this.finger);
      moved.x += position.x - x;
      moved.y += position.y - y;
      moved.z += position.z - z;
      const [a, b] = [pose.yaw - yaw, pose.pitch - pitch];
      const keep = Math.max(Math.exp(-this.way / LET_GO), 1 - (UNSEEN * dt) / (Math.hypot(a, b) || 1));
      this.yaw = a * keep;
      this.pitch = b * keep;
      pose.yaw = yaw + this.yaw;
      pose.pitch = pitch + this.pitch;
      this.yawing = (this.yaw - yawBefore) / dt;
      this.pitching = (this.pitch - pitchBefore) / dt;
    } else {
      const e = Math.exp(-BACK * dt);
      const [a, b] = [this.yawing + BACK * this.yaw, this.pitching + BACK * this.pitch];
      pose.yaw -= this.yaw;
      pose.pitch -= this.pitch;
      this.yaw = (this.yaw + a * dt) * e;
      this.pitch = (this.pitch + b * dt) * e;
      this.yawing = a * e - BACK * this.yaw;
      this.pitching = b * e - BACK * this.pitch;
      pose.yaw += this.yaw;
      pose.pitch += this.pitch;
    }
    this.slid = this.way > 0;
    this.way = 0;
  }

  /** The pose for the place worked at, with the turn that there is. */
  private put(rest: Readonly<Pose>): void {
    const { pose, spot, at } = this;
    const much = this.much.value;
    Object.assign(pose.position, rest.position);
    pose.yaw = rest.yaw;
    pose.pitch = rest.pitch;
    if (much > 1e-5) {
      const [w, h] = [GLASS_UV_SIZE.u * 500, GLASS_UV_SIZE.v * 500];
      at.x = this.x.value;
      at.y = this.y.value;
      glassPlace(at, spot);
      rayTo(rest, spot, this.ray);
      const size = carShape().cleanerPose === 'kneel' ? KNEELING : LOW;
      // The middle is near enough as it is, and leaning there would push both edges out of the picture.
      const off = Math.tanh(1.4 * ((at.x - w) / w) ** 2 + 0.7 * ((at.y - h) / h) ** 2);
      const near = (this.wide ? size.nearWide : size.near) * off * much;
      const { position } = pose;
      // Right on the glass is the car's -x.
      const side = Math.tan((size.turn * (at.x - w)) / w) * Math.max(0, spot.z - position.z) * much;
      position.x += (spot.x - position.x) * near - side;
      position.y += (spot.y - position.y) * near;
      position.z += (spot.z - position.z) * near;
      aimAt(pose, spot, this.ray);
    }
    pose.yaw += this.yaw;
    pose.pitch += this.pitch;
  }
}
