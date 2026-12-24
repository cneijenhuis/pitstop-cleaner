import { CylinderGeometry, MeshStandardMaterial } from 'three';
import type { BufferGeometry } from 'three';
import type { RoundPhase } from '../round/phase.ts';
import { patHeight, through } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import { boneMesh, setBone } from './bones.ts';
import type { BoneMesh } from './bones.ts';
import { BODY_BONES, BODY_ORIGINS, CHANNELS, CLOSED, GRASP, HAND, HIP, JOINT, LEAN, LOOK, PALM, STEP, STEP_SIZE, TWIST, mirrorPose, poseBody } from './crew-body.ts';
import { createCrewSheet } from './crew-kit.ts';
import { CONTROL_OUT, FUEL_PAT, FUEL_WAIT, NEW_END, OLD_END, PAT_POINT, PEOPLE, POSES, REACH, WATCHERS, besideWheel, controlKeys, fuelKeys, mechanicKeys } from './crew-plan.ts';
import type { BoardAt, Grip, GunAt, Key, NozzleAt, WheelAt } from './crew-plan.ts';
import { Shape, addBody } from './crew-shape.ts';
import { WHEEL_DOWN } from '../round/stop-plan.ts';
import { box, colored, limb } from './geo.ts';
import { CORNERS, facing } from './wheels.ts';
import { GARAGE } from '../sides.ts';
import type { WheelPlace, Wheels } from './wheels.ts';

/*
 * The crew as one mesh: four wheel mechanics, the one who refuels, the car controller, one with an extinguisher and
 * two of the team at the garage, with their tools and the hose. `show` draws any moment of a stop directly.
 */

const MECHANICS = 4;
const FUEL_MAN = 4;
const CONTROLLER = 5;
/** The first of those who keep their place. */
const WATCHER = 6;
export const FIGURES = PEOPLE.length;
/** Bones of the tools follow those of the figures: guns, nozzle, board, extinguisher, hose. */
export const GUN = FIGURES * BODY_BONES;
export const NOZZLE = GUN + MECHANICS;
export const BOARD = NOZZLE + 1;
export const EXTINGUISHER = BOARD + 1;
export const HOSE = EXTINGUISHER + 1;
export const HOSE_BONES = 14;

/**
 * The fuel man, his nozzle and the hose are worked out as if the garages were on the left of the car (-x), and
 * turned over (1) or not (-1) when they are drawn.
 */
const OVER = GARAGE as number;
/** The hose hangs from the arm of the fuel rig. */
const HOSE_FROM = [-2.0, 2.4, 0.3] as const;
export const HOSE_TOP: readonly [number, number, number] = [-OVER * HOSE_FROM[0], HOSE_FROM[1], HOSE_FROM[2]];

const DARK = 0x20262b;
const STEEL = 0x858e93;
const YELLOW = 0xf0b020;
const PAPER = 0xd8d8d0;
const GREY = 0x4a5257;

/** An air gun around the tip of its socket, pointing along +z, with a grip below. */
const gunGeometry = (): BufferGeometry[] => [
  colored(limb([0, 0, -0.1], [0, 0, 0], 0.03, 10), YELLOW),
  colored(limb([0, 0, -0.17], [0, 0, -0.1], 0.042, 10), STEEL),
  colored(limb([0, 0, -0.34], [0, 0, -0.17], 0.06, 10), DARK),
  colored(limb([0, 0, -0.37], [0, 0, -0.34], 0.045, 10), YELLOW),
  colored(box(0.036, 0.15, 0.052, 0, -0.105, -0.28), DARK),
  colored(box(0.05, 0.02, 0.09, 0, -0.18, -0.28), STEEL),
];

/** The nozzle around its tip, pointing along +z: a drum that locks on the port, and a bar for both hands across it. */
const nozzleGeometry = (): BufferGeometry[] => [
  colored(limb([0, 0, -0.12], [0, 0, 0], 0.045, 14), STEEL),
  colored(limb([0, 0, -0.27], [0, 0, -0.12], 0.078, 16), GREY),
  colored(limb([0, 0, -0.3], [0, 0, -0.27], 0.086, 16), YELLOW),
  colored(limb([0, 0, -0.62], [0, 0, -0.3], 0.036, 10), DARK),
  colored(limb([-0.17, 0, -0.43], [0.17, 0, -0.43], 0.017, 8), DARK),
];

/** How far the middle of the sign is from the place where the board is held. */
export const SIGN = 1.7;
/** The board on its pole, around the place where it is held: the pole along +z, a bright arrow on either side. */
function boardGeometry(): BufferGeometry[] {
  const parts = [
    colored(limb([0, 0, -0.35], [0, 0, SIGN - 0.17], 0.013, 8), PAPER),
    colored(limb([0, 0, -0.36], [0, 0, -0.1], 0.018, 8), DARK),
    colored(box(0.34, 0.012, 0.42, 0, 0, SIGN), 0xf0b020),
    colored(box(0.31, 0.016, 0.39, 0, 0, SIGN), 0x101416),
    colored(box(0.055, 0.02, 0.16, 0, 0, SIGN + 0.06), PAPER),
  ];
  // The head of the arrow, towards the pole.
  for (const s of [-1, 1]) parts.push(colored(box(0.045, 0.02, 0.16, 0, 0, 0).rotateY(s * 0.72).translate(s * 0.045, 0, SIGN - 0.045), PAPER));
  return parts;
}

