import { HOOD_BOB, STAND_BOB, bobOffset } from './bob.ts';
import { framingDistance, project } from './framing.ts';
import { jumpPose, onCar } from './jump.ts';
import type { RoundPhase } from '../round/phase.ts';
import type { Stance } from '../round/round.ts';
import { stumbled } from './stumble.ts';
import type { Look } from './look.ts';
import { applyDrag } from './look.ts';
import { DEG, lerp, smoothstep } from './math.ts';
import type { Vec3 } from './math.ts';
import type { Pose } from './pose.ts';
import { STAND_TARGET, hoodPoseAt, standingPose } from './pose.ts';
import { carShape } from '../cars/current.ts';
import { hoodLowOf } from './hood-view.ts';
import { Lean } from './lean.ts';
import type { Work } from './lean.ts';

export type Phase = 'standing' | 'hood' | 'jumping';

/** Vertical field of view in degrees for landscape (see `fovFor`). */
export const FOV_Y = 60;

/**
 * Vertical field of view in degrees for a screen aspect: 60 when landscape or square; in portrait the
 * vertical FOV that gives a 50 degree horizontal FOV (never below 60).
 */
export function fovFor(aspect: number): number {
  if (aspect >= 1) return FOV_Y;
  const v = (2 * Math.atan(Math.tan(25 * DEG) / aspect)) / DEG;
  return Math.max(FOV_Y, v);
}
/** Fraction of the limiting screen dimension the glass should fill on the hood (spec: at least 0.85). */
export const HOOD_FILL = 0.9;
const BOB_FADE_IN = 0.4;
/** While a hand works the head is still: seconds for the sway to go, and to come back. */
const HUSH = { go: 0.25, come: 1.5 };
/** How much of the way to the arriving car the narrowest view turns, and how long it takes to turn there (s). */
const WATCH = 0.6;
const WATCH_TIME = 0.8;
/** The turn after the leaving car: on wide and on narrow screens, and how long it takes (s). */
const AFTER = { wide: 118 * DEG, narrow: 138 * DEG, time: 2.4 };
/** What is left of the player's own look after each step of that turn. */
const FADE_LOOK = 0.95;

export interface Glass {
  /** Points on the glass outline. */
  outline: Vec3[];
  center: Vec3;
}

/**
 * Hood pose for a screen aspect: looks down at the glass from far enough to frame all of it. `low`: how far below the
 * middle of an upright screen the glass sits (see `hoodLowOf`).
 */
export function hoodPoseFor(glass: Glass, aspect: number, fovY = fovFor(aspect), low = hoodLowOf(carShape())): Pose {
  const base = (d: number) => hoodPoseAt(glass.center, d);
  const tanHalf = Math.tan((fovY * DEG) / 2);
  // Only an upright screen has room above and below the glass.
  const down = aspect < 1 ? low : 0;
  // The position follows from the distance along the hood view direction; the camera is then tilted by
  // `tilt` so the projected glass is centred vertically (perspective shifts it off the screen centre).
  let tilt = 0;
  let distance = 1;
  for (let i = 0; i < 4; i++) {
    const viewAt = (d: number) => {
      const p = base(d);
      return { position: p.position, yaw: p.yaw, pitch: p.pitch + tilt, fovY, aspect };
    };
    distance = framingDistance({ points: glass.outline, target: glass.center, viewAt, fill: HOOD_FILL });
    let lo = Infinity;
    let hi = -Infinity;
    for (const pt of glass.outline) {
      const q = project(viewAt(distance), pt);
      if (q) {
        lo = Math.min(lo, q.y);
        hi = Math.max(hi, q.y);
      }
    }
    if (Number.isFinite(lo)) tilt += Math.atan(((lo + hi) / 2 + down) * tanHalf);
  }
  const p = base(distance);
  return { position: p.position, yaw: p.yaw, pitch: p.pitch + tilt };
}

/**
 * Pose state machine of the first-person camera: standing with look-around, the jump arc and the
 * fixed hood view. Pure (no Three.js): `update` runs on the fixed step, `sample` interpolates.
 */
