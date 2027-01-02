import { carShape, onShape } from '../cars/current.ts';
import { CylinderGeometry, MeshStandardMaterial } from 'three';
import type { BufferGeometry } from 'three';
import type { RoundPhase } from '../round/phase.ts';
import { LEAVE_TIME } from '../round/phase.ts';
import { SLIP_BLOWS, WHEEL_FREE, WHEEL_WIGGLE, blowForce, grabbing, patHeight, through, waveSweep } from '../round/stop-plan.ts';
import type { Span, StopPlan, WheelPlan } from '../round/stop-plan.ts';
import { boneMesh, setBone } from './bones.ts';
import type { BoneMesh } from './bones.ts';
import { CHEST, HEAD, FOREARM, PELVIS, UPPER_ARM, BODY_BONES, BODY_ORIGINS, CHANNELS, CLOSED, FLARE, FOOT, GRASP, HAND, HIP, JOINT, LEAN, LOOK, PALM, SHIN, SIDE, STEP, STEP_SIZE, THIGH, TWIST, mirrorPose, poseBody } from './crew-body.ts';
import { AREA, createCrewSheet } from './crew-kit.ts';
import { AIR_BACK, AIR_OUT, AIR_TOP, CONTROL_OUT, CONTROL_STOP, FUEL_PAT, FUEL_WAIT, GUNNERS, PAT_HIGH, PAT_IN, PAT_POINT, PAT_WIDE, PEOPLE, POSES, WATCHERS, axleZ, carrierKeys, controlKeys, airWays, fuelKeys, gunnerKeys, isRear, places } from './crew-plan.ts';
import type { BoardAt, Grip, GunAt, Key, NozzleAt, WheelAt } from './crew-plan.ts';
import { Shape, addBody } from './crew-shape.ts';
import { near, walkBody, walkRoot } from './crew-walk.ts';
import { box, colored, limb, prism } from './geo.ts';
import { CORNERS, facing } from './wheels.ts';
import { GARAGE } from '../sides.ts';
import type { WheelPlace, Wheels } from './wheels.ts';

/*
 * The crew as one mesh: a gun mechanic and a tyre carrier at the front, the same at the rear, the one who refuels, the car controller, one with an extinguisher and
 * two of the team at the garage, with their tools and hoses. `show` draws any moment of a stop directly.
 */

const FUEL_MAN = 4;
const CONTROLLER = 5;
/** 0 to 1 at one speed, which it takes on in the first sixth and gives up in the last. */
const steady = (u: number): number => (u < 1 / 6 ? 3.6 * u * u : u > 5 / 6 ? 1 - 3.6 * (1 - u) * (1 - u) : 1.2 * u - 0.1);
/** The waving hand: where its fingers point and its palm looks, flicked back and reached out. */
const WAVE_BACK = [0, 0.85, 0.52, 0, 0.52, -0.85];
const WAVE_OUT = [0, 0.1, 1, 0, 1, -0.1];
/** The first of those who keep their place. */
const WATCHER = 6;
export const FIGURES = PEOPLE.length;
/** Bones of the tools follow those of the figures: guns, nozzle, board, extinguisher, fuel hose, air hoses. */
export const GUN = FIGURES * BODY_BONES;
export const NOZZLE = GUN + GUNNERS.length;
export const BOARD = NOZZLE + 1;
export const EXTINGUISHER = BOARD + 1;
export const HOSE = EXTINGUISHER + 1;
export const HOSE_BONES = 14;
export const AIR = HOSE + HOSE_BONES;
/** Bones of an air hose: from the boom to the ground, along it, and up to the gun. */
const [AIR_DOWN, AIR_ALONG, AIR_UP] = [12, 14, 8] as const;
export const AIR_BONES = AIR_DOWN + AIR_ALONG + AIR_UP;
/** How far a gun is taken back from the nut that did not catch (m). */
const BACK = 0.36;
/** Away with a blow and back, `late` seconds after it: 0 to 1. */
const jump = (late: number): number => (late < 0.12 ? smooth(0, 0.014, late) * (1 - smooth(0.014, 0.12, late)) : 0);
/** From joint to joint, and how thick with room for a hose. */
const LEGS = [[THIGH, SHIN, 0.105], [THIGH + 1, SHIN + 1, 0.105], [SHIN, FOOT, 0.085], [SHIN + 1, FOOT + 1, 0.085]] as const;

/**
 * The fuel man, his nozzle and the hose are worked out as if the garages were on the left of the car (-x), and
 * turned over (1) or not (-1) when they are drawn.
 */
const OVER = GARAGE as number;
/** The hose hangs from the arm of the fuel rig. */
const HOSE_FROM: readonly [number, number, number] = [-2.0, 2.4, 0.3];
/** How long the fuel hose is: it sags by what it does not need (m). The GT3 has its filler nearer. */
const hoseLength = (): number => (carShape().id === 'gt3' ? 1.8 : 2.05);
export const HOSE_TOP: readonly [number, number, number] = [-OVER * HOSE_FROM[0], HOSE_FROM[1], HOSE_FROM[2]];

/** Where the air hoses hang from their booms, at the front or at the rear. */
export const airTop = (rear: boolean): readonly [number, number, number] => [AIR_TOP.x + (rear ? 0 : Math.sign(AIR_TOP.x) * AIR_OUT), AIR_TOP.y, (rear ? -1 : 1) * (axleZ(rear ? 2 : 0) + AIR_TOP.z + (rear ? 0 : AIR_BACK))];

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

/** The board of the car controller: from where it is held to the middle of the sign, half of its width, its edges, and the tip of the arrow. */
export const SIGN = 1.5;
const SIGN_HALF = 0.24;
const [SIGN_TOP, SIGN_LOW] = [0.13, -0.255] as const;
export const TIP = -0.71;
const RED = 0xae1d10;

/** An outline with its corners rounded. */
function rounded(points: readonly (readonly [number, number, number])[]): [number, number][] {
  const n = points.length;
  return points.flatMap(([x, y, r], i) => {
    const [ax, ay] = points[(i + n - 1) % n]!;
    const [bx, by] = points[(i + 1) % n]!;
    const [la, lb] = [Math.hypot(ax - x, ay - y), Math.hypot(bx - x, by - y)];
    const from = [x + ((ax - x) / la) * r, y + ((ay - y) / la) * r] as const;
    const to = [x + ((bx - x) / lb) * r, y + ((by - y) / lb) * r] as const;
    return [0, 1 / 3, 2 / 3, 1].map((k): [number, number] => {
      const q = 1 - k;
      return [q * q * from[0] + 2 * q * k * x + k * k * to[0], q * q * from[1] + 2 * q * k * y + k * k * to[1]];
    });
  });
}

/**
 * The board, around the place where its pole is held, which runs along +z to its side: black with name and number, and
 * below them a long red arrow with a black edge, which points at the ground.
 */