/** A yellow extinguisher, standing, around the grip on its top, with a short hose and horn. */
const extinguisherGeometry = (): BufferGeometry[] => [
  colored(limb([0, -0.55, 0], [0, -0.13, 0], 0.075, 14), YELLOW),
  colored(limb([0, -0.13, 0], [0, -0.09, 0], 0.052, 12), YELLOW),
  colored(limb([0, -0.4, 0], [0, -0.28, 0], 0.0765, 14), PAPER),
  colored(limb([0, -0.57, 0], [0, -0.55, 0], 0.07, 12), DARK),
  colored(limb([0, -0.09, 0], [0, -0.03, 0], 0.02, 8), STEEL),
  colored(box(0.03, 0.018, 0.16, 0, 0, 0.02), DARK),
  colored(box(0.026, 0.014, 0.13, 0, -0.045, 0.03), DARK),
  colored(limb([0, -0.06, 0.02], [-0.1, -0.16, 0.1], 0.012, 6), DARK),
  colored(limb([-0.1, -0.16, 0.1], [-0.2, -0.13, 0.12], 0.012, 6), DARK),
  colored(limb([-0.2, -0.13, 0.12], [-0.22, -0.12, 0.3], 0.018, 8), DARK),
  colored(limb([-0.22, -0.12, 0.3], [-0.225, -0.118, 0.4], 0.034, 10), DARK),
];