export class CameraController {
  private phase: Phase = 'standing';
  private look: Look = { yaw: 0, pitch: 0 };
  /** Turn towards the arriving or leaving car; the player's own look comes on top. */
  private lead = 0;
  private leaving = false;
  /** The player has turned the view himself while the car leaves: it is his from then on. */
  private taken = false;
  /** On the hood: how far the player leans to where the hand works. */
  private readonly leaning = new Lean();
  /** No turn after the leaving car, no nod with the steps up to it, and hardly any lean (reduced motion). */
  calm = false;
  private jumpFrom: Pose = standingPose();
  private jumpTo: Pose = standingPose();
  private standing: Pose = standingPose();
  private jumpT = 0;
  private stumble: number | null = null;
  /** How much the player is on the car, 0 beside it to 1 on the hood, now and one step earlier. */
  private board = 0;
  private prevBoard = 0;
  private jumpTarget: 'standing' | 'hood' = 'hood';
  private clock = 0;
  private settled = 0;
  /** How much of the sway is left, 0 to 1. */
  private sway = 1;
  private aspect = 1;
  private hood: Pose;
  private prev: Pose;
  private curr: Pose;

  private glass: Glass;

  constructor(glass: Glass) {
    this.glass = glass;
    this.hood = hoodPoseFor(glass, this.aspect);
    this.leaning.reset(this.hood);
    this.curr = this.compute();
    this.prev = this.curr;
  }

  get currentPhase(): Phase {
    return this.phase;
  }

  /** The pose of the last update, without interpolation. */
  get view(): Readonly<Pose> {
    return this.curr;
  }

  /** As at the start, for the next stop: the same inputs then see the same views. */
  reset(): void {
    this.phase = 'standing';
    this.look = { yaw: 0, pitch: 0 };
    this.stumble = null;
    this.lead = 0;
    this.leaning.reset(this.hood);
    this.leaving = this.taken = false;
    this.clock = this.settled = this.board = this.prevBoard = 0;
    this.curr = this.prev = this.compute();
  }

  /** The glass of another car: for the hood views from now on. To be called between stops. */
  frame(glass: Glass): void {
    this.glass = glass;
    this.hood = hoodPoseFor(glass, this.aspect);
    this.standing = standingPose(this.aspect);
    this.reset();
  }

  setAspect(aspect: number): void {
    if (Math.abs(aspect - this.aspect) < 1e-6) return;
    this.aspect = aspect;
    this.hood = hoodPoseFor(this.glass, aspect);
    this.leaning.reset(this.hood);
    this.standing = standingPose(aspect);
    if (this.phase === 'jumping') {
      // Re-target the running jump to the poses for the new aspect, keeping its progress.
      const standingNow = { position: this.standing.position, yaw: this.standing.yaw + this.look.yaw, pitch: this.standing.pitch + this.look.pitch };
      const toHood = this.jumpTarget === 'hood';
      this.jumpFrom = toHood ? standingNow : this.hood;
      this.jumpTo = toHood ? this.hood : this.standing;
    }
    this.curr = this.prev = this.compute();
  }

  /**
   * Fixed step, before `update`: where the round says the player is. It starts and ends the jumps; the
   * camera only draws them.
   */
  follow(stance: Stance): void {
    this.stumble = stance.at === 'standing' ? stance.stumble : null;
    if (stance.at === 'jumping') {
      if (this.phase !== 'jumping') {
        this.jumpFrom = this.basePose();
        this.jumpTarget = stance.to;
        this.jumpTo = stance.to === 'hood' ? this.hood : this.standing;
        this.phase = 'jumping';
      }
      this.jumpT = stance.progress;
    } else if (this.phase !== stance.at) {
      this.phase = stance.at;
      this.leaning.reset(this.hood);
      if (this.phase === 'standing') this.look = { yaw: 0, pitch: 0 };
      this.settled = 0;
    }
  }

  /**
   * Fixed step, before `follow`: the middle of the car is at `car`, `t` seconds into a phase of the round. A narrow
   * view would only see it arrive from close by, so it turns towards it, and is back at rest when the car stands.
   * When the car leaves, every view turns after it and lets go of the player's own look, or the way out would be
   * behind him. Once a fixed step.
   */
  watch(phase: RoundPhase, t: number, car: { x: number; z: number }): void {
    const narrow = Math.min(1, Math.max(0, 1 - this.aspect) / 0.5);
    if (phase === 'arriving' && car.z > 0) {
      const { x, z } = this.standing.position;
      /** Direction of the point one looks at, on the car with its middle there. */
      const towards = (px: number, pz: number) => Math.atan2(x - STAND_TARGET.x - px, STAND_TARGET.z + pz - z);
      this.lead = (towards(car.x, car.z) - towards(0, 0)) * WATCH * narrow * smoothstep(Math.min(1, t / WATCH_TIME));
    } else if (phase !== 'leaving' && phase !== 'over') this.lead = 0;
    if (phase === 'leaving') this.turnAfter(t, narrow);
    else if (phase !== 'over') this.taken = false;
    this.leaving = phase === 'leaving';
  }