function addBoard(shape: Shape): void {
  const plain = (g: BufferGeometry, hex: number) => shape.part(colored(g, hex), BOARD);
  plain(limb([0, 0, -0.42], [0, 0, SIGN - SIGN_HALF - 0.1], 0.016, 10), 0x3a4148);
  plain(limb([0, 0, -0.43], [0, 0, -0.3], 0.021, 10), DARK);
  // The metal sleeve reaches onto the board, with two screws in it.
  plain(limb([0, 0, SIGN - SIGN_HALF - 0.17], [0, 0, SIGN - SIGN_HALF - 0.08], 0.024, 12), 0x5b636a);
  plain(limb([0, 0, SIGN - SIGN_HALF - 0.1], [0, 0, SIGN - SIGN_HALF + 0.055], 0.021, 12), 0xc3c9cc);
  for (const z of [0.005, 0.035]) plain(limb([-0.0225, 0, SIGN - SIGN_HALF + z], [0.0225, 0, SIGN - SIGN_HALF + z], 0.006, 6), 0x14181a);

  const [a, b, r] = [SIGN - SIGN_HALF, SIGN + SIGN_HALF, 0.055];
  const plate = rounded([[a, SIGN_LOW, r], [b, SIGN_LOW, r], [b, SIGN_TOP, r], [a, SIGN_TOP, r]]);
  shape.part(colored(prism(plate, 'x', -0.007, 0.007), 0xffffff), BOARD, true, {
    area: AREA.board,
    // Seen from either side, the pole is on the right of it or on the left, and the words are the right way round.
    at: (x, y, z) => [x > 0 ? (b - z) / (b - a) : (z - a) / (b - a), (SIGN_TOP - y) / (SIGN_TOP - SIGN_LOW)],
  });
  // Shaft and head, the red ones a little proud of the black ones. Nearly as high as it is long, like the head.
  const neck = -0.525;
  const stem = (w: number, y0: number, y1: number): [number, number][] => [[SIGN - w, y0], [SIGN + w, y0], [SIGN + w, y1], [SIGN - w, y1]];
  const head = (w: number, y0: number, y1: number, r: number) => rounded([[SIGN - w, y0, r], [SIGN + w, y0, r], [SIGN, y1, r]]);
  plain(prism(stem(0.093, neck - 0.01, SIGN_LOW + 0.01), 'x', -0.006, 0.006), 0x0d0f10);
  plain(prism(head(0.225, neck + 0.028, TIP - 0.01, 0.04), 'x', -0.006, 0.006), 0x0d0f10);
  for (const [x0, x1] of [[-0.0082, -0.006], [0.006, 0.0082]] as const) {
    shape.part(colored(prism(stem(0.069, neck - 0.005, SIGN_LOW - 0.004), 'x', x0, x1), RED), BOARD, false);
    shape.part(colored(prism(head(0.165, neck, TIP + 0.03, 0.014), 'x', x0, x1), RED), BOARD, false);
  }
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
function buildCrew(): BoneMesh & { turn: ((mirrored: boolean) => void) | undefined } {
  const shape = new Shape();
  const origins: (readonly [number, number, number])[] = [];
  PEOPLE.forEach((person, i) => {
    addBody(shape, i * BODY_BONES, person);
    origins.push(...BODY_ORIGINS);
  });
  for (let i = 0; i < GUNNERS.length; i++) for (const g of gunGeometry()) shape.part(g, GUN + i);
  for (const g of nozzleGeometry()) shape.part(g, NOZZLE);
  addBoard(shape);
  for (const g of extinguisherGeometry()) shape.part(g, EXTINGUISHER);
  // A hose is a straight tube whose rings each follow a bone of their own.
  const strand = (radius: number, count: number, seg: number, hex: number, bone: number) =>
    shape.strand(colored(new CylinderGeometry(radius, radius, count - 1, seg, count - 1, true).translate(0, (count - 1) / 2, 0), hex), (y) => bone + Math.round(y));
  strand(0.034, HOSE_BONES, 8, DARK, HOSE);
  for (let i = 0; i < GUNNERS.length; i++) strand(0.0105, AIR_BONES, 5, 0x1c2530, AIR + i * AIR_BONES);
  // The clipboard lies on the left hand of the first at the garage.
  const [x, , z] = JOINT.shoulder;
  shape.part(colored(box(0.012, 0.31, 0.22, x - 0.045, JOINT.palm - 0.02, z - 0.01), DARK), (WATCHER + 1) * BODY_BONES + PALM);
  shape.part(colored(box(0.004, 0.28, 0.2, x - 0.053, JOINT.palm - 0.03, z - 0.01), PAPER), (WATCHER + 1) * BODY_BONES + PALM, false);
  for (let i = GUN; i < HOSE; i++) origins.push([0, 0, 0]);
  for (let i = 0; i < HOSE_BONES; i++) origins.push([0, i, 0]);
  for (let k = 0; k < GUNNERS.length; k++) for (let i = 0; i < AIR_BONES; i++) origins.push([0, i, 0]);

  const { geometry, seen } = shape.build();
  const { turn, ...maps } = createCrewSheet();
  const made = boneMesh('crew', geometry, new MeshStandardMaterial({ vertexColors: true, metalness: 0.02, envMapIntensity: 0.8, ...maps }), origins);
  // The shadow is thrown by a coarser body, whose faces follow those of the picture.
  geometry.setDrawRange(0, seen);
  const all = geometry.index!.count;
  geometry.userData.shadowTriangles = (all - seen) / 3;
  made.mesh.onBeforeShadow = () => geometry.setDrawRange(seen, all - seen);
  made.mesh.onAfterShadow = () => geometry.setDrawRange(0, seen);
  return { ...made, turn };
}

const within = (s: Span, t: number) => t > s.from && t < s.to;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** The ways of an air hose on the ground, each with its length up to every one of its points. */
function airRoutes() {
  return GUNNERS.map((figure) => airWays(axleZ(figure)).map((points) => {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
  return { points, at };
}));}
let AIR_WAYS: ReturnType<typeof airRoutes>;
onShape(() => (AIR_WAYS = airRoutes()));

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
/** The middle of a palm on the air gun: behind its tip, below its axis, to its left. */
/** The joints a figure is boxed by, and how far beyond them the widest of it reaches, with a hose. */
const BOXED = [PELVIS, CHEST, HEAD, ...[0, 1].flatMap((s) => [THIGH + s, SHIN + s, FOOT + s, UPPER_ARM + s, FOREARM + s, PALM + s])];
const AROUND = 0.2;
/** How far a point of a hose may be moved from where it was when what is near it was looked for (m). */
const ROOM = 0.4;
/** As many points at the end of an air hose are in the hands of who holds it. */
const HELD = 7;
/** How far the middle of an air hose hangs towards its end of the car while its gun mechanic sets off (m). */
const AIR_SWING = 0.5;
const GUN_RIGHT = [0.3, 0.1, -0.036] as const;
const GUN_LEFT = [0.13, 0.08, 0.02] as const;

export function createCrew(first: Wheels) {
  let wheels = first;
  const { mesh, bones, turn } = buildCrew();
  let plan: StopPlan;
  /** When the car went, or would go now (s): the pairs finish what they are doing, however long that takes. */
  let ended = 0;
  let keys: Key[][] = [];

  // Scratch, so that nothing is allocated per frame.
  const channels = new Float64Array(CHANNELS);
  const root = { x: 0, z: 0, yaw: 0 };
  const [wheel, wheelA] = [wheelPlace(), wheelPlace()];
  const [gun, nozzle, board, toolA] = [tool(), tool(), tool(), tool()];
  const guns = GUNNERS.map(() => tool());
  /** What a hand needs to hold something: where, where its fingers point, where its palm looks, and how far it is closed. */
  const hand = new Float64Array(10);
  const handA = new Float64Array(10);
  /** Where the figure is going. */
  const goal = { x: 0, z: 0, yaw: 0 };
  let car: CarNow;
  /** Where each wheel lies or stands that nobody holds. */
  const allPlaces = () => Array.from({ length: 8 }, (_, tyre) => places(tyre));
  let PLACES = allPlaces();

  /** Puts a point of the figure's own frame into `o`. */
  function local(o: { x: number; y: number; z: number }, x: number, y: number, z: number): void {
    const s = Math.sin(root.yaw);
    const c = Math.cos(root.yaw);
    o.x = root.x + x * c + z * s;
    o.y = y;
    o.z = root.z - x * s + z * c;
  }

  /*
   * The pair at the rear is worked out as if it was at the front, and turned over when it is drawn: -1 for those who
   * are. So everything about mechanics, their guns and their wheels below has its nose, or its tail, at -z.
   */
  let turned: 1 | -1 = 1;
  /** How far the right arm of who jogs is ahead, -1 to 1: a gun in that hand goes along. */
  let sway = 0;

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

  /** The gun of pair `which`: hanging in the right hand, held aside, or at the wheel on the side where he is going. */
  function gunAt(which: 0 | 1, where: GunAt, o: Tool): void {
    const { first, second } = plan.pairs[which];
    const corner = goal.x * CORNERS[first]!.side > 0 ? first : second;
    const { axle, side } = CORNERS[corner]!;
    if (where === 'carry') {
      local(o, -0.27, channels[HIP + 1]! - 0.24, 0.3);
      o.yaw = root.yaw + 0.05;
      o.pitch = 0.95;
    } else if (where === 'side') {
      local(o, -0.44, channels[HIP + 1]! - 0.11 + 0.05 * sway, 0.32 + 0.12 * channels[LEAN]! + 0.13 * sway);
      o.yaw = root.yaw - 0.15;
      o.pitch = 0.75;
    } else {
      o.yaw = facing(side);
      o.pitch = where === 'back' ? 0.4 : 0;
      o.x = side * (axle.x + axle.w / 2 - 0.012 + (where === 'near' ? 0.09 : where === 'back' ? BACK : 0));
      o.y = car.wheelY[corner]! + (where === 'back' ? 0.06 : 0);
      // To his right, so that the hose does not run into him.
      o.z = axleZ(corner) - (where === 'back' ? side * 0.14 : 0);
      bring(o);
    }
  }

  /**
   * A gun that does not catch, until it is set again at `again`: it jumps off the nut with every blow and throws arms
   * and trunk back; he shakes it, and then leans on it.
   */
  function stumble(t: number, slip: Span, again: number, side: number): void {
    const late = t - slip.from;
    if (late < 0 || t > again + 0.4) return;
    let kick = 0;
    for (const at of SLIP_BLOWS) if (late > at && at < slip.to - slip.from) kick += blowForce(at) * jump(late - at);
    kick = Math.min(1, kick);
    gun.x += side * 0.05 * kick;
    gun.y += 0.018 * kick;
    gun.pitch += 0.16 * kick;
    channels[LEAN] = channels[LEAN]! - 0.13 * kick;
    channels[TWIST] = channels[TWIST]! - 0.1 * kick;
    // Three shakes while it is off, most of all in the middle.
    const off = (t - slip.to) / (again - slip.to);
    if (off > 0 && off < 1) {
      const shake = Math.sin(Math.PI * off) ** 2 * Math.sin(6 * Math.PI * off);
      gun.pitch += 0.3 * shake;
      gun.y += 0.03 * shake;
      channels[LEAN] = channels[LEAN]! + 0.03 * shake;
    }
    // On again with force.
    channels[LEAN] = channels[LEAN]! + 0.12 * smooth(again - 0.12, again, t) * (1 - smooth(again + 0.1, again + 0.4, t));
  }

  function nozzleAt(where: NozzleAt, o: Tool): void {
    if (where === 'carry') {
      // At his right side, where the hose passes his arm.
      local(o, 0.04, 0.86, 0.64);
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

  function wheelAt(tyre: number, where: WheelAt, o: WheelPlace): void {
    const corner = tyre % 4;
    const { axle, side } = CORNERS[corner]!;
    o.tilt = 0;
    if (where === 'belly') {
      // It goes with the trunk that leans into a curve.
      const [lean, aside] = [Math.sin(channels[LEAN]!), channels[SIDE]!];
      local(o, channels[HIP]! - clamp(channels[HIP]!, -0.02, 0.02) + 0.24 * lean * Math.sin(aside), channels[HIP + 1]! + 0.09, 0.21 + axle.w / 2 + 0.25 * Math.max(0, lean * Math.cos(aside) - 0.08));
      o.yaw = root.yaw;
      o.tilt = -0.14;
    } else if (where === 'stood' || where === 'flat') {
      const spot = PLACES[tyre]![where];
      o.x = spot.x;
      o.z = spot.z;
      o.yaw = spot.yaw;
      o.y = where === 'flat' ? axle.w / 2 + 0.004 : axle.r + 0.004;
      if (where === 'flat') o.tilt = Math.PI / 2;
    } else {
      o.x = side * (where === 'car' ? axle.x : where === 'hub' ? axle.x + 0.17 : 1.4);
      o.y = where === 'out' ? axle.r + 0.004 : car.wheelY[corner]!;
      o.z = axleZ(corner);
      o.yaw = facing(side);
    }
  }
  /** Places a wheel in the world. */
  function putWheel(tyre: number, o: WheelPlace): void {
    if (tyre % 4 >= 2) {
      o.z = -o.z;
      o.yaw = Math.PI - o.yaw;
    }
    wheels.place(tyre, o);
    if (tyre % 4 >= 2) {
      o.z = -o.z;
      o.yaw = Math.PI - o.yaw;
    }
  }
  /** All wheels, as if nobody held one of them. */
  function rest(t: number): void {
    for (let i = 0; i < 8; i++) {
      const w = plan.wheels[i % 4]!;
      wheelAt(i, i < 4 ? (t < w.off.to ? 'car' : t < w.laid ? 'stood' : 'flat') : t >= w.seated ? 'car' : CORNERS[i - 4]!.side === GARAGE ? 'stood' : 'flat', wheel);
      putWheel(i, wheel);
    }
  }

  /**
   * The new wheel meets the hub askew and is wiggled on, from side to side and up and down, then pushed home. If it will
   * not go on he takes it back once, sets it again and leans into it.
   */
  function wiggle({ on, seated }: WheelPlan, t: number, side: number): void {
    const [s, d] = [t - on.from, seated - on.from];
    if (s <= 0 || s >= d + 0.35) return;
    const hard = clamp((d - WHEEL_WIGGLE) / 0.5, 0, 1);
    const home = smooth(d - 0.13, d, s);
    const amp = smooth(0.06, 0.2, s) * (1 - home) * (0.09 + 0.06 * hard);
    const again = hard * Math.sin(Math.PI * clamp((s - 0.36 * d) / (0.3 * d), 0, 1));
    const { axle } = CORNERS[side === CORNERS[0]!.side ? 0 : 1]!;
    if (s < d) wheel.x = side * (axle.x + (0.17 - 0.115 * smooth(0, 0.2, s) + 0.06 * again + 0.008 * hard * Math.sin(23 * s)) * (1 - home));
    wheel.yaw += amp * Math.sin(17 * s) + 0.05 * hard * (1 - home) * smooth(0, 0.2, s);
    wheel.tilt += amp * 0.8 * Math.cos(12.5 * s + 0.6) - 0.05 * hard * (1 - home) * smooth(0, 0.2, s);
    wheel.y += amp * 0.12 * Math.sin(14 * s);
    // His weight goes behind it.
    const push = smooth(0.05, d - 0.1, s) * (1 - smooth(d + 0.05, d + 0.35, s)) * (1 - again);
    channels[HIP + 2] = channels[HIP + 2]! + (0.05 + 0.05 * hard) * push - 0.05 * again;
    channels[HIP + 1] = channels[HIP + 1]! - 0.02 * hard * push;
    channels[LEAN] = channels[LEAN]! + 0.07 * push - 0.1 * again;
    channels[TWIST] = channels[TWIST]! + 1.6 * amp * Math.sin(17 * s);
    channels[HIP] = channels[HIP]! + 0.35 * amp * Math.sin(17 * s - 0.5);
  }
  /** An old wheel that sticks: he hangs his weight on it and rocks it from side to side until it breaks free. */
  function rock({ off, free }: WheelPlan, t: number, side: number): void {
    const [s, d] = [t - off.from, free - off.from];
    const late = d - WHEEL_FREE;
    if (late <= 0 || s <= 0 || s >= d + 0.25) return;
    const pull = smooth(0.3, 0.55, s) * (1 - smooth(d, d + 0.25, s));
    const swing = pull * (s < d ? Math.sin(9.5 * (s - 0.3)) : 0);
    wheel.yaw += 0.065 * swing;
    wheel.x += side * 0.012 * Math.abs(swing);
    channels[HIP + 2] = channels[HIP + 2]! - 0.09 * pull - 0.03 * Math.abs(swing);
    channels[HIP] = channels[HIP]! + 0.08 * swing;
    channels[LEAN] = channels[LEAN]! - 0.24 * pull;
    channels[TWIST] = channels[TWIST]! + 0.32 * swing;
  }

  function mixTool(o: Tool, a: Tool, k: number): void {
    o.x = a.x + (o.x - a.x) * k;
    o.y = a.y + (o.y - a.y) * k;
    o.z = a.z + (o.z - a.z) * k;
    o.yaw = near(a.yaw, o.yaw) + (o.yaw - near(a.yaw, o.yaw)) * k;
    o.pitch = a.pitch + (o.pitch - a.pitch) * k;
  }
  function mixWheel(o: WheelPlace, a: WheelPlace, k: number): void {
    o.x = a.x + (o.x - a.x) * k;
    o.y = a.y + (o.y - a.y) * k;
    o.z = a.z + (o.z - a.z) * k;
    o.yaw = near(a.yaw, o.yaw) + (o.yaw - near(a.yaw, o.yaw)) * k;
    o.tilt = a.tilt + (o.tilt - a.tilt) * k;
  }

  function boardAt(where: BoardAt, o: Tool): void {
    if (where === 'high') {
      // Straight up from where it was, the arrow still down.
      local(o, 0.04, 1.34, 0.36);
      o.yaw = root.yaw + 0.3;
      o.pitch = -0.2;
    } else if (where === 'up') {
      // Over to the side of the lane.
      local(o, -0.16, 1.4, 0.3);
      o.yaw = root.yaw - 1.35;
      o.pitch = -0.5;
    } else {
      local(o, 0.02, 1.14, 0.34);
      o.yaw = root.yaw + 0.27;
      o.pitch = 0.25;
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
  function grip(what: Grip, side: 0 | 1, low: boolean, tyre: number): void {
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
    if (what === 'top' || what === 'rim' || what === 'tyre') {
      const w = wheel;
      const { r, w: wide } = CORNERS[tyre % 4]!.axle;
      const s = Math.sin(w.yaw);
      const c = Math.cos(w.yaw);
      const turn = w.yaw - root.yaw;
      const st = Math.sin(turn);
      const ct = Math.cos(turn);
      let out = 0;
      let face = 0;
      if (what === 'tyre') {
        // At ten and two while it stands, at nine and three while it lies, from below when it is carried; palms on the tread.
        const up = Math.cos(w.tilt);
        const under = low ? -1 : 1;
        out = sign * (r + 0.035) * (1 - 0.11 * up);
        face = 0.05 * up;
        y = w.y + 0.17 * up * under + 0.05 * (1 - up);
        const ahead = 0.5 + 0.45 * up;
        hand[3] = st * ahead - (low ? sign * 0.25 : 0);
        hand[4] = -0.85 * (1 - up) + 0.12 * up * under;
        hand[5] = ct * ahead;
        hand[6] = -sign * ct * 0.88;
        hand[7] = -0.45 * up * under;
        hand[8] = sign * st * 0.88;
        hand[9] = 0.18;
      } else if (what === 'top') {
        out = sign * 0.11;
        face = 0.02;
        y = w.y + r + 0.015;
        hand[3] = st;
        hand[4] = -0.12;
        hand[5] = ct;
        hand[6] = -sign * 0.25;
        hand[7] = -0.95;
        hand[8] = 0;
        hand[9] = 0.22;
      } else {
        // Behind a spoke.
        out = sign * 0.1;
        face = wide / 2 + 0.045;
        y = w.y + 0.12;
        hand[3] = st;
        hand[4] = 0.15;
        hand[5] = ct;
        hand[6] = -sign * 0.7;
        hand[7] = -0.6;
        hand[8] = 0;
        hand[9] = 0.7;
      }
      x = w.x + c * out - s * face;
      z = w.z - s * out - c * face;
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
    // The fuel man's side is turned over from left to right, a pair at the rear from front to back.
    const turn = bone === NOZZLE ? -OVER : 1;
    const back = bone < NOZZLE ? turned : 1;
    const flip = back;
    const s = turn * Math.sin(o.yaw);
    const c = Math.cos(o.yaw);
    const sp = Math.sin(o.pitch);
    const cp = Math.cos(o.pitch);
    const sr = Math.sin(roll);
    const cr = Math.cos(roll);
    setBone(
      bones[bone]!, turn * o.x, o.y, back * o.z,
      flip * (c * cr + s * sp * sr), flip * cp * sr, flip * back * (-s * cr + c * sp * sr),
      s * sp * cr - c * sr, cp * cr, back * (c * sp * cr + s * sr),
      s * cp, -sp, back * c * cp,
    );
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

  /** What a figure looks at besides, and how much. */
  const eyes = { x: 0, z: 0, amount: 0 };
  const attend = (x: number, z: number, amount: number): void => {
    eyes.x = x;
    eyes.z = z;
    eyes.amount = amount;
  };
  /** Where the gun mechanics were seen last. */
  const seen = GUNNERS.map(() => ({ x: 0, z: 0 }));
  /**
   * What the crew looks at while the stop comes to its end. A gun mechanic with a hand up looks at the car controller,
   * and he at him, first at the one, then at the other. Those who wait have a look at the fuel hose now and then.
   */
  function gaze(i: number, t: number, free: number): void {
    attend(0, 0, 0);
    if (i === CONTROLLER) {
      const [a, b] = plan.pairs;
      const [ha, hb] = [a.hand.from, b.hand.from];
      const last = Math.max(a.rest?.lower.from ?? 0, b.rest?.lower.from ?? 0);
      const again = Math.min(a.rest?.raise.from ?? Infinity, b.rest?.raise.from ?? Infinity);
      const both = a.rest && b.rest ? smooth(again - 0.2, again + 0.5, t) : smooth(Math.max(ha, hb) - 0.2, Math.max(ha, hb) + 0.5, t);
      // Who comes first keeps his look until he has nodded to him.
      const late = ha <= hb ? 1 : 0;
      const turn = a.rest && b.rest ? smooth(0.62, 1.05, t - plan.pairs[1 - late]!.rest!.nod) * smooth(-0.3, 0.2, t - plan.pairs[late]!.hand.from) : 0;
      let k = late ? turn : 1 - turn;
      k += (0.5 + 0.5 * Math.sin(1.7 * t) - k) * both;
      const report = smooth(Math.min(ha, hb) - 0.3, Math.min(ha, hb) + 0.3, t) * (1 - (last ? smooth(last, last + 0.6, t) : 0));
      const [p, q] = [seen[0]!, seen[1]!];
      attend(p.x + (q.x - p.x) * k, p.z + (q.z - p.z) * k, Math.max(report, both) * (1 - free));
      return;
    }
    if (i > 3) return;
    const { rest: pause, hand: up, second } = plan.pairs[i < 2 ? 0 : 1];
    const from = i % 2 ? plan.wheels[second]!.laid + 0.9 : (pause?.lower.to ?? Infinity);
    const until = i % 2 ? plan.done : (pause?.raise.from ?? 0);
    const hose = smooth(from, from + 0.6, t) * (1 - smooth(until - 0.5, until, t)) * smooth(-0.1, 0.35, Math.sin(0.85 * t + 1.9 * i));
    const signals = i % 2 ? 0 : smooth(up.to - 0.5, up.to, t) * (pause ? 1 - smooth(pause.lower.from, pause.lower.to, t) + smooth(pause.raise.from, pause.raise.to, t) : 1);
    if (hose > 0) attend(car.port.x, car.port.z, 0.9 * hose);
    else attend(CONTROL_STOP.x, CONTROL_STOP.z, 0.85 * signals);
  }
  /** Two nods, `s` seconds after the first began. */
  const nod = (s: number): number => (s > 0 && s < 0.76 ? 0.4 * Math.sin((Math.PI * s) / 0.38) ** 2 : 0);

  /** Turns the head towards a point as high as the car, as far as a neck goes. */
  function lookAt(x: number, z: number, amount: number): void {
    z *= turned;
    let a = Math.atan2(x - root.x, z - root.z) - root.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const down = Math.atan2(0.8, Math.hypot(x - root.x, z - root.z));
    channels[LOOK] = channels[LOOK]! + (clamp(a, -1.25, 1.25) - channels[LOOK]!) * amount;
    channels[LOOK + 1] = channels[LOOK + 1]! + (down - channels[LOOK + 1]!) * amount;
  }

  /**
   * One figure at `t` seconds of the stop. `calm` lowers the raised arm again, `watch` turns the head to the car.
   * The fuel man is `pat` of the way to where he pats the car, `late` seconds after all is done. The car controller
   * has lifted his board by `free`, and is `gone` of his steps back. All look at `eyes` besides.
   */
  function figure(i: number, t: number, idle: number, calm: number, watch: number, pat: number, late: number, free: number, gone: number): void {
    const list = keys[i]!;
    let k = 0;
    while (k < list.length - 2 && list[k + 1]!.t <= t) k++;
    const a = list[k]!;
    const b = list[k + 1]!;
    const u = clamp((t - a.t) / (b.t - a.t), 0, 1);
    const e = eased(u);
    turned = isRear(i) ? -1 : 1;
    const pa = POSES[i]![a.pose];
    const pb = POSES[i]![b.pose];
    const { stand, pat: patting } = POSES[i]!;
    const { large } = PEOPLE[i]!;
    /** What hands and tools do on a long way, they do at its end. */
    let arm = e;
    sway = 0;
    if (b.walk) {
      const { time } = b.walk;
      const pw = POSES[i]![b.gait];
      const at = t - a.t;
      if (time > 1) arm = smooth(time - 0.6, time - 0.05, at);
      const [go, stop] = [smooth(0, Math.min(0.5, time * 0.45), at), smooth(time - Math.min(0.6, time * 0.5), time, at)];
      walkRoot(b.walk, at, root);
      for (let n = 0; n < CHANNELS; n++) {
        const v = pa[n]! + (pw[n]! - pa[n]!) * go;
        channels[n] = v + (pb[n]! - v) * stop;
      }
      sway = walkBody(b.walk, at, root, large, channels, b.gait === 'jog' && !b.walk.sideways ? 1 : 0) * (b.gait === 'jog' ? 1 : 0);
    } else {
      root.x = a.x + (b.x - a.x) * e;
      root.z = a.z + (b.z - a.z) * e;
      root.yaw = a.yaw + (b.yaw - a.yaw) * e;
      for (let n = 0; n < CHANNELS; n++) channels[n] = pa[n]! + (pb[n]! - pa[n]!) * e;
    }
    if (calm > 0) for (let n = 0; n < CHANNELS; n++) channels[n] = channels[n]! + (stand[n]! - channels[n]!) * calm;
    // The arm goes up before him, not through his own shoulder.
    const swing = i === FUEL_MAN ? 0 : Math.sin(Math.PI * (a.pose === 'signal' && b.pose === 'signal' ? calm : b.pose === 'signal' ? e : 0));
    channels[HAND + 2] = channels[HAND + 2]! + 0.24 * swing;
    if (!b.walk) walk(pa, a.x, a.z, a.yaw, pb, b.x, b.z, b.yaw, u, large);
    const close = eased(pat);
    if (pat > 0) {
      root.x += (FUEL_PAT.x - root.x) * close;
      root.z += (FUEL_PAT.z - root.z) * close;
      for (let n = 0; n < CHANNELS; n++) channels[n] = channels[n]! + (patting[n]! - channels[n]!) * close;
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
    breathe(i, idle, clamp((channels[HIP + 1]! - 0.6) * 4, 0, 1) * (b.walk ? Math.abs(2 * e - 1) : 1));

    if (i === CONTROLLER) {
      boardAt(a.board, toolA);
      boardAt(b.board, board);
      mixTool(board, toolA, e);
      if (free > 0) {
        // Up for all to see, then aside, in one move.
        boardAt('high', toolA);
        mixTool(toolA, board, smooth(0, 0.62, free));
        mixTool(board, toolA, 0);
        boardAt('up', toolA);
        mixTool(toolA, board, smooth(0.5, 1, free));
        mixTool(board, toolA, 0);
      }
      placeTool(BOARD, board, 0);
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
        mixTool(toolA, nozzle, close);
        mixTool(nozzle, toolA, 0);
      }
      placeTool(NOZZLE, nozzle, 0);
    } else {
      const which = i < 2 ? 0 : 1;
      if (b.tyre >= 0) {
        // From where he found it, or had it before.
        const from = a.tyre === b.tyre ? a.at : b.at;
        const carried = from === 'belly' || b.at === 'belly';
        wheelAt(b.tyre, from, wheelA);
        wheelAt(b.tyre, b.at, wheel);
        mixWheel(wheel, wheelA, carried ? arm : e);
        if (carried && from !== b.at) {
          // Clear of his knees on its way up and down.
          const out = (b.at === 'flat' || from === 'stood' ? 0.13 : 0.1) * Math.sin(Math.PI * arm);
          wheel.x += out * Math.sin(root.yaw);
          wheel.z += out * Math.cos(root.yaw);
        }
        if (b.tyre >= 4) wiggle(plan.wheels[b.tyre - 4]!, t, CORNERS[b.tyre - 4]!.side);
        else rock(plan.wheels[b.tyre]!, t, CORNERS[b.tyre]!.side);
        const { r, w } = CORNERS[b.tyre % 4]!.axle;
        // Turned over on its edge, never in the ground.
        wheel.y = Math.max(wheel.y, r * Math.abs(Math.cos(wheel.tilt)) + (w / 2) * Math.abs(Math.sin(wheel.tilt)) + 0.004);
        putWheel(b.tyre, wheel);
      } else if (a.tyre >= 0) wheelAt(a.tyre, a.at, wheel);
      if (i === GUNNERS[which]) {
        towards(a);
        gunAt(which, a.gun, toolA);
        towards(b);
        gunAt(which, b.gun, gun);
        mixTool(gun, toolA, arm);
        // The gun shakes exactly while it turns the nut.
        let shake = 0;
        if (a.gun === 'nut' && b.gun === 'nut') for (const { loosen, tighten } of plan.wheels) if (within(loosen, t) || within(tighten, t)) shake = 1;
        for (const corner of [plan.pairs[which].first, plan.pairs[which].second]) {
          const { loosen, tighten, slips } = plan.wheels[corner]!;
          if (slips.loosen) stumble(t, slips.loosen, loosen.from, CORNERS[corner]!.side);
          if (slips.tighten) stumble(t, slips.tighten, tighten.from, CORNERS[corner]!.side);
        }
        gun.y += shake * 0.004 * Math.sin(t * 131);
        gun.z += shake * 0.003 * Math.sin(t * 97 + 1);
        channels[LEAN] = channels[LEAN]! + shake * 0.012 * Math.sin(t * 83);
        // With the gun at his side the elbow is well out, so that it does not turn over.
        const held = (a.gun === 'side' ? 1 - arm : 0) + (b.gun === 'side' ? arm : 0);
        channels[FLARE + 1] = channels[FLARE + 1]! + 0.45 * held;
        placeTool(GUN + which, gun, shake * 0.09 * Math.sin(t * 109));
        mixTool(guns[which]!, gun, 0);
      }
    }

    for (const side of SIDES) {
      const [from, to] = side ? [a.right, b.right] : [a.left, b.left];
      const k1 = b.walk && b.tyre >= 0 && b.at === 'belly' && a.at === 'belly' ? 1 : arm;
      grip(from, side, a.at === 'belly', a.tyre >= 0 ? a.tyre : 0);
      handA.set(hand);
      grip(to, side, b.at === 'belly', b.tyre >= 0 ? b.tyre : 0);
      for (let k = 0; k < 10; k++) hand[k] = handA[k]! + (hand[k]! - handA[k]!) * k1;
      if (i < 4 && from !== to && from !== 'gun' && to !== 'gun') hand[1] = hand[1]! + 0.08 * Math.sin(Math.PI * k1);
      for (let k = 0; k < 3; k++) channels[HAND + side * 3 + k] = hand[k]!;
      for (let k = 0; k < 6; k++) channels[GRASP + side * 6 + k] = hand[3 + k]!;
      channels[CLOSED + side] = hand[9]!;
    }
    if (pat > 0) {
      const s = Math.sin(root.yaw);
      const c = Math.cos(root.yaw);
      // A beckoning wave: out over the roof towards the player, and flicked back towards himself.
      const out = patHeight(late);
      const sweep = waveSweep(late);
      const grab = grabbing(late);
      const at = upright ? PAT_POINT : PAT_WIDE;
      // Towards the middle of the car.
      const inward = -Math.sign(at.x);
      // At last half a step towards the nose, and the arm out to the player.
      root.z -= 0.22 * grab * close;
      const px = at.x + PAT_IN.x * out + 0.04 * sweep * inward + 0.06 * grab * inward;
      const pz = at.z + PAT_IN.z * out - 0.22 * grab;
      const urge = smooth(9.7, 10.5, late);
      const y = at.y + PAT_IN.y * out + 0.04 * grab + (upright ? PAT_HIGH.y : PAT_HIGH.wide) * urge;
      // Trunk and head go along.
      channels[LEAN] = channels[LEAN]! + (0.08 * out - 0.04 * urge * (1 - grab) + 0.08 * grab) * close;
      channels[TWIST] = channels[TWIST]! + (0.1 + 0.05 * urge) * sweep * close;
      channels[LOOK + 1] = channels[LOOK + 1]! + (0.12 * (1 - out) - 0.1 * out) * close;
      for (let k = 0; k < 6; k++) channels[GRASP + k] = channels[GRASP + k]! + (WAVE_BACK[k]! + (WAVE_OUT[k]! - WAVE_BACK[k]!) * out + (k === 0 ? 0.7 * sweep : 0) - channels[GRASP + k]!) * close;
      channels[CLOSED] = channels[CLOSED]! + (patting[CLOSED]! + (0.8 - patting[CLOSED]!) * grab - channels[CLOSED]!) * close;
      channels[HAND] = channels[HAND]! + ((px - root.x) * c - (pz - root.z) * s - channels[HAND]!) * close;
      channels[HAND + 1] = channels[HAND + 1]! + (y - channels[HAND + 1]!) * close;
      channels[HAND + 2] = channels[HAND + 2]! + ((px - root.x) * s + (pz - root.z) * c - channels[HAND + 2]!) * close;
    }
    if (watch > 0) lookAt(car.x, car.z - 0.6, watch);
    if (eyes.amount > 0) lookAt(eyes.x, eyes.z, eyes.amount);
    if (i === CONTROLLER) for (const { rest: pause } of plan.pairs) if (pause) channels[LOOK + 1] = channels[LOOK + 1]! + nod(t - pause.nod);
    if (i < 4 && i % 2 === 0) {
      seen[i / 2]!.x = root.x;
      seen[i / 2]!.z = turned * root.z;
    }
    const over = i === FUEL_MAN && OVER > 0;
    if (over) mirrorPose(channels);
    if (turned < 0) {
      mirrorPose(channels);
      poseBody(bones, i * BODY_BONES, channels, root.x, -root.z, Math.PI - root.yaw, large);
      turned = 1;
    } else poseBody(bones, i * BODY_BONES, channels, over ? -root.x : root.x, root.z, over ? -root.yaw : root.yaw, large);
  }

  /** A cubic curve through the air into `points`, from ring `from` on, `count` of them; the last one is its end. */
  // One point more, to try the middle of a piece of the hose.
  const points = new Float64Array(AIR_BONES * 3 + 3);
  const direct = new Float64Array(AIR_BONES * 3);
  function arc(o: Float64Array, from: number, count: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number): void {
    for (let k = 0; k < count; k++) {
      const t = count > 1 ? k / (count - 1) : 1;
      const q = 1 - t;
      const [w0, w1, w2, w3] = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t];
      const n = (from + k) * 3;
      o[n] = w0 * ax + w1 * bx + w2 * cx + w3 * dx;
      o[n + 1] = Math.max(0.014, w0 * ay + w1 * by + w2 * cy + w3 * dy);
      o[n + 2] = w0 * az + w1 * bz + w2 * cz + w3 * dz;
    }
  }
  const ground = { x: 0, z: 0 };
  /** Where the hose is on the ground, `far` metres along its way. */
  function lay({ points: line, at }: (typeof AIR_WAYS)[number][number], far: number): void {
    let i = 1;
    while (i < line.length - 1 && at[i]! < far) i++;
    const [a, b] = [line[i - 1]!, line[i]!];
    const k = clamp((far - at[i - 1]!) / (at[i]! - at[i - 1]!), 0, 1);
    ground.x = a[0] + (b[0] - a[0]) * k;
    ground.z = a[1] + (b[1] - a[1]) * k;
  }

  /** Whether anything was in the way of the hose since this was last cleared. */
  let moved = false;
  /** Moves point `n` of the hose out of the capsule from bone `a` to bone `b`, `thick` around. */
  function outOfLimb(n: number, mirror: number, a: number[], b: number[], thick: number): void {
    const [ux, uy, uz] = [b[12]! - a[12]!, b[13]! - a[13]!, mirror * (b[14]! - a[14]!)];
    const [px, py, pz] = [points[n]! - a[12]!, points[n + 1]! - a[13]!, points[n + 2]! - mirror * a[14]!];
    const u = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz || 1), 0, 1);
    const [dx, dy, dz] = [px - u * ux, py - u * uy, pz - u * uz];
    const square = dx * dx + dy * dy + dz * dz;
    if (square >= thick * thick || square < 1e-12) return;
    const far = Math.sqrt(square);
    moved = true;
    const out = (thick - far) / far;
    points[n] = points[n]! + out * dx;
    points[n + 1] = Math.max(0.014, points[n + 1]! + out * dy);
    points[n + 2] = points[n + 2]! + out * dz;
  }

  /** Moves point `n` of the hose out of a wheel: past its outer face, or out over its tread, whichever is nearer. */
  function outOfWheel(n: number, mirror: number, w: number, thick: number, over = false): void {
    const m = wheels.mesh.skeleton.bones[w]!.matrixWorld.elements;
    const [r, half] = [CORNERS[w % 4]!.axle.r + thick, CORNERS[w % 4]!.axle.w / 2 + thick];
    const [dx, dy, dz] = [points[n]! - m[12]!, points[n + 1]! - m[13]!, mirror * points[n + 2]! - m[14]!];
    const along = dx * m[8]! + dy * m[9]! + dz * m[10]!;
    if (Math.abs(along) >= half || dx * dx + dy * dy + dz * dz >= r * r + half * half) return;
    const [rx, ry, rz] = [dx - along * m[8]!, dy - along * m[9]!, dz - along * m[10]!];
    const rad = Math.hypot(rx, ry, rz);
    if (rad >= r) return;
    moved = true;
    // A hose that hangs from above lies over a wheel, which makes it no longer: eased in from either face.
    if (over) {
      const up = Math.sqrt(r * r - rx * rx - rz * rz) - ry;
      points[n + 1] = points[n + 1]! + up * clamp((half - Math.abs(along)) / 0.08, 0, 1);
      return;
    }
    // The face away from the car: the hose never comes from under it.
    const face = Math.abs(m[8]!) > 0.5 ? Math.sign(m[8]! * m[12]!) || 1 : Math.sign(along) || 1;
    const aside = half - face * along;
    let ox: number;
    let oy: number;
    let oz: number;
    if (aside < r - rad || rad < 1e-6) [ox, oy, oz] = [face * aside * m[8]!, face * aside * m[9]!, face * aside * m[10]!];
    else [ox, oy, oz] = [((r - rad) / rad) * rx, ((r - rad) / rad) * ry, ((r - rad) / rad) * rz];
    points[n] = points[n]! + ox;
    points[n + 1] = Math.max(0.014, points[n + 1]! + oy);
    points[n + 2] = points[n + 2]! + mirror * oz;
  }

  /** As a bone, only the place of the top of a head. */
  const crown = new Array<number>(16).fill(0);
  /** A box around each of them, as low and high in x, y and z: most points of a hose are nowhere near most of them. */
  const boxes = new Float64Array((CONTROLLER + 1) * 6);
  function box(): void {
    for (let f = 0; f <= CONTROLLER; f++) {
      const [own, b] = [f * BODY_BONES, f * 6];
      for (let c = 0; c < 3; c++) {
        const head = bones[own + HEAD]!;
        const top = head[12 + c]! + 0.13 * head[4 + c]!;
        let low = top;
        let high = top;
        for (const joint of BOXED) {
          const v = bones[own + joint]![12 + c]!;
          if (v < low) low = v;
          if (v > high) high = v;
        }
        boxes[b + c * 2] = low - AROUND;
        boxes[b + c * 2 + 1] = high + AROUND;
      }
    }
  }

  /** Who and what is near enough to the hose at hand to be in its way at all, and how many of each. */
  const nearBodies = new Int32Array(CONTROLLER + 1);
  const nearWheels = new Int32Array(8);
  let [bodiesNear, wheelsNear] = [0, 0];
  /** Looks for them around the first `count` points, with room for how far these may yet be moved. */
  function nearby(count: number, mirror: number): void {
    let [x0, x1, y0, y1, z0, z1] = [points[0]!, points[0]!, points[1]!, points[1]!, points[2]!, points[2]!];
    for (let n = 3; n < count * 3; n += 3) {
      const [x, y, z] = [points[n]!, points[n + 1]!, points[n + 2]!];
      if (x < x0) x0 = x;
      else if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      else if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      else if (z > z1) z1 = z;
    }
    x0 -= ROOM, x1 += ROOM, y0 -= ROOM, y1 += ROOM, z0 -= ROOM, z1 += ROOM;
    if (mirror < 0) [z0, z1] = [-z1, -z0];
    bodiesNear = 0;
    for (let f = 0; f <= CONTROLLER; f++) {
      const b = f * 6;
      if (x1 >= boxes[b]! && x0 <= boxes[b + 1]! && y1 >= boxes[b + 2]! && y0 <= boxes[b + 3]! && z1 >= boxes[b + 4]! && z0 <= boxes[b + 5]!) nearBodies[bodiesNear++] = f;
    }
    wheelsNear = 0;
    for (let w = 0; w < 8; w++) {
      const m = wheels.mesh.skeleton.bones[w]!.matrixWorld.elements;
      const far = CORNERS[w % 4]!.axle.r + CORNERS[w % 4]!.axle.w / 2 + 0.07;
      if (x1 >= m[12]! - far && x0 <= m[12]! + far && y1 >= m[13]! - far && y0 <= m[13]! + far && z1 >= m[14]! - far && z0 <= m[14]! + far) nearWheels[wheelsNear++] = w;
    }
  }

  /** Puts these in place of the first points, without making a list of them. */
  function corners(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number): void {
    points[0] = ax, points[1] = ay, points[2] = az, points[3] = bx, points[4] = by, points[5] = bz;
    points[6] = cx, points[7] = cy, points[8] = cz, points[9] = dx, points[10] = dy, points[11] = dz;
  }

  /**
   * Moves point `n` of the hose out of everybody and every wheel. `arms`: also out of the holder's own arms, which is
   * for all of an air hose but its end in his hands.
   */
  function outOfAll(n: number, mirror: number, holder: number, thick = 0, notHolder = false, arms = false): void {
    for (let i = 0; i < bodiesNear; i++) {
      const f = nearBodies[i]!;
      if (notHolder && f === holder) continue;
      const own = f * BODY_BONES;
      const [x, y, z, b] = [points[n]!, points[n + 1]!, mirror * points[n + 2]!, f * 6];
      if (x < boxes[b]! || x > boxes[b + 1]! || y < boxes[b + 2]! || y > boxes[b + 3]! || z < boxes[b + 4]! || z > boxes[b + 5]!) continue;
      for (const [from, to, around] of LEGS) outOfLimb(n, mirror, bones[own + from]!, bones[own + to]!, around + thick);
      outOfLimb(n, mirror, bones[own + PELVIS]!, bones[own + CHEST]!, 0.15 + thick);
      // Neck and head.
      const head = bones[own + HEAD]!;
      for (let c = 12; c < 15; c++) crown[c] = head[c]! + 0.13 * head[c - 8]!;
      outOfLimb(n, mirror, bones[own + CHEST]!, head, 0.125 + thick);
      outOfLimb(n, mirror, head, crown, 0.14 + thick);
      // His own hands have the end of it; all other arms are in its way.
      if (f !== holder || arms) for (let side = 0; side < 2; side++) {
        outOfLimb(n, mirror, bones[own + UPPER_ARM + side]!, bones[own + FOREARM + side]!, 0.065 + thick);
        outOfLimb(n, mirror, bones[own + FOREARM + side]!, bones[own + PALM + side]!, 0.055 + thick);
      }
    }
    // The wheels last: they give way least.
    for (let i = 0; i < wheelsNear; i++) outOfWheel(n, mirror, nearWheels[i]!, 0.045 + thick, notHolder);
  }

  /** The hose goes around the legs and bellies of the crew and around the wheels, between its two ends. */
  function clearOfAll(which: 0 | 1): void {
    const mirror = which ? -1 : 1;
    const middle = AIR_BONES * 3;
    nearby(AIR_BONES, mirror);
    for (let pass = 0; pass < 3; pass++) {
      if (pass) for (let n = 9; n < middle - 9; n++) points[n] = points[n]! * 0.5 + (points[n - 3]! + points[n + 3]!) * 0.25;
      // The middles of its pieces first, which move both ends, then the points.
      for (let k = 3; k < AIR_BONES - 3; k++) {
        const n = k * 3;
        for (let c = 0; c < 3; c++) points[middle + c] = (points[n + c]! + points[n + 3 + c]!) / 2;
        // With room to spare: a straight piece cuts the corner of what its middle only just clears.
        outOfAll(middle, mirror, GUNNERS[which]!, 0.008, false, k < AIR_BONES - HELD);
        for (let c = 0; c < 3; c++) {
          const by = points[middle + c]! - (points[n + c]! + points[n + 3 + c]!) / 2;
          points[n + c] = points[n + c]! + by;
          points[n + 3 + c] = points[n + 3 + c]! + by;
        }
      }
      for (let k = 3; k < AIR_BONES - 2; k++) outOfAll(k * 3, mirror, GUNNERS[which]!, 0, false, k < AIR_BONES - HELD);
    }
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
    // A cubic curve: straight down from the top, and into the nozzle from behind, as slack as its length makes it.
    let [by, dy] = [0, 0];
    const dx = ex - s * 0.5;
    const dz = ez - c * 0.5 + 0.2;
    const length = hoseLength();
    // As long as it is also where it has to go round a wheel or somebody: the sag is found with that done.
    let [short, slack] = [-0.6, 2];
    let round = false;
    moved = false;
    for (let pass = 0; pass < 12; pass++) {
      // Without obstacles at first; what came of it is then tried with them, and only if one is met again with each.
      const sag = (short + slack) / 2;
      by = ay - 0.95 - sag;
      dy = ey + sp * 0.5 - 0.28 - 0.4 * sag;
      if (round || pass === 11) {
        // A curve stays within the points that shape it: what is near those is near the hose.
        corners(-OVER * ax, ay, az, -OVER * ax, by, az, -OVER * dx, dy, dz, -OVER * ex, ey, ez);
        nearby(4, 1);
      }
      let long = 0;
      for (let k = 0; k < HOSE_BONES; k++) {
        const t = k / (HOSE_BONES - 1);
        const q = 1 - t;
        const w0 = q * q * q + 3 * q * q * t;
        const w2 = 3 * q * t * t;
        const w3 = t * t * t;
        const n = k * 3;
        points[n] = -OVER * (w0 * ax + w2 * dx + w3 * ex);
        points[n + 1] = q * q * q * ay + 3 * q * q * t * by + w2 * dy + w3 * ey;
        points[n + 2] = w0 * az + w2 * dz + w3 * ez;
        if ((round || pass === 11) && k > 0 && k < HOSE_BONES - 1) outOfAll(n, 1, FUEL_MAN, 0.025, true);
        if (k) long += Math.hypot(points[n]! - points[n - 3]!, points[n + 1]! - points[n - 2]!, points[n + 2]! - points[n - 1]!);
      }
      if (long > length) slack = sag;
      else short = sag;
      if (pass === 11 && !round && moved) [short, slack, round, pass] = [-0.6, 2, true, -1];
    }
    for (let k = 0; k < HOSE_BONES; k++) {
      const [p, q] = [Math.max(0, k - 1) * 3, Math.min(HOSE_BONES - 1, k + 1) * 3];
      let tx = points[q]! - points[p]!;
      let ty = points[q + 1]! - points[p + 1]!;
      let tz = points[q + 2]! - points[p + 2]!;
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
        points[k * 3]!, points[k * 3 + 1]!, points[k * 3 + 2]!,
        ty * zz - tz * zy, tz * zx - tx * zz, tx * zy - ty * zx, tx, ty, tz, zx, zy, zz,
      );
    }
  }

  /**
   * The air hose of a pair hangs from its boom to the gun. When the gun mechanic goes round the car it lies down behind
   * him on the ground; when he is done he lets go of it, and it is drawn back.
   */
  function airHose(which: 0 | 1, t: number): void {
    const { round, reel, first, second } = plan.pairs[which];
    const o = guns[which]!;
    const [tx, ty, tz] = [AIR_TOP.x + (which ? 0 : Math.sign(AIR_TOP.x) * AIR_OUT), AIR_TOP.y, axleZ(second) + AIR_TOP.z + (which ? 0 : AIR_BACK)];
    // Reeled in at one speed, but for its start and its end, and at last it swings out twice.
    const back = steady(clamp((t - reel.from) / (reel.to - reel.from), 0, 1));
    const after = clamp((t - reel.to + 0.2) / 1.4, 0, 1);
    const swing = 0.1 * Math.sin(4 * Math.PI * after) * (1 - after);
    const on = smooth(round.from + 0.1, round.from + 0.88 * (round.to - round.from), t);
    // Past the hub, so that it is not in the way of the carrier, while he has the old wheel in hand.
    const beside = ({ off: o, aside, on, tighten }: StopPlan['wheels'][number]) => smooth(o.from + 0.3, aside, t) * (1 - smooth(on.from + 0.75, tighten.from, t));
    const near1 = beside(plan.wheels[first]!);
    const way = AIR_WAYS[which]![on > 0 ? 1 : 0]!;
    const whole = way.at.at(-1)!;
    const reached = on > 0 ? on * (way.at[4]! + (whole - way.at[4]!) * beside(plan.wheels[second]!)) : near1 * whole;
    const s = reached * (1 - back);
    // It is down before he gets up, so that he does not run through it.
    const { to: tight } = plan.wheels[first]!.tighten;
    const { off: pull } = plan.wheels[first]!;
    const lies = Math.max(smooth(pull.from + 0.1, pull.from + 1, t), smooth(tight - 0.25, tight + 0.3, t)) * (1 - smooth(0.7, 1, back));
    // The end of it: below the grip of the gun, or on the ground, and at last hanging down.
    const [cp, sp] = [Math.cos(o.pitch), Math.sin(o.pitch)];
    const [gs, gc] = [Math.sin(o.yaw), Math.cos(o.yaw)];
    let ex = o.x - gs * (cp * 0.28 + sp * 0.19);
    let ey = o.y + sp * 0.28 - cp * 0.19;
    let ez = o.z - gc * (cp * 0.28 + sp * 0.19);
    lay(way, s);
    const off = smooth(reel.from, reel.from + 0.5, t);
    ex += (ground.x + (tx - ground.x) * (1 - lies) - ex) * off;
    ey += (0.02 + 1.4 * (1 - lies) - ey) * off;
    ez += (ground.z + (tz - ground.z) * (1 - lies) - ez) * off;
    ez += swing;
    /** Which way it comes from, to loop below the gun. */
    let dx = tx - ex;
    let dz = tz - ez;
    let l = Math.max(0.5, Math.hypot(dx, dz));
    arc(direct, 0, AIR_BONES, tx, ty, tz, tx, ty - 1.2 + 0.6 * off * (1 - lies), tz, ex + (dx / l) * 0.3 * (1 - off), Math.max(0.02, ey - 0.5 * (1 - off)), ez + (dz / l) * 0.3 * (1 - off), ex, ey, ez);
    if (lies > 0) {
      const [sx, sz] = way.points[0]!;
      // Towards the car on its way down, clear of the head of who runs by.
      // It meets the ground flat, in the direction in which it goes on there.
      const turn = smooth(0, 0.4, on);
      const [[ax, az], [bx, bz]] = [AIR_WAYS[which]![0]!.points[1]!, AIR_WAYS[which]![1]!.points[2]!];
      const [la, lb] = [Math.hypot(ax - sx, az - sz) || 1, Math.hypot(bx - sx, bz - sz) || 1];
      const fx = ((ax - sx) / la) * (1 - turn) + ((bx - sx) / lb) * turn;
      const fz = ((az - sz) / la) * (1 - turn) + ((bz - sz) / lb) * turn;
      arc(points, 0, AIR_DOWN, tx, ty, tz, sx - 0.42, 1.8, tz, sx - fx * 0.55, 0.014, sz - fz * 0.55, sx, 0.014, sz);
      for (let k = 0; k < AIR_ALONG; k++) {
        lay(way, (s * (k + 1)) / AIR_ALONG);
        const n = (AIR_DOWN + k) * 3;
        points[n] = ground.x;
        points[n + 1] = 0.014;
        points[n + 2] = ground.z;
      }
      const [px, pz] = [ground.x, ground.z];
      dx = ex - px;
      dz = ez - pz;
      l = Math.hypot(dx, dz) || 1;
      // On the way it comes from behind him.
      const trail = -0.4 * Math.min(smooth(0, 0.12, on), 1 - smooth(0.9, 1, on));
      const [hx, hz] = [Math.sin(o.yaw), Math.cos(o.yaw)];
      // Not from its first point, which is the last one on the ground.
      arc(points, AIR_DOWN + AIR_ALONG - 1, AIR_UP + 1, px, 0.014, pz, px + dx * 0.5, 0.014, pz + dz * 0.5, ex + trail * hx, Math.max(0.014, ey - 0.45 * (1 - off)), ez + trail * hz, ex, ey, ez);
      for (let n = 0; n < direct.length; n++) points[n] = direct[n]! + (points[n]! - direct[n]!) * lies;
      // Rounds the corners off, between ends that stay.
      for (let pass = 0; pass < 6; pass++) for (let n = 3 + (pass % 2) * 3; n < direct.length - 3; n += 6) for (let c = n; c < n + 3; c++) {
        points[c] = points[c]! * 0.3 + (points[c - 3]! + points[c + 3]!) * 0.35;
      }
    } else points.set(direct);
    // As he sets off through where it hangs, it swings out ahead of him, so that it does not flip over him.
    const aside = AIR_SWING * (1 - smooth(1.5, 2.5, t));
    if (aside > 0) for (let k = 1; k < AIR_BONES - 1; k++) points[k * 3 + 2] = points[k * 3 + 2]! - aside * Math.sin((Math.PI * k) / (AIR_BONES - 1));
    clearOfAll(which);
    // Rings across it, each turned as little as possible against the one before.
    const mirror = which ? -1 : 1;
    let [rx, ry, rz] = [0, 0, 1];
    for (let k = 0; k < AIR_BONES; k++) {
      const [p, q] = [Math.max(0, k - 1) * 3, Math.min(AIR_BONES - 1, k + 1) * 3];
      let ux = points[q]! - points[p]!;
      let uy = points[q + 1]! - points[p + 1]!;
      let uz = mirror * (points[q + 2]! - points[p + 2]!);
      const m = Math.hypot(ux, uy, uz) || 1;
      ux /= m;
      uy /= m;
      uz /= m;
      const dot = rx * ux + ry * uy + rz * uz;
      rx -= dot * ux;
      ry -= dot * uy;
      rz -= dot * uz;
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl;
      ry /= rl;
      rz /= rl;
      setBone(bones[AIR + which * AIR_BONES + k]!, points[k * 3]!, points[k * 3 + 1]!, mirror * points[k * 3 + 2]!, uy * rz - uz * ry, uz * rx - ux * rz, ux * ry - uy * rx, ux, uy, uz, rx, ry, rz);
    }
  }

  let inMirror = false;
  let upright = true;
  return {
    mesh,
    /** Whether the player's screen is higher than wide: the wave comes to where they look. */
    upright(on: boolean): void {
      upright = on;
    },
    /** Whether the crew is seen in a mirror: what is written on them and on the board stays readable. */
    mirror(mirrored: boolean): void {
      if (mirrored === inMirror) return;
      inMirror = mirrored;
      turn?.(mirrored);
    },
    /** The wheels of another car: `setPlan` has to follow. */
    setWheels(next: Wheels): void {
      wheels = next;
      // Where the wheels lie and stand goes with the axles of the car.
      PLACES = allPlaces();
    },
    setPlan(next: StopPlan): void {
      plan = next;
      keys = [gunnerKeys(0, plan), carrierKeys(0, plan), gunnerKeys(1, plan), carrierKeys(1, plan), fuelKeys(plan), controlKeys(plan)];
    },
    /**
     * Draws a moment: `t` seconds into its phase, `since` seconds after the car stood still (also while it leaves; 0
     * before, and not more than when all is done until it leaves). `pat`: how near the fuel man is to the car he pats,
     * `late` seconds after all is done. `free`: how far the board is lifted. `idle` runs on all the time, for the small motion of people who wait.
     */
    show(phase: RoundPhase, t: number, since: number, now: CarNow, idle: number, pat: number, late: number, free: number): void {
      car = now;
      if (phase === 'stopped') ended = plan.done + Math.max(0, late);
      else if (phase !== 'leaving' || ended < plan.done) ended = plan.done;
      const own = phase === 'stopped' ? plan.done + late : phase === 'leaving' ? ended + t : phase === 'over' ? ended + LEAVE_TIME + t : 0;
      const gone = phase === 'over' ? 1 : phase === 'leaving' ? clamp(t / 0.8, 0, 1) : 0;
      rest(own);
      for (let i = 0; i <= CONTROLLER; i++) {
        // The board is up, the car goes: the arms come down again, one after the other.
        const calm = phase === 'over' ? 1 : phase === 'leaving' ? smooth(0.08 + 0.09 * i, 0.68 + 0.09 * i, t) : 0;
        let watch = 0;
        if (phase === 'arriving') watch = smooth(0.2, 1 + 0.1 * i, t);
        else if (phase === 'stopped') watch = Math.min(1, 1 - smooth(0, 0.5, t) + through(plan.down, t) * (i >= FUEL_MAN ? 0.8 : 0) + smooth(plan.done, plan.done + 0.6, t) * 0.8);
        else if (phase === 'leaving') watch = 1 - smooth(2.2, 3, t);
        if (phase === 'stopped') gaze(i, t, free);
        else attend(0, 0, 0);
        figure(i, i < FUEL_MAN ? own : since, idle, calm, watch, i === FUEL_MAN ? pat : 0, late, free, gone);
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
      box();
      hose();
      airHose(0, own);
      airHose(1, own);
    },
  };
}