/** The mesh, and the faces of its geometry that are drawn; the others only throw the shadow. */
function buildCrew(): BoneMesh {
  const shape = new Shape();
  const origins: (readonly [number, number, number])[] = [];
  PEOPLE.forEach((person, i) => {
    addBody(shape, i * BODY_BONES, person);
    origins.push(...BODY_ORIGINS);
  });
  for (let i = 0; i < MECHANICS; i++) for (const g of gunGeometry()) shape.part(g, GUN + i);
  for (const g of nozzleGeometry()) shape.part(g, NOZZLE);
  for (const g of boardGeometry()) shape.part(g, BOARD);
  for (const g of extinguisherGeometry()) shape.part(g, EXTINGUISHER);
  // The hose is a straight tube whose rings each follow a bone of their own.
  const length = HOSE_BONES - 1;
  shape.strand(colored(new CylinderGeometry(0.034, 0.034, length, 8, length, true).translate(0, length / 2, 0), DARK), (y) => HOSE + Math.round(y));
  // The clipboard lies on the left hand of the first at the garage.
  const [x, , z] = JOINT.shoulder;
  shape.part(colored(box(0.012, 0.31, 0.22, x - 0.045, JOINT.palm - 0.02, z - 0.01), DARK), (WATCHER + 1) * BODY_BONES + PALM);
  shape.part(colored(box(0.004, 0.28, 0.2, x - 0.053, JOINT.palm - 0.03, z - 0.01), PAPER), (WATCHER + 1) * BODY_BONES + PALM, false);
  for (let i = GUN; i < HOSE; i++) origins.push([0, 0, 0]);
  for (let i = 0; i < HOSE_BONES; i++) origins.push([0, i, 0]);

  const { geometry, seen } = shape.build();
  const made = boneMesh('crew', geometry, new MeshStandardMaterial({ vertexColors: true, metalness: 0.02, envMapIntensity: 0.8, ...createCrewSheet() }), origins);
  // The shadow is thrown by a coarser body, whose faces follow those of the picture.
  geometry.setDrawRange(0, seen);
  const all = geometry.index!.count;
  geometry.userData.shadowTriangles = (all - seen) / 3;
  made.mesh.onBeforeShadow = () => geometry.setDrawRange(seen, all - seen);
  made.mesh.onAfterShadow = () => geometry.setDrawRange(0, seen);
  return made;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const eased = (k: number) => k * k * (3 - 2 * k);
const smooth = (a: number, b: number, v: number) => eased(clamp((v - a) / (b - a), 0, 1));

/** A tool: its tip and where that points. */
interface Tool {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}
const tool = (): Tool => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
const wheelPlace = (): WheelPlace => ({ x: 0, y: 0, z: 0, yaw: 0, tilt: 0 });

/** What the crew has to know about the car. */
export interface CarNow {
  x: number;
  z: number;
  /** Centre height of the four wheels while they are mounted. */
  wheelY: Float64Array;
  /** The fuel port in the world. */
  port: { x: number; y: number; z: number };
}

const SIDES = [0, 1] as const;
/** Where the gun of either corner stands during the change: from the middle of the car, along it from the axle, and its turn. */
const GUN_DOWN = [[2.2, 0.15, 2.2], [2.25, -0.36, Math.PI], [2.2, 0.2, 2.2], [2.25, -0.36, Math.PI]] as const;
/** How far a gun is lifted on its way past the legs. */
const OVER_KNEE = 0.14;
/** Seconds in which an old wheel is turned from upright to lying. */
const TURN_OVER = 0.48;
/** The middle of a palm on the air gun: behind its tip, below its axis, to its left. */
const GUN_RIGHT = [0.3, 0.1, -0.036] as const;
const GUN_LEFT = [0.13, 0.08, 0.02] as const;
/** Where the figures stand to put wheels down and to pick them up, per corner. */
const SPOTS = CORNERS.map((_, i) => ({ old: besideWheel(i, OLD_END), new: besideWheel(i, NEW_END) }));

export function createCrew(wheels: Wheels) {
  const { mesh, bones } = buildCrew();
  let plan: StopPlan;
  let keys: Key[][] = [];

  // Scratch, so that nothing is allocated per frame.
  const channels = new Float64Array(CHANNELS);
  const root = { x: 0, z: 0, yaw: 0 };
  const [oldWheel, newWheel, wheelA] = [wheelPlace(), wheelPlace(), wheelPlace()];
  const [gun, nozzle, board, toolA] = [tool(), tool(), tool(), tool()];
  /** What a hand needs to hold something: where, where its fingers point, where its palm looks, and how far it is closed. */
  const hand = new Float64Array(10);
  const handA = new Float64Array(10);
  /** Where the figure is going. */
  const goal = { x: 0, z: 0, yaw: 0 };
  let corner = 0;
  let car: CarNow;

  /** Puts a point of the figure's own frame into `o`. */
  function local(o: { x: number; y: number; z: number }, x: number, y: number, z: number): void {
    const s = Math.sin(root.yaw);
    const c = Math.cos(root.yaw);
    o.x = root.x + x * c + z * s;
    o.y = y;
    o.z = root.z - x * s + z * c;
  }

  function towards(k: Key): void {
    goal.x = k.x;
    goal.z = k.z;
    goal.yaw = k.yaw;
  }
  /** While he walks, a tool that he will use at his goal comes along with him, as if he was there already. */
  function bring(o: Tool): void {
    const gs = Math.sin(goal.yaw);
    const gc = Math.cos(goal.yaw);
    const dx = o.x - goal.x;
    const dz = o.z - goal.z;
    local(o, dx * gc - dz * gs, o.y, dx * gs + dz * gc);
    o.yaw += root.yaw - goal.yaw;
  }

  function gunAt(where: GunAt, o: Tool): void {
    const { axle, side } = CORNERS[corner]!;
    o.yaw = facing(side);
    o.pitch = 0;
    if (where === 'carry') {
      // Before the belly in both hands, or hanging in the right one.
      if (corner % 2) local(o, -0.24, channels[HIP + 1]! - 0.2, 0.4);
      else local(o, -0.06 + 0.03 * corner, 0.1 + 0.04 * corner + channels[HIP + 1]!, 0.44 + 0.3 * channels[LEAN]!);
      o.yaw = root.yaw + (corner % 2 ? 0.05 : 0.25 + 0.15 * corner);
      o.pitch = corner % 2 ? 0.85 : 0.5 - 0.12 * corner;
    } else if (where === 'ground') {
      // Standing on its grip, clear of his legs and of both wheels on their ways.
      const [wide, along, turn] = GUN_DOWN[corner]!;
      o.x = side * wide;
      o.y = 0.19;
      o.z = axle.z + along;
      o.yaw += turn;
    } else {
      o.x = side * (axle.x + axle.w / 2 - 0.012 + (where === 'near' ? 0.09 : 0));
      o.y = car.wheelY[corner]!;
      o.z = axle.z;
      bring(o);
    }
  }

  function nozzleAt(where: NozzleAt, o: Tool): void {
    if (where === 'carry') {
      // At his right side, where the hose passes his arm.
      local(o, 0.04, 0.86, 0.68);
      o.yaw = root.yaw + 0.6;
      o.pitch = 0.4;
      return;
    }
    const back = where === 'near' ? 0.16 : 0;
    o.yaw = Math.PI / 2 - 0.06;
    o.pitch = 0.3;
    o.x = -OVER * car.port.x - Math.sin(o.yaw) * Math.cos(o.pitch) * back;
    o.y = car.port.y + Math.sin(o.pitch) * back;
    o.z = car.port.z - Math.cos(o.yaw) * Math.cos(o.pitch) * back;
    if (where === 'near') bring(o);
  }

  function wheelAt(where: WheelAt, which: 'old' | 'new', o: WheelPlace): void {
    const { axle, side } = CORNERS[corner]!;
    o.tilt = 0;
    if (where === 'car') {
      o.x = side * axle.x;
      o.y = car.wheelY[corner]!;
      o.z = axle.z;
      o.yaw = facing(side);
    } else if (where === 'held') {
      local(o, 0, axle.y + 0.08, REACH);
      o.yaw = root.yaw;
      o.tilt = 0.12;
    } else {
      const spot = SPOTS[corner]![which];
      o.x = spot.x + Math.sin(spot.yaw) * REACH;
      o.y = axle.w / 2 + 0.004;
      o.z = spot.z + Math.cos(spot.yaw) * REACH;
      o.yaw = spot.yaw;
      o.tilt = Math.PI / 2;
    }
  }

  function mixTool(o: Tool, a: Tool, k: number): void {
    o.x = a.x + (o.x - a.x) * k;
    o.y = a.y + (o.y - a.y) * k;
    o.z = a.z + (o.z - a.z) * k;
    o.yaw = a.yaw + (o.yaw - a.yaw) * k;
    o.pitch = a.pitch + (o.pitch - a.pitch) * k;
  }
  function mixWheel(o: WheelPlace, a: WheelPlace, k: number): void {
    o.x = a.x + (o.x - a.x) * k;
    o.y = a.y + (o.y - a.y) * k;
    o.z = a.z + (o.z - a.z) * k;
    o.yaw = a.yaw + (o.yaw - a.yaw) * k;
    o.tilt = a.tilt + (o.tilt - a.tilt) * k;
  }

  /** The old wheel is turned over slowly, from when he has stepped aside with it until it lies; on its edge, never in the ground. */
  function layDown(off: number, t: number): void {
    if (t <= off + WHEEL_DOWN - TURN_OVER || t >= off + WHEEL_DOWN) return;
    wheelAt('held', 'old', wheelA);
    wheelAt('flat', 'old', oldWheel);
    mixWheel(oldWheel, wheelA, smooth(off + WHEEL_DOWN - TURN_OVER, off + WHEEL_DOWN, t));
    const { r, w } = CORNERS[corner]!.axle;
    oldWheel.y = Math.max(oldWheel.y, r * Math.cos(oldWheel.tilt) + (w / 2) * Math.sin(oldWheel.tilt) + 0.004);
  }

  function boardAt(where: BoardAt, o: Tool): void {
    if (where === 'up') {
      local(o, -0.02, 1.16, 0.33);
      o.yaw = root.yaw + 0.3;
      o.pitch = -1.45;
    } else {
      local(o, -0.02, 1.02, 0.34);
      o.yaw = root.yaw + 0.27;
      o.pitch = 0.05;
    }
  }

  /** Turns a direction of a tool (to its left, up, ahead) into the figure's own frame, at `n` of `hand`. */
  function aim(n: number, o: Tool, left: number, up: number, ahead: number): void {
    const yaw = o.yaw - root.yaw;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const sp = Math.sin(o.pitch);
    const cp = Math.cos(o.pitch);
    const flat = up * sp + ahead * cp;
    hand[n] = left * c + flat * s;
    hand[n + 1] = up * cp - ahead * sp;
    hand[n + 2] = -left * s + flat * c;
  }

  /** What a hand (0 left, 1 right) has to do to hold something, in the figure's own frame. */
  function grip(what: Grip, side: 0 | 1): void {
    if (what === 'pose') {
      for (let k = 0; k < 3; k++) hand[k] = channels[HAND + side * 3 + k]!;
      for (let k = 0; k < 6; k++) hand[3 + k] = channels[GRASP + side * 6 + k]!;
      hand[9] = channels[CLOSED + side]!;
      return;
    }
    const sign = side ? -1 : 1;
    let x = 0;
    let y = 0;
    let z = 0;
    if (what === 'old' || what === 'new') {
      const w = what === 'old' ? oldWheel : newWheel;
      // At ten and two while it stands, at nine and three while it lies; palms on the tread.
      const up = Math.cos(w.tilt);
      const out = sign * (CORNERS[corner]!.axle.r + 0.035) * (1 - 0.11 * up);
      const face = 0.05 * up;
      const s = Math.sin(w.yaw);
      const c = Math.cos(w.yaw);
      x = w.x + c * out - s * face;
      y = w.y + 0.17 * up + 0.05 * (1 - up);
      z = w.z - s * out - c * face;
      const turn = w.yaw - root.yaw;
      const st = Math.sin(turn);
      const ct = Math.cos(turn);
      const ahead = 0.5 + 0.45 * up;
      hand[3] = st * ahead;
      hand[4] = -0.85 * (1 - up) + 0.12 * up;
      hand[5] = ct * ahead;
      hand[6] = -sign * ct * 0.88;
      hand[7] = -0.45 * up;
      hand[8] = sign * st * 0.88;
      hand[9] = 0.18;
    } else {
      const o = what === 'gun' ? gun : what === 'nozzle' ? nozzle : board;
      let back = 0;
      let down = 0;
      let aside = 0;
      if (what === 'gun') {
        // The right hand around the grip, the left one under the barrel.
        const at = side ? GUN_RIGHT : GUN_LEFT;
        back = at[0];
        down = at[1];
        aside = at[2];
        if (side) (aim(3, o, 0, -0.15, 1), aim(6, o, 1, 0, 0));
        else (aim(3, o, -0.75, 0.1, 0.62), aim(6, o, -0.15, 1, 0));
        hand[9] = side ? 0.8 : 0.5;
      } else if (what === 'nozzle') {
        // Over the bar, on either side.
        back = 0.44;
        down = -0.036;
        aside = sign * 0.115;
        aim(3, o, 0, 0.05, 1);
        aim(6, o, 0, -1, 0);
        hand[9] = 0.85;
      } else {
        // Around the pole, one hand behind the other.
        back = side ? 0.24 : -0.12;
        down = side ? 0 : 0.03;
        aside = side ? -0.036 : 0.02;
        if (side) (aim(3, o, 0.1, -1, 0.1), aim(6, o, 1, 0, 0));
        else (aim(3, o, -1, 0.1, 0.2), aim(6, o, 0, 1, 0));
        hand[9] = 0.9;
      }
      const s = Math.sin(o.yaw);
      const c = Math.cos(o.yaw);
      const sp = Math.sin(o.pitch);
      const cp = Math.cos(o.pitch);
      x = o.x - s * cp * back - s * sp * down + c * aside;
      y = o.y + sp * back - cp * down;
      z = o.z - c * cp * back - c * sp * down - s * aside;
    }
    const s = Math.sin(root.yaw);
    const c = Math.cos(root.yaw);
    hand[0] = (x - root.x) * c - (z - root.z) * s;
    hand[1] = y;
    hand[2] = (x - root.x) * s + (z - root.z) * c;
  }

  function placeTool(bone: number, o: Tool, roll: number): void {
    const turn = bone === NOZZLE ? -OVER : 1;
    const s = turn * Math.sin(o.yaw);
    const c = Math.cos(o.yaw);
    const sp = Math.sin(o.pitch);
    const cp = Math.cos(o.pitch);
    const sr = Math.sin(roll);
    const cr = Math.cos(roll);
    setBone(bones[bone]!, turn * o.x, o.y, o.z, c * cr + s * sp * sr, cp * sr, -s * cr + c * sp * sr, s * sp * cr - c * sr, cp * cr, c * sp * cr + s * sr, s * cp, -sp, c * cp);
  }

  /**
   * Feet never slide: from one stance to the next, `u` of the way in time, each of them swings while the other one
   * stands. `pa` and `pb` are the stances at either end, whose places are given; `large` is the size of the figure.
   */
  function walk(pa: Float64Array, ax: number, az: number, ayaw: number, pb: Float64Array, bx: number, bz: number, byaw: number, u: number, large: number): void {
    const way = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.round(way / 0.6));
    const as = Math.sin(ayaw);
    const ac = Math.cos(ayaw);
    const bs = Math.sin(byaw);
    const bc = Math.cos(byaw);
    const s = Math.sin(root.yaw);
    const c = Math.cos(root.yaw);
    // The foot on the side one goes to starts.
    const first = (bx - ax) * ac - (bz - az) * as >= 0 ? 0 : 1;
    for (const foot of SIDES) {
      const f = STEP + foot * STEP_SIZE;
      const sign = foot ? -1 : 1;
      const fromX = ax + large * (pa[f]! * ac + pa[f + 2]! * as);
      const fromZ = az + large * (-pa[f]! * as + pa[f + 2]! * ac);
      const toX = bx + large * (pb[f]! * bc + pb[f + 2]! * bs);
      const toZ = bz + large * (-pb[f]! * bs + pb[f + 2]! * bc);
      const fromTurn = ayaw + sign * pa[f + 4]!;
      const toTurn = byaw + sign * pb[f + 4]!;
      const far = Math.hypot(toX - fromX, toZ - fromZ) + 0.12 * Math.abs(toTurn - fromTurn);
      // Its turn to swing, `steps` times; both overlap a little.
      const at = u * steps - (foot === first ? 0 : 0.46);
      const n = clamp(Math.floor(at), 0, steps - 1);
      const swing = clamp((at - n) / 0.54, 0, 1);
      const k = (n + eased(swing)) / steps;
      const x = fromX + (toX - fromX) * k - root.x;
      const z = fromZ + (toZ - fromZ) * k - root.z;
      const up = Math.sin(Math.PI * swing) * Math.min(1, far / steps / 0.3);
      channels[f] = (x * c - z * s) / large;
      channels[f + 1] = 0.11 * up;
      channels[f + 2] = (x * s + z * c) / large;
      channels[f + 3] = pa[f + 3]! + (pb[f + 3]! - pa[f + 3]!) * k + 0.35 * up * (1 - swing);
      channels[f + 4] = sign * (fromTurn + (toTurn - fromTurn) * k - root.yaw);
    }
  }

  /** Nobody stands perfectly still: breath, and the weight goes from one leg to the other. `upright`: only little of it on the knee. */
  function breathe(i: number, idle: number, upright: number): void {
    const f = idle * (0.9 + 0.07 * i) + i * 2.1;
    channels[HIP] = channels[HIP]! + upright * 0.022 * Math.sin(f * 0.5 + 0.7 * Math.sin(f * 0.17));
    channels[HIP + 1] = channels[HIP + 1]! - 0.004 * upright * (1 + Math.sin(f * 1.6));
    channels[LEAN] = channels[LEAN]! + 0.012 * Math.sin(f * 1.6 + 0.6) + 0.02 * upright * Math.sin(f * 0.29);
    channels[TWIST] = channels[TWIST]! + (0.02 + 0.035 * upright) * Math.sin(f * 0.41 + 1);
    channels[LOOK] = channels[LOOK]! + 0.12 * Math.sin(f * 0.37) * Math.sin(f * 0.23 + 2);
  }

  /** Turns the head towards a point as high as the car, as far as a neck goes. */
  function lookAt(x: number, z: number, amount: number): void {
    let a = Math.atan2(x - root.x, z - root.z) - root.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const down = Math.atan2(0.8, Math.hypot(x - root.x, z - root.z));
    channels[LOOK] = channels[LOOK]! + (clamp(a, -1.25, 1.25) - channels[LOOK]!) * amount;
    channels[LOOK + 1] = channels[LOOK + 1]! + (down - channels[LOOK + 1]!) * amount;
  }

  /**
   * One figure at `t` seconds of the stop. `calm` lowers the raised arm again, `watch` turns the head to the car.
   * The fuel man is `pat` of the way to where he pats the car, `late` seconds after all is done. The car controller
   * has lifted his board by `free`, is `gone` of his steps back, and sees to the mechanics by `mind`.
   */
  function figure(i: number, t: number, idle: number, calm: number, watch: number, pat: number, late: number, free: number, gone: number, mind: number): void {
    const list = keys[i]!;
    let k = 0;
    while (k < list.length - 2 && list[k + 1]!.t <= t) k++;
    const a = list[k]!;
    const b = list[k + 1]!;
    const u = clamp((t - a.t) / (b.t - a.t), 0, 1);
    const e = eased(u);
    corner = i;
    root.x = a.x + (b.x - a.x) * e;
    root.z = a.z + (b.z - a.z) * e;
    root.yaw = a.yaw + (b.yaw - a.yaw) * e;
    const pa = POSES[i]![a.pose];
    const pb = POSES[i]![b.pose];
    const { stand, pat: patting } = POSES[i]!;
    const { large } = PEOPLE[i]!;
    for (let n = 0; n < CHANNELS; n++) {
      const v = pa[n]! + (pb[n]! - pa[n]!) * e;
      channels[n] = v + (stand[n]! - v) * calm;
    }
    // The arm goes up before him, not through his own shoulder.
    const swing = i === FUEL_MAN ? 0 : Math.sin(Math.PI * (a.pose === 'signal' ? calm : b.pose === 'signal' ? e : 0));
    channels[HAND + 2] = channels[HAND + 2]! + 0.24 * swing;
    walk(pa, a.x, a.z, a.yaw, pb, b.x, b.z, b.yaw, u, large);
    const near = eased(pat);
    if (pat > 0) {
      root.x += (FUEL_PAT.x - root.x) * near;
      root.z += (FUEL_PAT.z - root.z) * near;
      for (let n = 0; n < CHANNELS; n++) channels[n] = channels[n]! + (patting[n]! - channels[n]!) * near;
      walk(stand, FUEL_WAIT.x, FUEL_WAIT.z, FUEL_WAIT.yaw, patting, FUEL_PAT.x, FUEL_PAT.z, FUEL_PAT.yaw, pat, large);
    }
    if (i === CONTROLLER && gone > 0) {
      const k = eased(gone);
      root.x += (CONTROL_OUT.x - root.x) * k;
      root.z += (CONTROL_OUT.z - root.z) * k;
      root.yaw += (CONTROL_OUT.yaw - root.yaw) * k;
      walk(stand, b.x, b.z, b.yaw, stand, CONTROL_OUT.x, CONTROL_OUT.z, CONTROL_OUT.yaw, gone, large);
    }
    // For hands that hold something the size does not matter.
    for (let k = 0; k < 6; k++) channels[HAND + k] = channels[HAND + k]! * large;
    breathe(i, idle, clamp((channels[HIP + 1]! - 0.6) * 4, 0, 1));

    if (i === CONTROLLER) {
      boardAt(a.board, toolA);
      boardAt(b.board, board);
      mixTool(board, toolA, e);
      if (free > 0) {
        boardAt('up', toolA);
        mixTool(toolA, board, eased(free));
        mixTool(board, toolA, 0);
      }
      // Before the car the sign faces it.
      placeTool(BOARD, board, Math.PI / 2);
    } else if (i === FUEL_MAN) {
      towards(a);
      nozzleAt(a.nozzle, toolA);
      towards(b);
      nozzleAt(b.nozzle, nozzle);
      mixTool(nozzle, toolA, e);
      if (pat > 0) {
        // Held beside him, out of the car's way.
        local(toolA, -0.42, 0.62, 0.3);
        toolA.yaw = root.yaw - 0.5;
        toolA.pitch = 1.05;
        mixTool(toolA, nozzle, near);
        mixTool(nozzle, toolA, 0);
      }
      placeTool(NOZZLE, nozzle, 0);
    } else {
      towards(a);
      gunAt(a.gun, toolA);
      towards(b);
      gunAt(b.gun, gun);
      mixTool(gun, toolA, e);
      // Over the knee on its way to the ground and back.
      if (a.gun !== b.gun && (a.gun === 'ground' || b.gun === 'ground' || a.gun === 'carry')) gun.y += OVER_KNEE * Math.sin(Math.PI * e);
      wheelAt(a.old, 'old', wheelA);
      wheelAt(b.old, 'old', oldWheel);
      mixWheel(oldWheel, wheelA, e);
      layDown(plan.wheels[i]!.off.to, t);
      wheelAt(a.new, 'new', wheelA);
      wheelAt(b.new, 'new', newWheel);
      mixWheel(newWheel, wheelA, e);
      // The gun shakes exactly while it turns the nut.
      const w = plan.wheels[i]!;
      const shake = (t > w.loosen.from && t < w.loosen.to) || (t > w.tighten.from && t < w.tighten.to) ? 1 : 0;
      gun.y += shake * 0.004 * Math.sin(t * 131);
      gun.z += shake * 0.003 * Math.sin(t * 97 + 1);
      channels[LEAN] = channels[LEAN]! + shake * 0.012 * Math.sin(t * 83);
      placeTool(GUN + i, gun, shake * 0.09 * Math.sin(t * 109));
    }

    for (const side of SIDES) {
      grip(side ? a.right : a.left, side);
      handA.set(hand);
      grip(side ? b.right : b.left, side);
      for (let k = 0; k < 10; k++) hand[k] = handA[k]! + (hand[k]! - handA[k]!) * e;
      const [from, to] = side ? [a.right, b.right] : [a.left, b.left];
      if (i < 4 && from !== to && from !== 'gun' && to !== 'gun') hand[1] = hand[1]! + 0.1 * Math.sin(Math.PI * e);
      for (let k = 0; k < 3; k++) channels[HAND + side * 3 + k] = hand[k]!;
      for (let k = 0; k < 6; k++) channels[GRASP + side * 6 + k] = hand[3 + k]!;
      channels[CLOSED + side] = hand[9]!;
    }
    // A free hand that wipes, in small circles.
    const rub = a.rub + (b.rub - a.rub) * e;
    if (rub !== 0) {
      const h = rub > 0 ? HAND + 3 : HAND;
      const f = t * (4.6 + 0.3 * i);
      channels[h] = channels[h]! + 0.05 * Math.abs(rub) * Math.sin(f);
      channels[h + 1] = channels[h + 1]! + 0.05 * Math.abs(rub) * Math.cos(f);
    }
    if (pat > 0) {
      const s = Math.sin(root.yaw);
      const c = Math.cos(root.yaw);
      const y = PAT_POINT.y + 0.1 * patHeight(late);
      for (let k = 0; k < 6; k++) channels[GRASP + k] = channels[GRASP + k]! + (patting[GRASP + k]! - channels[GRASP + k]!) * near;
      channels[CLOSED] = channels[CLOSED]! + (patting[CLOSED]! - channels[CLOSED]!) * near;
      channels[HAND] = channels[HAND]! + ((PAT_POINT.x - root.x) * c - (PAT_POINT.z - root.z) * s - channels[HAND]!) * near;
      channels[HAND + 1] = channels[HAND + 1]! + (y - channels[HAND + 1]!) * near;
      channels[HAND + 2] = channels[HAND + 2]! + ((PAT_POINT.x - root.x) * s + (PAT_POINT.z - root.z) * c - channels[HAND + 2]!) * near;
    }
    if (watch > 0) lookAt(car.x, car.z - 0.6, watch);
    // From one mechanic at the front to the other, and back.
    if (mind > 0) lookAt(2 * Math.sin(idle * 2.2), -0.9, mind);
    const over = i === FUEL_MAN && OVER > 0;
    if (over) mirrorPose(channels);
    poseBody(bones, i * BODY_BONES, channels, over ? -root.x : root.x, root.z, over ? -root.yaw : root.yaw, large);
  }

  /** The hose hangs from the rig's arm and ends at the back of the nozzle. */
  function hose(): void {
    const s = Math.sin(nozzle.yaw) * Math.cos(nozzle.pitch);
    const c = Math.cos(nozzle.yaw) * Math.cos(nozzle.pitch);
    const sp = Math.sin(nozzle.pitch);
    const [ax, ay, az] = HOSE_FROM;
    const ex = nozzle.x - s * 0.6;
    const ey = nozzle.y + sp * 0.6;
    const ez = nozzle.z - c * 0.6;
    // A cubic curve: straight down from the top, and into the nozzle from behind, sagging a little.
    const by = ay - 0.95;
    const dx = ex - s * 0.5;
    const dy = ey + sp * 0.5 - 0.28;
    const dz = ez - c * 0.5 + 0.2;
    for (let k = 0; k < HOSE_BONES; k++) {
      const t = k / (HOSE_BONES - 1);
      const q = 1 - t;
      const w0 = q * q * q + 3 * q * q * t;
      const w2 = 3 * q * t * t;
      const w3 = t * t * t;
      let tx = -OVER * (2 * q * t * (dx - ax) + t * t * (ex - dx));
      let ty = q * q * (by - ay) + 2 * q * t * (dy - by) + t * t * (ey - dy);
      let tz = 2 * q * t * (dz - az) + t * t * (ez - dz);
      const l = Math.hypot(tx, ty, tz) || 1;
      tx /= l;
      ty /= l;
      tz /= l;
      // Any two directions across it: the one along the car, straightened.
      const n = Math.sqrt(Math.max(0.01, 1 - tz * tz));
      const zx = (-tz * tx) / n;
      const zy = (-tz * ty) / n;
      const zz = (1 - tz * tz) / n;
      setBone(
        bones[HOSE + k]!,
        -OVER * (w0 * ax + w2 * dx + w3 * ex), q * q * q * ay + 3 * q * q * t * by + w2 * dy + w3 * ey, w0 * az + w2 * dz + w3 * ez,
        ty * zz - tz * zy, tz * zx - tx * zz, tx * zy - ty * zx, tx, ty, tz, zx, zy, zz,
      );
    }
  }

  return {
    mesh,
    setPlan(next: StopPlan): void {
      plan = next;
      keys = [...CORNERS.map((_, i) => mechanicKeys(i, plan)), fuelKeys(plan), controlKeys(plan)];
    },
    /**
     * Draws a moment: `t` seconds into its phase, `since` seconds after the car stood still (also while it leaves; 0
     * before, and not more than when all is done until it leaves). `pat`: how near the fuel man is to the car he pats,
     * `late` seconds after all is done. `free`: how far the board is lifted. `idle` runs on all the time, for the small motion of people who wait.
     */
    show(phase: RoundPhase, t: number, since: number, now: CarNow, idle: number, pat: number, late: number, free: number): void {
      car = now;
      const gone = phase === 'over' ? 1 : phase === 'leaving' ? clamp(t / 0.8, 0, 1) : 0;
      for (let i = 0; i <= CONTROLLER; i++) {
        // The board is up, the car goes: the arms come down again, one after the other.
        const calm = phase === 'over' ? 1 : phase === 'leaving' ? smooth(0.08 + 0.09 * i, 0.68 + 0.09 * i, t) : 0;
        let watch = 0;
        if (phase === 'arriving') watch = smooth(0.2, 1 + 0.1 * i, t);
        else if (phase === 'stopped') watch = Math.min(1, 1 - smooth(0, 0.5, t) + through(plan.down, t) * (i >= FUEL_MAN ? 0.8 : 0) + smooth(plan.done, plan.done + 0.6, t) * 0.8);
        else if (phase === 'leaving') watch = 1 - smooth(2.2, 3, t);
        // The car controller waits for the hands of the mechanics.
        const mind = i === CONTROLLER && phase === 'stopped' ? smooth(plan.done - 4, plan.done - 3.4, t) * (1 - free) : 0;
        figure(i, since, idle, calm, watch, i === FUEL_MAN ? pat : 0, late, free, gone, mind);
        if (i >= FUEL_MAN) continue;
        // While it is on the car, the car moves it.
        if (since > plan.wheels[i]!.off.from) wheels.place(i, oldWheel);
        if (since < plan.wheels[i]!.tighten.to) wheels.place(i + 4, newWheel);
      }
      for (let w = 0; w < WATCHERS.length; w++) {
        const i = WATCHER + w;
        const { large } = PEOPLE[i]!;
        channels.set(POSES[i]!.stand);
        root.x = WATCHERS[w]!.x;
        root.z = WATCHERS[w]!.z;
        root.yaw = WATCHERS[w]!.yaw;
        if (w === 0) {
          local(toolA, 0.06, 1.1, 0.3);
          toolA.yaw = root.yaw;
          toolA.pitch = 0;
          placeTool(EXTINGUISHER, toolA, 0);
          // The left hand carries it, the right one has the horn.
          channels[HAND] = 0.06;
          channels[HAND + 1] = 1.1 + 0.036;
          channels[HAND + 2] = 0.32;
          channels[HAND + 3] = 0.06 - 0.222;
          channels[HAND + 4] = 1.1 - 0.165;
          channels[HAND + 5] = 0.3 + 0.24;
        } else for (let k = 0; k < 6; k++) channels[HAND + k] = channels[HAND + k]! * large;
        breathe(i, idle, 1);
        lookAt(phase === 'arriving' || phase === 'leaving' ? car.x : 0, phase === 'arriving' || phase === 'leaving' ? car.z : 0, 0.7);
        poseBody(bones, i * BODY_BONES, channels, root.x, root.z, root.yaw, large);
      }
      hose();
    },
  };
}