  private turnAfter(t: number, narrow: number): void {
    if (this.calm || this.taken) return;
    const k = Math.min(1, t / AFTER.time);
    // Even speed, with a soft first and last quarter.
    const way = k < 0.25 ? 2 * k * k : k > 0.75 ? 0.75 - 2 * (1 - k) * (1 - k) : k - 0.125;
    this.lead = (lerp(AFTER.wide, AFTER.narrow, narrow) * way) / 0.75;
    this.look = { yaw: this.look.yaw * FADE_LOOK, pitch: this.look.pitch * FADE_LOOK };
  }

  /** Drag deltas in pixels. Turns the view in the standing pose only. */
  drag(dx: number, dy: number, screenWidth: number): void {
    if (this.phase !== 'standing') return;
    if (this.leaving) this.taken = true;
    this.look = applyDrag(this.look, dx, dy, screenWidth);
  }

  /** On the hood, after `update` and what the tools did: the place they are at, for the lean of the next step. */
  work(work: Readonly<Work>): void {
    if (this.phase === 'hood') this.leaning.work(work, Math.tan((fovFor(this.aspect) * DEG) / 2));
  }

  /** The view on the hood without the sway of the head: what the finger is held on. In the world, not in the plan. */
  get still(): Readonly<Pose> {
    return this.leaning.pose;
  }

  update(dt: number): void {
    this.prev = this.curr;
    this.clock += dt;
    if (this.phase === 'hood') this.leaning.step(dt, this.hood, this.aspect >= 1, this.calm);
    if (this.phase !== 'jumping') this.settled += dt;
    const works = this.phase === 'hood' && this.leaning.busy;
    this.sway = Math.min(1, Math.max(0, this.sway + (works ? -dt / HUSH.go : dt / HUSH.come)));
    this.curr = this.compute();
    this.prevBoard = this.board;
    if (this.phase !== 'jumping') this.board = this.phase === 'hood' ? 1 : 0;
    else this.board = onCar(this.jumpTarget, this.jumpT);
  }

  /**
   * How much of the car's movement the view takes over, 0 to 1, between the last two updates. Poses are in
   * the car's coordinates: whatever lifts the car is added to the camera when it is placed.
   */
  boarding(alpha: number): number {
    return lerp(this.prevBoard, this.board, alpha);
  }

  /** Interpolated camera pose between the last two updates. */
  sample(alpha: number): Pose {
    const a = this.prev;
    const b = this.curr;
    return {
      position: {
        x: lerp(a.position.x, b.position.x, alpha),
        y: lerp(a.position.y, b.position.y, alpha),
        z: lerp(a.position.z, b.position.z, alpha),
      },
      yaw: lerp(a.yaw, b.yaw, alpha),
      pitch: lerp(a.pitch, b.pitch, alpha),
    };
  }

  /**
   * -1 where the box is on the left of the car and the pose is mirrored on its way into the world. The head's sway is
   * not to be mirrored: the glass is not, and the same finger has to touch the same place of it.
   */
  side: 1 | -1 = 1;

  /** Pose without head bob. */
  private basePose(): Pose {
    if (this.phase === 'jumping') return jumpPose(this.jumpFrom, this.jumpTo, this.jumpT, this.calm);
    if (this.phase === 'hood') {
      const { position, yaw, pitch } = this.leaning.pose;
      return { position: { x: this.side * position.x, y: position.y, z: position.z }, yaw: this.side * yaw, pitch };
    }
    const s = this.standing;
    return { position: s.position, yaw: s.yaw + this.look.yaw + this.lead, pitch: s.pitch + this.look.pitch };
  }

  private compute(): Pose {
    const base = this.basePose();
    if (this.phase === 'jumping') return base;
    if (this.stumble !== null) return stumbled(base, this.stumble);
    // Soft at both ends.
    const weight = Math.min(1, this.settled / BOB_FADE_IN) * this.sway * this.sway * (3 - 2 * this.sway);
    const o = bobOffset(this.clock, this.phase === 'hood' ? HOOD_BOB : STAND_BOB, weight);
    return { position: { x: base.position.x + this.side * o.x, y: base.position.y + o.y, z: base.position.z + o.z }, yaw: base.yaw, pitch: base.pitch };
  }
}
