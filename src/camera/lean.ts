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
 * down. The view as it is fits the finger without any turn, so it can always stay: the eyes go on to the lean only as
 * far as the turn for it is slow and small, and wait otherwise. What the view is off from the lean goes away under the
 * moving finger, where nobody sees it, or once the finger is lifted.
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
const LOW: Size = { turn: 13 * DEG, near: 0.19, nearWide: 0.12 };
const KNEELING: Size = { turn: 11 * DEG, near: 0.19, nearWide: 0.1 };
/** What of it a squirt gets: the bottle needs not be near, and taps at changing places need a calm picture. */
const SPRAYING = 0.4;
/** And players who asked for reduced motion. */
export const CALM = 0.2;
/** Seconds the lean stays after a stroke and after a squirt, before it goes back. */
const STAY = { wipe: 0.5, spray: 0.9 } as const;
/** Time of each of the three equal filters in a row that everything goes through (s): soft at both ends, never past the end. */
const SOFT = 0.2;
/**
 * How far the glass may slip under a moving finger, for eyes and view to get to the lean: metres per second, and as a
 * share of what the finger does itself.
 */
const SLIP = { most: 0.1, share: 0.5 };
/** How fast it goes away without a finger (1/s, critically damped), and the eyes to the lean with one. */
const BACK = 5;
/** The view turns at most this fast for a finger that is held (radians/s), and gets there at this rate (radians/s²). */
const PACE = { most: 0.4, gain: 1.5 };
/** How far it turns at most from the view without lean, and the middle of the glass goes from its place on the screen (tangent);
 * for reduced motion this share of it. */
const STRAIN = { turn: 14 * DEG, shift: 0.11, calm: 0.35 };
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
 * Turns a pose so that it sees the point `p` along `ray`; of the two turns that do, the one nearer to its own. False
 * where none does: a place nearly below the eyes cannot be seen far to the side. Then it is as near as can be.
 */
export function aimAt(pose: Pose, p: Readonly<Vec3>, ray: Readonly<Ray>): boolean {
  const { position } = pose;
  const [dx, dy, dz] = [p.x - position.x, p.y - position.y, p.z - position.z];
  const up = ((dy / Math.hypot(dx, dy, dz)) * Math.hypot(1, ray.x, ray.y)) / Math.hypot(1, ray.y);
  const steep = Math.asin(Math.min(1, Math.max(-1, up)));
  const tilt = Math.atan(ray.y);
  const over = (steep < 0 ? -Math.PI : Math.PI) - steep;
  pose.pitch = (Math.abs(over - tilt - pose.pitch) < Math.abs(steep - tilt - pose.pitch) ? over : steep) - tilt;
  const yaw = Math.atan2(-dx, dz) - Math.atan2(ray.x, Math.cos(pose.pitch) - ray.y * Math.sin(pose.pitch));
  pose.yaw = yaw + 2 * Math.PI * Math.round((pose.yaw - yaw) / (2 * Math.PI));
  return Math.abs(up) <= 1;
}

function copy(from: Readonly<Pose>, to: Pose): void {
  to.position.x = from.position.x;
  to.position.y = from.position.y;
  to.position.z = from.position.z;
  to.yaw = from.yaw;
  to.pitch = from.pitch;
}

function add(pose: Pose, off: readonly number[]): void {
  pose.position.x += off[0]!;
  pose.position.y += off[1]!;
  pose.position.z += off[2]!;
  pose.yaw += off[3]!;
  pose.pitch += off[4]!;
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
  /** What the view is off from the lean (x, y, z, yaw, pitch), and how fast that changes. */
  private readonly off = [0, 0, 0, 0, 0];
  private readonly going = [0, 0, 0, 0, 0];
  /** The view of the step before, and one that is tried. */
  private readonly before: Pose = { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 };
  private readonly trial: Pose = { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 };
  /** How fast it turned for the finger in the step before (radians/s). */
  private pace = 0;
  /** What the finger holds, and how far it has gone since the last step. */
  private held = false;
  private readonly under: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly finger: Ray = { x: 0, y: 0 };
  /** On the screen, as a tangent. */
  private way = 0;
  /** The turn has let go of a little in the last step. */
  private slid = false;
  private wide = false;
  private calm = false;
  private readonly spot: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly ray: Ray = { x: 0, y: 0 };
  private readonly at: GlassPoint = { x: 0, y: 0 };
  private readonly middle: Vec3 = { x: 0, y: 0, z: 0 };

  /** A hand is on the glass, or was a moment ago. */
  get busy(): boolean {
    return this.since < STAY[this.action];
  }

  /** Upright, as the player lands or once he is off. */
  reset(rest: Readonly<Pose>): void {
    this.much.set(0);
    this.since = Infinity;
    this.off.fill(0);
    this.going.fill(0);
    this.pace = 0;
    this.held = false;
    this.way = 0;
    this.put(rest);
  }

  /** What was done on the glass in this step, for the next one. */
  work({ action, aim, finger, under }: Readonly<Work>): void {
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
      const moved = this.held ? Math.hypot(finger.x - this.finger.x, finger.y - this.finger.y) : 0;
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
    this.calm = calm;
    const { busy } = this;
    this.since += dt;
    this.x.step(this.aim.x, dt);
    this.y.step(this.aim.y, dt);
    this.much.step(busy ? (this.action === 'spray' ? SPRAYING : 1) * (calm ? CALM : 1) : 0, dt);
    const { pose, before, off, going } = this;
    copy(pose, before);
    this.put(rest);
    const e = Math.exp(-BACK * dt);
    if (!this.held) {
      for (let i = 0; i < 5; i++) {
        const a = going[i]! + BACK * off[i]!;
        off[i] = (off[i]! + a * dt) * e;
        going[i] = a * e - BACK * off[i]!;
      }
      add(pose, off);
      this.pace = 0;
    } else {
      // Where the eyes would go: to the lean, and what they are off from it goes away.
      const [x, y, z] = [0, 1, 2].map((i) => (off[i]! + (going[i]! + BACK * off[i]!) * dt) * e) as [number, number, number];
      const { position } = pose;
      this.follow(rest, position.x + x, position.y + y, position.z + z, dt);
      this.slip(rest, dt);
      const { trial } = this;
      const now = [trial.position.x - position.x, trial.position.y - position.y, trial.position.z - position.z, trial.yaw - pose.yaw, trial.pitch - pose.pitch];
      for (let i = 0; i < 5; i++) {
        going[i] = (now[i]! - off[i]!) / dt;
        off[i] = now[i]!;
      }
      copy(trial, pose);
    }
    this.slid = this.way > 0;
    this.way = 0;
  }

  /** Puts `trial` as far from the last view towards these eyes as it can be with the finger on its place and a calm view. */
  private follow(rest: Readonly<Pose>, x: number, y: number, z: number, dt: number): void {
    const { before, trial, under, finger } = this;
    const from = before.position;
    const strained = this.strain(rest, before);
    const most = Math.min(PACE.most, this.pace + PACE.gain * dt);
    const turn = () => Math.hypot(trial.yaw - before.yaw, trial.pitch - before.pitch) / dt;
    const fits = (share: number): boolean => {
      copy(before, trial);
      trial.position.x += (x - from.x) * share;
      trial.position.y += (y - from.y) * share;
      trial.position.z += (z - from.z) * share;
      if (!aimAt(trial, under, finger)) return false;
      const now = this.strain(rest, trial);
      // Slower towards the end of what is allowed, and never past it; back from there always.
      return turn() <= most && (now <= strained || now - strained <= Math.max(0, 1 - strained) * BACK * dt);
    };
    if (!fits(1)) {
      let [low, high] = [0, 1];
      for (let i = 0; i < 7; i++) {
        const share = (low + high) / 2;
        if (fits(share)) low = share;
        else high = share;
      }
      if (low === 0 || !fits(low)) copy(before, trial);
    }
    this.pace = turn();
  }

  /**
   * Under a moving finger `trial` comes nearer to the lean, eyes and turn at once: each alone would push the glass out
   * of the picture, and the view would stay with the last place for as long as the finger is down.
   */
  private slip(rest: Readonly<Pose>, dt: number): void {
    if (this.way === 0) return;
    const { pose, before, trial, under, finger, ray } = this;
    const far = Math.hypot(under.x - trial.position.x, under.y - trial.position.y, under.z - trial.position.z);
    rayTo(pose, under, ray);
    const all = Math.hypot(ray.x - finger.x, ray.y - finger.y) * far;
    const most = Math.min(SLIP.most * dt, SLIP.share * this.way * far);
    let share = Math.min(1 - Math.exp(-BACK * dt), most / Math.max(all, 1e-6));
    const { x, y, z } = trial.position;
    const { yaw, pitch } = trial;
    const strained = Math.max(1, this.strain(rest, trial));
    const turn = () => Math.hypot(trial.yaw - before.yaw, trial.pitch - before.pitch);
    const pace = Math.max(PACE.most * dt, turn());
    for (let i = 0; i < 6; i++, share /= 2) {
      trial.position.x = x + (pose.position.x - x) * share;
      trial.position.y = y + (pose.position.y - y) * share;
      trial.position.z = z + (pose.position.z - z) * share;
      trial.yaw = yaw + (pose.yaw - yaw) * share;
      trial.pitch = pitch + (pose.pitch - pitch) * share;
      if (turn() <= pace && this.strain(rest, trial) <= strained) return;
    }
    trial.position.x = x;
    trial.position.y = y;
    trial.position.z = z;
    trial.yaw = yaw;
    trial.pitch = pitch;
  }

  /** How near a view is to the furthest that is allowed: 1 there. */
  private strain(rest: Readonly<Pose>, pose: Readonly<Pose>): number {
    this.at.x = GLASS_UV_SIZE.u * 500;
    this.at.y = GLASS_UV_SIZE.v * 500;
    glassPlace(this.at, this.middle);
    const { x, y } = rayTo(rest, this.middle, this.ray);
    rayTo(pose, this.middle, this.ray);
    const most = this.calm ? STRAIN.calm : 1;
    return Math.max(Math.hypot(pose.yaw - rest.yaw, pose.pitch - rest.pitch) / STRAIN.turn, Math.hypot(this.ray.x - x, this.ray.y - y) / STRAIN.shift) / most;
  }

  /** The lean for the place worked at. */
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
  }
}
