import { Matrix4, Mesh, Raycaster, SkinnedMesh, Texture, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ARRIVE_TIME, LEAVE_TIME, RUN_ON } from '../round/phase.ts';
import type { RoundMoment, RoundPhase } from '../round/phase.ts';
import { hoodPoseFor, fovFor } from '../camera/controller.ts';
import { project } from '../camera/framing.ts';
import { JUMP_TIME, jumpPose, jumpProgress } from '../camera/jump.ts';
import { passing } from '../round/passing.ts';
import { standingPose } from '../camera/pose.ts';
import { LIFT, PAT_FIRST, PAT_SECOND, boardFree, lastPat, stopPlan } from '../round/stop-plan.ts';
import { FUEL_PORT } from './car.ts';
import { carShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { buildCurrentCar } from './current-car.ts';
import type { Car } from './car.ts';
import { carPlace, newPlace } from './drive.ts';
import { buildPit } from './pit.ts';
import { lons } from './tracks/lons/index.ts';
import { spank } from './tracks/spank/index.ts';
import { driveOn } from '../round/way.ts';
import { LONS } from '../track/lons.ts';
import { SPANK } from '../track/spank.ts';
import type { PitScene } from './pit.ts';
import { createPlay } from './play.ts';
import type { Play } from './play.ts';
import { BODY_BONES as BODY, CHEST, CLOSED, ELBOW_MID, FINGERS, FLARE, FOOT, FOREARM, HAND, HEAD, KNEE_MID, LOOK, PALM, PELVIS, SHIN, THIGH, TIPS, TOES, UPPER_ARM, poseBody } from './crew-body.ts';
import { AIR, AIR_BONES, BOARD, EXTINGUISHER, FIGURES, GUN, HOSE, NOZZLE, SIGN, TIP } from './crew.ts';
import { FUEL_PAT, GUNNERS, PEOPLE, POSES, isRear } from './crew-plan.ts';
import { createHands } from './hands.ts';
import { GARAGE } from '../sides.ts';
import { CORNERS } from './wheels.ts';
import { glassCenter, glassOutline } from './windscreen.ts';

// Drawn on a canvas, which does not exist here.
vi.mock('./hand-textures.ts', () => ({ clothTextures: () => ({}), gloveTextures: () => ({}) }));
vi.mock('./textures.ts', async (original) => ({
  ...(await original<typeof import('./textures.ts')>()),
  createLiveryTexture: () => new Texture(),
  createRoughnessTexture: () => new Texture(),
}));
vi.mock('./pit/signs.ts', async (original) => ({ ...(await original<typeof import('./pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./crew-kit.ts', async (original) => ({ ...(await original<typeof import('./crew-kit.ts')>()), createCrewSheet: () => ({}) }));
vi.mock('./tracks/lons/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/lons/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./tracks/spank/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/spank/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./tracks/neubuerger/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/neubuerger/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./tracks/nightona/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/nightona/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./tracks/loosail/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/loosail/ground.ts')>()), createLaneTexture: () => new Texture() }));

/** The fuel man works on the side of the garages: the plan is written for the car's left, with its left hand on the car. */
const PAT_HAND = GARAGE > 0 ? 1 : 0;
/** With the GT3 also its own length, in which the carriers wait beside the box and come later with their second wheels. */
const LATE = carShape().secondWheelsLater !== undefined;
const STOPS = LATE ? [20, 30, 32.5, 120] : [20, 30, 120];
/** More lengths and seeds for that, with the number of the stop's timetable. */
const late = (list: [number, number][]): [number, number][] => (LATE ? list : []);
/** How deep the axis of figure `i`'s arms is in wheel `k` (with 0.045 m for the arm itself), the deepest of it. */
function wheelInArm(k: number, i: number): number {
  const { r, w } = CORNERS[k % 4]!.axle;
  const inside = car.wheels.mesh.skeleton.bones[k]!.matrixWorld.clone().invert();
  const at = (bone: number) => new Vector3().setFromMatrixPosition(crew.skeleton.bones[i * BODY + bone]!.matrixWorld);
  let deepest = -9;
  for (const side of [0, 1]) for (const along of [0.15, 0.55, 0.95]) {
    const q = at(UPPER_ARM + side).lerp(at(FOREARM + side), along).applyMatrix4(inside);
    deepest = Math.max(deepest, Math.min(r - Math.hypot(q.x, q.y), w / 2 - Math.abs(q.z)) + 0.045);
  }
  return deepest;
}
/** The hand that has the gun, and the other one: those at the rear are left-handed. */
const gunHand = (figure: number) => (isRear(figure) ? 0 : 1);
const freeHand = (figure: number) => 1 - gunHand(figure);
const DT = 1 / 60;
let car: Car;
let pit: PitScene;
let play: Play;
let crew: SkinnedMesh;
function setUp(): void {
  car = buildCurrentCar();
  pit = buildPit(lons);
  play = createPlay(car, pit);
  crew = pit.group.getObjectByName('crew') as SkinnedMesh;
}
// A fresh box for each: who waits shifts his weight by the time gone by, which would else hang on the tests run before.
beforeEach(setUp);

/** Shows a moment directly. */
function show(phase: RoundPhase, t: number, stop = 30, off?: number, seed = 0): void {
  const moment: RoundMoment = { phase, t, stop, off, seed };
  play.step(DT, moment);
  play.apply(1);
}

/** Every `every`-th vertex of a mesh made of bones, as it is shown now, with the number of its bone. */
function vertices(mesh: SkinnedMesh, visit: (p: Vector3, bone: number) => void, every = 1): void {
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
  const position = mesh.geometry.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < position.count; i += every) {
    v.fromBufferAttribute(position, i);
    mesh.applyBoneTransform(i, v);
    visit(v, mesh.geometry.getAttribute('skinIndex').getX(i));
  }
}
const boneOf = (figure: number, bone: number) => crew.skeleton.bones[figure * BODY + bone]!.matrixWorld.elements;
/** The middle of a figure's left (0) or right (1) palm. */
function palm(figure: number, hand: number): Vector3 {
  const f = boneOf(figure, PALM + hand);
  return new Vector3(f[12]! - f[4]! * 0.085, f[13]! - f[5]! * 0.085, f[14]! - f[6]! * 0.085);
}
/** The distance between the middles of a forearm and of the legs of the same body. */
function armToLegs(bone: (n: number) => ArrayLike<number>, arm: number): number {
  const at = (n: number) => new Vector3(bone(n)[12], bone(n)[13], bone(n)[14]);
  const [elbow, wrist] = [at(FOREARM + arm), at(PALM + arm)];
  let least = 9;
  for (const leg of [0, 1]) for (const [from, to] of [[THIGH, SHIN], [SHIN, FOOT]] as const) {
    const a = at(from + leg);
    const way = at(to + leg).sub(a);
    for (let k = 0; k <= 10; k++) {
      const p = elbow.clone().lerp(wrist, k / 10);
      const u = Math.min(1, Math.max(0, p.clone().sub(a).dot(way) / way.lengthSq()));
      least = Math.min(least, p.distanceTo(a.clone().addScaledVector(way, u)));
    }
  }
  return least;
}
const wheelBone = (k: number) => (car.wheels.mesh.skeleton.bones[k]!.matrixWorld.elements);

// Not yet met by the GT3 (openspec/changes/class-gt3/design.md, "Open").

describe('the car on its way', () => {
  it('stands exactly at its mark from the moment it has stopped', () => {
    for (const [phase, t] of [['arriving', ARRIVE_TIME], ['stopped', 0], ['stopped', 30], ['leaving', 0]] as const) {
      show(phase, t);
      expect(car.group.position.toArray(), `${phase} ${t}`).toEqual([0, 0, 0]);
      expect([car.group.rotation.x, car.group.rotation.y, car.group.rotation.z].map(Math.abs)).toEqual([0, 0, 0]);
    }
  });

  it('brakes without a jolt, never rolls back, and dives a little', () => {
    const plan = stopPlan(30);
    const at = (t: number) => (carPlace({ phase: 'arriving', t, stop: 30 }, plan, newPlace()));
    expect(at(0).z).toBeGreaterThan(40);
    let [fastest, dive] = [0, 0];
    for (let t = 0; t < ARRIVE_TIME; t += DT) {
      const [a, b] = [at(t), at(Math.min(ARRIVE_TIME, t + DT))];
      if (t < ARRIVE_TIME - 2 * DT) expect(b.z).toBeLessThan(a.z);
      fastest = Math.max(fastest, (a.z - b.z) / DT);
      dive = Math.min(dive, a.pitch);
    }
    expect(fastest).toBeLessThan(17);
    expect((at(ARRIVE_TIME - 0.1).z - at(ARRIVE_TIME).z) / 0.1).toBeLessThan(0.3);
    expect(dive).toBeLessThan(-0.005);
    expect(dive).toBeGreaterThan(-0.012); // the splitter stays off the ground
  });

  it('is out of sight before, and drives on past the end of the round until it is far behind the end of the lane', () => {
    show('ready', 1);
    expect(car.group.visible).toBe(false);
    show('leaving', LEAVE_TIME);
    const end = car.group.position.z;
    expect(end + 2.4).toBeLessThan(-28);
    let last = end;
    for (let t = DT; t < RUN_ON; t += DT) {
      show('over', t);
      expect(car.group.visible).toBe(true);
      // On at the limit of the pit lane, without a jolt between the phases.
      expect((last - car.group.position.z) / DT).toBeGreaterThan(t < 2 * DT ? 0 : 16);
      expect((last - car.group.position.z) / DT).toBeLessThan(17.5);
      last = car.group.position.z;
    }
    expect(last + 2.4).toBeLessThan(-60);
    for (const t of [RUN_ON, RUN_ON + 1]) {
      show('over', t);
      expect(car.group.visible).toBe(false);
    }
  });

  it('has its headlights on from afar, and off before it stands', () => {
    const lights = car.group.getObjectByName('headlights')!;
    show('arriving', 1);
    expect(lights.visible).toBe(true);
    for (const [phase, t] of [['arriving', ARRIVE_TIME - 0.5], ['stopped', 5], ['leaving', 1]] as const) {
      show(phase, t);
      expect(lights.visible).toBe(false);
    }
  });

  it('rolls its wheels without slipping, and they stand still with the car', () => {
    /** Turn of a wheel about its axle, from the direction of one spoke. */
    const angle = (k: number) => Math.atan2(wheelBone(k)[6]!, wheelBone(k)[5]!);
    for (const k of [0, 1, 2, 3]) {
      show('arriving', 3.5);
      const [a, z0] = [angle(k), car.group.position.z];
      show('arriving', 3.51);
      const [b, z1] = [angle(k), car.group.position.z];
      expect(b - a).toBeCloseTo((z1 - z0) / CORNERS[k]!.axle.r, 5);
    }
    show('stopped', 0.1);
    const still = [...wheelBone(1)];
    show('stopped', 0.2);
    expect([...wheelBone(1)]).toEqual(still);
  });

  it('has its four wheels under it all the way, and the front ones steer', () => {
    let most = 0;
    for (const [phase, end] of [['arriving', ARRIVE_TIME], ['leaving', LEAVE_TIME]] as const) for (let t = 0; t < end; t += 0.1) {
      show(phase, t);
      car.group.updateMatrixWorld(true);
      for (let k = 0; k < 4; k++) {
        const { axle, side } = CORNERS[k]!;
        const e = wheelBone(phase === 'leaving' ? k + 4 : k);
        const hub = new Vector3(side * axle.x, 0, axle.z).applyMatrix4(car.group.matrixWorld);
        expect(Math.hypot(e[12]! - hub.x, e[14]! - hub.z), `wheel ${k} at ${phase} ${t.toFixed(1)}`).toBeLessThan(0.01);
        // The axle of a rear wheel lies across the car; the front ones turn from it.
        const across = new Vector3(e[8], e[9], e[10]).normalize().applyQuaternion(car.group.quaternion.clone().invert());
        const turn = Math.asin(Math.abs(across.z));
        if (k > 1) expect(turn).toBeLessThan(0.012);
        else most = Math.max(most, turn);
      }
    }
    expect(most).toBeGreaterThan(0.12);
  });

  it('turns every wheel the way it goes, so that none slides', () => {
    const axles = () => [0, 1, 2, 3].map((k) => {
      const e = wheelBone(k);
      return { hub: new Vector3(e[12], 0, e[14]), across: new Vector3(e[8], 0, e[10]).normalize() };
    });
    let checked = 0;
    for (const [phase, end] of [['arriving', ARRIVE_TIME], ['leaving', LEAVE_TIME]] as const) for (let t = 0.1; t < end - 0.1; t += 0.1) {
      // The old wheels are on the car as it comes, the new ones as it goes.
      const at = (when: number) => {
        show(phase, when);
        return phase === 'arriving' ? axles() : [4, 5, 6, 7].map((k) => {
          const e = wheelBone(k);
          return { hub: new Vector3(e[12], 0, e[14]), across: new Vector3(e[8], 0, e[10]).normalize() };
        });
      };
      const [before, now, after] = [at(t - 0.005), at(t), at(t + 0.005)];
      for (let k = 0; k < 4; k++) {
        const way = after[k]!.hub.sub(before[k]!.hub);
        if (way.length() < 0.01) continue;
        checked++;
        expect(Math.abs(way.normalize().dot(now[k]!.across)), `wheel ${k} at ${phase} ${t.toFixed(1)}`).toBeLessThan(0.02);
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it('rises on its jacks with drooping wheels, which are back on the ground at the end', () => {
    show('stopped', 1);
    expect(car.group.position.y).toBeCloseTo(LIFT, 6);
    expect(wheelBone(0)[13]).toBeCloseTo(CORNERS[0]!.axle.y + LIFT - 0.03, 5);
    show('stopped', 29.8);
    expect(car.group.position.y).toBe(0);
    expect(wheelBone(4)[13]).toBeCloseTo(CORNERS[0]!.axle.y, 6);
  });
});

describe('the crew', () => {
  it('keeps clear of the car on its way in and out with everything it has', () => {
    const moments: [RoundPhase, number][] = [];
    for (let t = 0; t <= ARRIVE_TIME; t += 0.2) moments.push(['arriving', t]);
    for (let t = 0; t <= LEAVE_TIME; t += 0.1) moments.push(['leaving', t]);
    const place = newPlace();
    for (const stop of STOPS) {
      const plan = stopPlan(stop);
      let step = 0;
      for (const [phase, t] of moments) {
        // Off in time, and only after a few seconds more, in the middle of a pat.
        const over = step++ % 2 ? 0 : PAT_FIRST + JUMP_TIME.standing;
        show('stopped', stop + over, stop, stop + over - JUMP_TIME.standing);
        show(phase, t, stop);
        const { x, z, yaw } = carPlace({ phase, t, stop }, plan, place);
        const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
        let [nearest, who] = [9, -1];
        const visit = (p: Vector3, bone: number) => {
          // The raised board and the hoses are above the car.
          if (p.y > 1.25) return;
          const across = Math.max(0, Math.abs((p.x - x) * c - (p.z - z) * s) - 0.95);
          const along = Math.max(0, Math.abs((p.x - x) * s + (p.z - z) * c) - 2.39);
          const far = Math.hypot(across, along);
          if (far < nearest) [nearest, who] = [far, bone];
        };
        vertices(crew, visit, 5);
        const lying = phase === 'leaving' ? [0, 1, 2, 3] : [4, 5, 6, 7];
        vertices(car.wheels.mesh, (p, bone) => lying.includes(bone) && visit(p, 1000 + bone), 5);
        expect(nearest, `bone ${who} at ${phase} ${t.toFixed(1)}, stop ${stop}`).toBeGreaterThan(0.2);
      }
    }
  });

  it('never comes near the player who stands before the car', () => {
    const moments: [RoundPhase, number][] = [];
    for (let t = 0; t <= ARRIVE_TIME; t += 0.25) moments.push(['arriving', t]);
    for (let t = 0; t <= 30; t += 0.5) moments.push(['stopped', t]);
    for (let t = 0; t <= LEAVE_TIME; t += 0.25) moments.push(['leaving', t]);
    for (const [phase, t] of moments) {
      show(phase, t);
      for (const aspect of [390 / 844, 844 / 390]) {
        const { x, z } = standingPose(aspect).position;
        vertices(crew, (p, bone) => expect(Math.hypot(p.x - x, p.z - z), `${phase} ${t}`).toBeGreaterThan(bone < 4 * BODY || bone < NOZZLE && bone >= GUN || bone >= AIR ? 0.6 : 0.8), 43);
      }
    }
  });

  it.each(STOPS)('has the guns on the nuts, the hose in the car and the wheels in the hands when the plan says so (stop %i)', (stop) => {
    const plan = stopPlan(stop);
    const bone = (k: number) => crew.skeleton.bones[k]!.matrixWorld.elements;
    plan.pairs.forEach(({ first, second }, which) => [first, second].forEach((i) => {
      const w = plan.wheels[i]!;
      const { axle, side } = CORNERS[i]!;
      const [gunner, carrier] = [GUNNERS[which]!, GUNNERS[which]! + 1];
      for (const span of [w.loosen, w.tighten]) {
        for (const k of [0.02, 0.5, 0.98]) {
          show('stopped', span.from + (span.to - span.from) * k, stop);
          const g = bone(GUN + which);
          const nut = new Vector3(side * (axle.x + axle.w / 2), axle.y + LIFT - 0.03, axle.z);
          expect(nut.distanceTo(new Vector3(g[12], g[13], g[14])), `gun ${which} at ${span.from}`).toBeLessThan(0.03);
        }
      }
      // The gun mechanic has the old wheel, the carrier the new one, and then the old one.
      const { r } = axle;
      for (const [t, wheel, who, hands] of [[w.off.to, i, gunner, [freeHand(gunner)]], [w.on.from, i + 4, carrier, [0, 1]], [w.lifted.from, i, carrier, [0, 1]], [w.lifted.to, i, carrier, [0, 1]], [w.laid, i, carrier, [0, 1]]] as const) {
        show('stopped', t, stop);
        const c = wheelBone(wheel);
        for (const hand of hands) {
          const d = palm(who, hand).distanceTo(new Vector3(c[12], c[13], c[14]));
          expect(d, `hand ${hand} of ${who} at ${t}`).toBeGreaterThan(r - 0.06);
          expect(d, `hand ${hand} of ${who} at ${t}`).toBeLessThan(r + 0.13);
        }
      }
      // In between, the hub is bare.
      show('stopped', (w.off.to + w.on.from - 0.6) / 2, stop);
      for (const wheel of [i, i + 4]) expect(Math.hypot(wheelBone(wheel)[12]! - side * axle.x, wheelBone(wheel)[14]! - axle.z)).toBeGreaterThan(0.5);
    }));
    for (const t of [plan.fuel.from, (plan.fuel.from + plan.fuel.to) / 2, plan.fuel.to]) {
      show('stopped', t, stop);
      const n = bone(NOZZLE);
      expect(new Vector3(FUEL_PORT[0], FUEL_PORT[1] + LIFT, FUEL_PORT[2]).distanceTo(new Vector3(n[12], n[13], n[14]))).toBeLessThan(0.01);
    }
  });

  it.each(STOPS)('moves without jumps through the whole stop, also at the turns between phases (stop %i)', (stop) => {
    const joints = Array.from({ length: HOSE }, (_, k) => k);
    let last: number[][] | null = null;
    const off = stop + PAT_FIRST + 1;
    const check = (phase: RoundPhase, t: number) => {
      show(phase, t, stop, phase === 'stopped' && t >= off ? off : undefined);
      const now = joints.map((k) => Array.from(crew.skeleton.bones[k]!.matrixWorld.elements.slice(12, 15)));
      if (last) for (const k of joints) expect(Math.hypot(...[0, 1, 2].map((c) => now[k]![c]! - last![k]![c]!)), `bone ${k} at ${phase} ${t.toFixed(2)}`).toBeLessThan(0.17);
      last = now;
    };
    for (let t = 3; t < ARRIVE_TIME; t += DT) check('arriving', t);
    for (let t = 0; t < off + JUMP_TIME.standing; t += DT) if (stop < 60 || t < 10 || t > stop - 20) check('stopped', t);
      else last = null;
    for (let t = 0; t < LEAVE_TIME; t += DT) check('leaving', t);
    // A limit only against a hang: the run takes seconds alone, and many times that on a busy machine.
  }, 180_000);

  it.each(STOPS)('moves its hands no faster than people do (stop %i)', (stop) => {
    const palms = new Float64Array(15 * 2);
    let last: Float64Array | null = null;
    for (let t = 0; t < stop + 1; t += DT) {
      if (stop > 60 && t > 12 && t < stop - 20) {
        last = null;
        continue;
      }
      show('stopped', t, stop);
      for (let i = 0; i < 5; i++) for (const h of [0, 1]) palm(i, h).toArray(palms, (i * 2 + h) * 3);
      if (last) for (let k = 0; k < 10; k++) expect(Math.hypot(...[0, 1, 2].map((c) => palms[k * 3 + c]! - last![k * 3 + c]!)) / DT, `hand ${k} at ${t.toFixed(2)}`).toBeLessThan(7);
      last = palms.slice();
    }
  });

  it('has the crew wait like people once all wheels are done: clear of the car, on the other leg now and then, never stock-still (stop 120)', () => {
    const { wheels, pairs } = stopPlan(120);
    for (let i = 0; i < 4; i++) {
      const pair = pairs[i < 2 ? 0 : 1];
      const from = i % 2 ? wheels[pair.second]!.laid + 1 : pair.rest!.lower.to;
      const weight: number[] = [];
      for (let start = from; start < 116; start += 6) {
        const box = [new Vector3(9, 9, 9), new Vector3(-9, -9, -9)] as const;
        for (let t = start; t < Math.min(117, start + 6); t += 0.2) {
          show('stopped', t, 120);
          const pelvis = boneOf(i, PELVIS);
          const feet = [0, 1].map((k) => boneOf(i, FOOT + k));
          // How far the hips are towards the one foot or the other.
          const across = [feet[0]![12]! - feet[1]![12]!, feet[0]![14]! - feet[1]![14]!] as const;
          weight.push(((pelvis[12]! - feet[1]![12]!) * across[0] + (pelvis[14]! - feet[1]![14]!) * across[1]) / Math.hypot(...across) ** 2);
          expect(Math.abs(pelvis[12]!), `mechanic ${i} at ${t.toFixed(1)}`).toBeGreaterThan(1.7);
          expect(raised(i), `mechanic ${i} at ${t.toFixed(1)}`).toBeLessThan(0);
          for (const h of [0, 1]) (box[0].min(palm(i, h)), box[1].max(palm(i, h)));
        }
        expect(box[0].distanceTo(box[1]), `mechanic ${i} from ${start.toFixed(1)}`).toBeGreaterThan(0.03);
      }
      expect(Math.min(...weight), `mechanic ${i}`).toBeLessThan(0.42);
      expect(Math.max(...weight), `mechanic ${i}`).toBeGreaterThan(0.58);
    }
  });

  it('keeps those who wait out of the picture of windscreen and board, for the player who stands and watches', () => {
    for (const aspect of [390 / 844, 844 / 390]) {
      const view = { ...standingPose(aspect), fovY: fovFor(aspect), aspect };
      for (const seed of [0, 1, 2, 3, 4]) {
        const { wheels } = stopPlan(30, seed);
        for (let t = Math.max(...wheels.map((w) => w.laid)) + 1; t < 30; t += 0.25) {
          show('stopped', t, 30, undefined, seed);
          const sign = crew.skeleton.bones[BOARD]!.matrixWorld;
          const board = t < 28.6 ? [[TIP, -0.24], [TIP, 0.24], [0.13, -0.24], [0.13, 0.24]].map(([y, z]) => new Vector3(0, y, SIGN + z!).applyMatrix4(sign)) : [];
          for (const [what, points] of [['windscreen', glassOutline().map((v) => new Vector3(v.x, v.y, v.z))], ['board', board]] as const) {
            if (!points.length) continue;
            const seenAt = points.map((v) => project(view, v)).filter((q) => q !== null);
            const [xs, ys] = [seenAt.map((q) => q.x), seenAt.map((q) => q.y)];
            const near = Math.max(...points.map((v) => v.distanceTo(new Vector3().copy(view.position))));
            for (let i = 0; i < 4; i++) for (let bone = 0; bone < BODY; bone++) {
              const at = new Vector3().setFromMatrixPosition(crew.skeleton.bones[i * BODY + bone]!.matrixWorld);
              const q = project(view, at);
              if (!q || at.distanceTo(new Vector3().copy(view.position)) > near) continue;
              const inside = q.x > Math.min(...xs) && q.x < Math.max(...xs) && q.y > Math.min(...ys) && q.y < Math.max(...ys);
              expect(inside, `bone ${bone} of ${i} before the ${what} at ${t.toFixed(2)}, seed ${seed}`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('holds what it carries: the guns all the time, and the nozzle with both hands', () => {
    const at = (bone: number, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(crew.skeleton.bones[bone]!.matrixWorld);
    for (let t = 1; t < 29; t += 0.05) {
      show('stopped', t);
      GUNNERS.forEach((i, which) => {
        expect(palm(i, gunHand(i)).distanceTo(at(GUN + which, 0.036 * (gunHand(i) ? -1 : 1), -0.1, -0.3)), `gun ${which} at ${t}`).toBeLessThan(0.13);
      });
      if (t > 1.3) for (const hand of [0, 1]) expect(palm(4, hand).distanceTo(at(NOZZLE, hand ? -0.115 : 0.115, 0.036, -0.44)), `nozzle, hand ${hand} at ${t}`).toBeLessThan(0.05);
    }
  });

  it('has the hose beside the fuel man, never through him, and him clear of the wheels on the ground', () => {
    const p = new Vector3();
    for (let t = 0; t < 36; t += 0.07) {
      show('stopped', t);
      const chest = crew.skeleton.bones[4 * BODY + CHEST]!.matrixWorld.clone().invert();
      for (let k = 0; k < 40; k++) {
        const [a, b] = [Math.floor(k / 3), Math.min(13, Math.floor(k / 3) + 1)].map((n) => new Vector3().setFromMatrixPosition(crew.skeleton.bones[HOSE + n]!.matrixWorld));
        p.lerpVectors(a!, b!, (k % 3) / 3).applyMatrix4(chest);
        if (p.y > -0.2 && p.y < 0.25) expect(Math.hypot(p.x / 0.2, p.z / 0.14), `hose at ${t.toFixed(2)}`).toBeGreaterThan(1.05);
      }
      let near = 9;
      vertices(crew, (v, bone) => {
        if (Math.floor(bone / BODY) !== 4 || v.y > 0.4) return;
        for (let w = 0; w < 8; w++) {
          const e = wheelBone(w);
          if (e[13]! < 0.25 && Math.abs(e[9]!) > 0.9) near = Math.min(near, Math.hypot(v.x - e[12]!, v.z - e[14]!) - 0.36);
        }
      }, 3);
      expect(near, `wheel at ${t.toFixed(2)}`).toBeGreaterThan(0);
    }
  });

  /** Height of the car above (x, z); 0 beside it. */
  const carTop = (() => {
    const ray = new Raycaster();
    const down = new Vector3(0, -1, 0);
    return (x: number, z: number) => {
      ray.set(new Vector3(x, 5, z), down);
      return ray.intersectObject(car.group, true)[0]?.point.y ?? 0;
    };
  })();

  it.each([['upright', 390, 844], ['wide', 844, 390]] as const)('waves the player off while they overstay: a hand beside the glass, in view on an %s screen, touching nothing', (_, width, height) => {
    const aspect = width / height;
    play.upright = aspect < 1;
    car.group.updateMatrixWorld(true);
    const outline = glassOutline();
    const view = { ...hoodPoseFor({ outline, center: glassCenter() }, aspect), fovY: fovFor(aspect), aspect };
    const pixel = (v: { x: number; y: number; z: number }) => {
      const q = project(view, v)!;
      return [((q.x + 1) / 2) * width, ((1 - q.y) / 2) * height] as const;
    };
    const ring = outline.map(pixel);
    const onGlass = (x: number, y: number) => {
      let inside = false;
      ring.forEach(([ax, ay], k) => {
        const [bx, by] = ring[(k + 1) % ring.length]!;
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      });
      return inside;
    };
    for (const stop of STOPS) {
      const heights: number[] = [];
      for (let t = stop + PAT_FIRST; t < stop + PAT_FIRST + 2 * 1.8; t += 0.06) {
        show('stopped', t, stop);
        const hand = palm(4, PAT_HAND);
        const wrist = new Vector3().setFromMatrixPosition(crew.skeleton.bones[4 * BODY + PALM + PAT_HAND]!.matrixWorld);
        const elbow = new Vector3().setFromMatrixPosition(crew.skeleton.bones[4 * BODY + FOREARM + PAT_HAND]!.matrixWorld);
        heights.push(hand.y);
        const [x, y] = pixel(hand);
        expect(Math.min(x, y, width - x, height - y), `hand at ${t}`).toBeGreaterThan(20);
        expect(x < width - 92 - 20 || y > 100).toBe(true);
        expect(onGlass(x, y), `hand on the glass at ${t}`).toBe(false);
        // On a wide screen the forearm is in the picture too.
        if (aspect > 1) expect(pixel(wrist.clone().lerp(elbow, 0.5))[0]).toBeGreaterThan(0);
        expect(hand.distanceTo(new Vector3(view.position.x, view.position.y, view.position.z))).toBeGreaterThan(0.5);
        for (const p of [hand, wrist, wrist.clone().lerp(elbow, 0.5), elbow]) expect(p.y - carTop(p.x, p.z), `clear of the car at ${t}`).toBeGreaterThan(0.04);
      }
      // It moves, on the beat of what is heard.
      expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.03);
      for (const t of [stop + PAT_FIRST, stop + PAT_FIRST + PAT_SECOND]) expect(lastPat({ phase: 'stopped', t: t + 1e-6, stop })).toBeCloseTo(t, 5);
      // He is back before the car can go.
      show('stopped', stop + PAT_FIRST + JUMP_TIME.standing, stop, stop + PAT_FIRST);
      expect(palm(4, PAT_HAND).x * GARAGE).toBeGreaterThan(1.1);
    }
  });

  it.each([['upright', true], ['wide', false]] as const)('keeps the waving arm out of the car until the player is pulled off (%s)', (_, upright) => {
    play.upright = upright;
    car.group.updateMatrixWorld(true);
    for (let t = 30 + PAT_FIRST; t < 45; t += 0.06) {
      show('stopped', t);
      const hand = palm(4, PAT_HAND);
      const wrist = new Vector3().setFromMatrixPosition(crew.skeleton.bones[4 * BODY + PALM + PAT_HAND]!.matrixWorld);
      const elbow = new Vector3().setFromMatrixPosition(crew.skeleton.bones[4 * BODY + FOREARM + PAT_HAND]!.matrixWorld);
      for (const p of [hand, wrist, wrist.clone().lerp(elbow, 0.5), elbow]) expect(p.y - carTop(p.x, p.z), `clear of the car at ${(t - 30).toFixed(2)}`).toBeGreaterThan(0.04);
    }
  });

  it('leans over the car to wave without standing in it', () => {
    show('stopped', 30 + PAT_FIRST);
    const p = (car.group.getObjectByName('car-body') as Mesh).geometry.getAttribute('position');
    let side = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - FUEL_PAT.z) < 0.35 && p.getY(i) < 0.6) side = Math.max(side, Math.abs(p.getX(i)));
    let near = 9;
    vertices(crew, (v, bone) => Math.floor(bone / BODY) === 4 && v.y < 0.6 && (near = Math.min(near, v.x * GARAGE)));
    expect(near).toBeGreaterThan(side - 0.02);
  });

  /** How high the raised hand of a mechanic is above the top of his own helmet. */
  const raised = (i: number) => palm(i, freeHand(i)).y - boneOf(i, HEAD)[13]! - 0.2;
  /** Height of the sign on the board. */
  const signY = () => new Vector3(0, 0, SIGN).applyMatrix4(crew.skeleton.bones[BOARD]!.matrixWorld).y;

  it.each(STOPS)('has the hands of both gun mechanics up, then lets the car down, then lifts the board, and then the car goes (stop %i)', (stop) => {
    const plan = stopPlan(stop);
    const first = { hands: [9e9, 9e9], down: 9e9, board: 9e9 };
    for (let t = 13; t <= stop; t += DT) {
      if (stop > 60 && t > 25 && t < stop - 8) continue;
      show('stopped', t, stop);
      for (const i of [1, 3]) expect(raised(i), `hand of ${i} at ${t.toFixed(2)}`).toBeLessThan(0);
      for (const [which, i] of GUNNERS.entries()) {
        const { hand, rest, second } = plan.pairs[which]!;
        const what = `hand of ${i} at ${t.toFixed(2)}`;
        // Not before the last nut is tight, down between the nod and the hose, and up again for good.
        if (t < plan.wheels[second]!.tighten.to || (rest && t > rest.lower.to && t < rest.raise.from)) expect(raised(i), what).toBeLessThan(0);
        else if (t > hand.to && !(rest && t > rest.lower.from && t < rest.raise.to)) expect(raised(i), what).toBeGreaterThan(0.1);
        const last = rest?.raise.from ?? hand.from;
        if (t > last && raised(i) > 0.1) first.hands[which] = Math.min(first.hands[which]!, t);
      }
      if (t > plan.up.to && car.group.position.y < LIFT - 0.001) first.down = Math.min(first.down, t);
      if (t > 2 && signY() > 1.6) first.board = Math.min(first.board, t);
    }
    expect(Math.max(...first.hands)).toBeLessThan(first.down);
    expect(first.down).toBeLessThan(first.board);
    expect(first.board).toBeLessThan(stop);
    // Down again before the car has left the box.
    show('leaving', 1.1, stop);
    expect(car.group.position.z).toBeGreaterThan(-6);
    for (const i of GUNNERS) expect(raised(i), `hand of ${i}`).toBeLessThan(0);
  });

  it('keeps the hands up and the board down while the player stays on the car, until the hop off', () => {
    const stop = 30;
    const off = stop + 8;
    const at = (t: number) => {
      play.step(DT, { phase: 'stopped', t, stop, aboard: t < off, off: t < off ? undefined : off });
      play.apply(1);
    };
    for (let t = stop - 1; t < off; t += DT) {
      at(t);
      for (const i of GUNNERS) expect(raised(i), `hand of ${i} at ${t.toFixed(2)}`).toBeGreaterThan(0.1);
      expect(signY(), `board at ${t.toFixed(2)}`).toBeLessThan(0.9);
    }
    for (let t = off; t < off + JUMP_TIME.standing; t += DT) at(t);
    expect(signY()).toBeGreaterThan(1.85);
    for (const i of GUNNERS) expect(raised(i)).toBeGreaterThan(0.1);
  });

  it('steps back from the car before it goes, with the gun in the other hand', () => {
    for (const stop of STOPS) {
      show('stopped', stop, stop);
      for (const [which, i] of GUNNERS.entries()) {
        expect(Math.abs(boneOf(i, PELVIS)[12]!), `figure ${i}`).toBeGreaterThan(1.7);
        const grip = new Vector3(0, -0.1, -0.3).applyMatrix4(crew.skeleton.bones[GUN + which]!.matrixWorld);
        expect(palm(i, gunHand(i)).distanceTo(grip), `gun of ${i}`).toBeLessThan(0.13);
      }
    }
  });

  it('has all eight wheels in sight all the time, none of which jumps, with four new ones on the car and four old ones at the garage at the end', () => {
    for (const stop of [20, 30, 47]) {
      let last: number[][] | null = null;
      for (let t = 0; t <= stop; t += DT) {
        show('stopped', t, stop);
        const now = Array.from({ length: 8 }, (_, k) => Array.from(wheelBone(k)));
        now.forEach((e, k) => {
          expect(Math.hypot(e[0]!, e[1]!, e[2]!), `size of wheel ${k}`).toBeCloseTo(1, 5);
          const before = last?.[k];
          if (before) {
            expect(Math.hypot(...[12, 13, 14].map((c) => e[c]! - before[c]!)), `wheel ${k} at ${t.toFixed(2)}, stop ${stop}`).toBeLessThan(0.09);
            expect(e[8]! * before[8]! + e[9]! * before[9]! + e[10]! * before[10]!, `turn of wheel ${k} at ${t.toFixed(2)}, stop ${stop}`).toBeGreaterThan(0.985);
          }
          const { r, w } = CORNERS[k % 4]!.axle;
          expect(e[13]! - r * Math.sqrt(Math.max(0, 1 - e[9]! ** 2)) - (w / 2) * Math.abs(e[9]!), `wheel ${k} above the ground at ${t.toFixed(2)}`).toBeGreaterThan(-0.03);
        });
        last = now;
      }
      last!.forEach((e, k) => {
        if (k < 4) expect([e[12]! * GARAGE > 2.3, e[13]! < 0.2]).toEqual([true, true]);
        else expect(Math.hypot(Math.abs(e[12]!) - CORNERS[k - 4]!.axle.x, e[14]! - CORNERS[k - 4]!.axle.z)).toBeLessThan(0.001);
      });
      for (let k = 1; k < 4; k++) for (let l = 0; l < k; l++) expect(Math.hypot(last![k]![12]! - last![l]![12]!, last![k]![14]! - last![l]![14]!), `${k} and ${l}`).toBeGreaterThan(0.71);
    }
  }, 15000);

  it('starts afresh from any moment of a stop: every person, tool and wheel as in the first stop', () => {
    // With the breath at its start, whatever ran before.
    setUp();
    const all = (): number[] => [...crew.skeleton.bones, ...car.wheels.mesh.skeleton.bones].flatMap((b) => Array.from(b.matrixWorld.elements));
    for (const [phase, t] of [['ready', 0], ['arriving', 0.5], ['stopped', 3]] as const) {
      show(phase, t, 20);
      const fresh = all();
      for (const left of [3.2, 7.4, 11, 13.5, 18.6, 27]) {
        show('stopped', left, 20);
        show(phase, t, 20);
        // Only the breathing goes on, which also moves a wheel in the hands by a hair.
        const worst = all().reduce((m, v, i) => Math.max(m, Math.abs(v - fresh[i]!)), 0);
        expect(worst, `${phase} after leaving at ${left}`).toBeLessThan(carShape() === LMP2 ? 0.03 : 0.04);
        const people = crew.skeleton.bones.length * 16;
        expect(all().slice(people).reduce((m, v, i) => Math.max(m, Math.abs(v - fresh[people + i]!)), 0), `wheels, ${phase} after ${left}`).toBeLessThan(1e-3);
      }
    }
  });

  it('carries no wheel through anybody, through the board, the car or the player', () => {
    const [q, inverse] = [new Vector3(), new Matrix4()];
    // Several lengths and seeds: a fault at one moment of one stop says nothing about the next. A long stop only waits.
    for (const [stop, seed] of [[20, 0], [30, 0], [30, 4], [30, 9], [20, 6], [25, 11], [45, 12], [120, 2], ...late([[32.5, 1], [32.5, 6], [32.5, 10], [27, 23]])] as const) for (let t = 0; t < Math.min(stop, 40); t += 0.1) {
      show('stopped', t, stop, undefined, seed);
      const pair = (i: number) => (i < 2 ? 0 : i < 4 ? 1 : -1);
      for (let k = 0; k < 8; k++) {
        const { r, w } = CORNERS[k % 4]!.axle;
        const e = wheelBone(k);
        if (Math.hypot(Math.abs(e[12]!) - CORNERS[k % 4]!.axle.x, e[14]! - CORNERS[k % 4]!.axle.z) < 0.01) continue;
        inverse.copy(car.wheels.mesh.skeleton.bones[k]!.matrixWorld).invert();
        const what = `wheel ${k} at ${t.toFixed(1)}, stop ${stop}, seed ${seed}`;
        const inside = (p: Vector3, more: number) => (q.copy(p).applyMatrix4(inverse), Math.hypot(q.x, q.y) < r + more && Math.abs(q.z) < w / 2 + more);
        for (let i = 0; i < FIGURES; i++) for (const bone of [PELVIS, CHEST, HEAD, SHIN, SHIN + 1, FOOT, FOOT + 1]) {
          expect(inside(new Vector3().setFromMatrixPosition(crew.skeleton.bones[i * BODY + bone]!.matrixWorld), bone < 4 ? 0.09 : -0.02), `${what}, ${bone} of ${i}, pair ${pair(i)}`).toBe(false);
        }
        // Nor through the elbows of anybody who does not hold it.
        const holds = k < 4 ? [GUNNERS[k >> 1]!, GUNNERS[k >> 1]! + 1] : [GUNNERS[(k - 4) >> 1]! + 1];
        for (let i = 0; i < FIGURES; i++) if (!holds.includes(i)) for (const bone of [ELBOW_MID, ELBOW_MID + 1]) {
          expect(inside(new Vector3().setFromMatrixPosition(crew.skeleton.bones[i * BODY + bone]!.matrixWorld), 0.03), `${what}, elbow of ${i}`).toBe(false);
        }
        for (const [y, z] of [[0, SIGN], [TIP, SIGN], [0.1, SIGN - 0.2], [-0.2, SIGN + 0.2], [0, 0.4]] as const) expect(inside(new Vector3(0, y, z).applyMatrix4(crew.skeleton.bones[BOARD]!.matrixWorld), 0.02), `${what}, board`).toBe(false);
        for (const aspect of [390 / 844, 844 / 390]) {
          const { x, z } = standingPose(aspect).position;
          expect(Math.hypot(e[12]! - x, e[14]! - z) - r, `${what}, player`).toBeGreaterThan(0.55);
        }
      }
    }
  }, 30000);

  it('keeps the hoses out of the player\'s face on the way onto the car and off it', () => {
    const poses = [390 / 844, 844 / 390].map((aspect) => [standingPose(aspect), hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, aspect)] as const);
    const at = new Vector3();
    const stop = STOPS.at(-2)!;
    for (let start = 3; start <= 15; start += 1) for (const to of ['hood', 'standing'] as const) for (let t = 0.1; t < JUMP_TIME[to]; t += 0.06) {
      show('stopped', start + t, stop);
      for (const [ground, hood] of poses) {
        const p = jumpProgress(to, t, JUMP_TIME[to]);
        const eye = (to === 'hood' ? jumpPose(ground, hood, p) : jumpPose(hood, ground, p)).position;
        for (let k = HOSE; k < AIR + 2 * AIR_BONES; k++) {
          at.setFromMatrixPosition(crew.skeleton.bones[k]!.matrixWorld);
          expect(at.distanceTo(new Vector3(eye.x, eye.y, eye.z)), `bone ${k} ${to} at ${start} + ${t.toFixed(2)}`).toBeGreaterThan(0.25);
        }
      }
    }
  }, 60000);

  it('takes the player through nobody and no wheel on the way onto the car and off it, at any moment of any stop', () => {
    const at = new Vector3();
    let nearest = 9;
    // Worked out once: they are the same at every moment.
    const poses = [390 / 844, 844 / 390].map((aspect) => [standingPose(aspect), hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, aspect)] as const);
    for (const [stop, seed] of [[20, 5], [30, 0], [30, 9], [120, 6], ...late([[32.5, 3]])] as const) {
      const plan = stopPlan(stop, seed);
      const pass = passing(plan);
      // Only then somebody goes round the nose.
      const { round, bring, back } = plan.pairs[0];
      for (const span of [round, bring, back]) for (let start = span.from - 1.4; start < span.to; start += 0.22) for (const to of ['hood', 'standing'] as const) {
        const time = pass(to, start);
        for (let t = 0; t <= time; t += 0.14) {
          show('stopped', start + t, stop, undefined, seed);
          for (const [ground, hood] of poses) {
            const p = jumpProgress(to, t, time);
            const { x, y, z } = (to === 'hood' ? jumpPose(ground, hood, p) : jumpPose(hood, ground, p)).position;
            const what = `${to} at ${start.toFixed(1)} + ${t.toFixed(1)}, stop ${stop}, seed ${seed}`;
            for (const i of [0, 1, 2, 3, 4, 5]) for (const bone of [PELVIS, CHEST, HEAD]) {
              at.setFromMatrixPosition(crew.skeleton.bones[i * BODY + bone]!.matrixWorld);
              const far = Math.hypot(at.x - x, at.z - z);
              if (far < nearest) nearest = far;
              expect(far, `figure ${i}, ${what}`).toBeGreaterThan(0.4);
            }
            for (let k = 0; k < 8; k++) {
              const e = wheelBone(k);
              // Those on the car are where the player does not go, or are under him.
              if (Math.abs(e[12]!) > 1.05 || Math.abs(Math.abs(e[14]!) - Math.abs(CORNERS[k % 4]!.axle.z)) > 0.2) expect(Math.hypot(e[12]! - x, e[14]! - z), `wheel ${k}, ${what}`).toBeGreaterThan(0.45);
            }
            // The board: its face and the arrow, below the eyes.
            for (const v of [0.1, -0.25, TIP]) {
              at.set(0, v, SIGN).applyMatrix4(crew.skeleton.bones[BOARD]!.matrixWorld);
              expect(Math.hypot(at.x - x, at.z - z, Math.max(0, at.y - y)), `board, ${what}`).toBeGreaterThan(0.45);
            }
          }
        }
      }
    }
    expect(nearest).toBeLessThan(1);
  }, 60000);

  it('shows every new wheel being wiggled on, and each mishap: the wheel rocked, the gun taken back from the nut', () => {
    const point = new Vector3();
    /** How far a wheel is turned to and fro in a stretch: all its changes of heading added up. */
    const turned = (wheel: number, from: number, to: number, seed: number) => {
      let [sum, last] = [0, NaN];
      for (let t = from; t <= to; t += 1 / 30) {
        show('stopped', t, 30, undefined, seed);
        const e = wheelBone(wheel);
        const heading = Math.atan2(e[8]! * Math.sign(e[8]!), e[10]! * Math.sign(e[8]!));
        if (!Number.isNaN(last)) sum += Math.abs(heading - last);
        last = heading;
      }
      return sum;
    };
    const seen = new Set<string>();
    for (let seed = 0; seed < 12; seed++) {
      const plan = stopPlan(30, seed);
      plan.wheels.forEach((w, i) => {
        const has = (kind: string) => plan.mishaps.some((m) => m.wheel === i && m.kind === kind);
        const wiggled = turned(i + 4, w.on.from + 0.2, w.seated - 0.13, seed);
        expect(wiggled, `new wheel ${i}, seed ${seed}`).toBeGreaterThan(has('on') ? 0.6 : 0.1);
        if (has('off')) expect(turned(i, w.off.from + 0.4, w.free, seed), `old wheel ${i}, seed ${seed}`).toBeGreaterThan(0.1);
        for (const kind of ['loosen', 'tighten'] as const) {
          const slip = w.slips[kind];
          if (!slip) continue;
          /** How far gun and chest are from the car. */
          const out = (t: number, bone: number) => {
            show('stopped', t, 30, undefined, seed);
            return point.setFromMatrixPosition(crew.skeleton.bones[bone]!.matrixWorld).x * CORNERS[i]!.side;
          };
          const gun = GUN + (i < 2 ? 0 : 1);
          const chest = GUNNERS[i < 2 ? 0 : 1]! * BODY + CHEST;
          const [nut, leant] = [out(w[kind].from + 0.3, gun), out(w[kind].from + 0.05, chest)];
          const moments = Array.from({ length: 30 }, (_, k) => slip.from + ((w[kind].from - slip.from) * k) / 30);
          const what = `${kind} ${i}, seed ${seed}`;
          // Jumping on the nut, then well back from it, the trunk with it.
          expect(Math.max(...moments.filter((t) => t < slip.to).map((t) => out(t, gun))) - nut, what).toBeGreaterThan(0.03);
          const far = Math.max(...moments.map((t) => out(t, gun))) - nut;
          if (w[kind].from - slip.to > 0.4) expect(far, what).toBeGreaterThan(0.3);
          expect(far, what).toBeGreaterThan(0.2);
          expect(far, what).toBeLessThan(0.42);
          expect(Math.max(...moments.map((t) => out(t, chest))) - leant, what).toBeGreaterThan(0.08);
        }
        for (const { kind } of plan.mishaps) seen.add(kind);
      });
    }
    expect(seen.size).toBe(4);
  });

  it('lets the front pair pass at a distance from the player who stands and watches', () => {
    for (const [stop, seed] of [[20, 1], [20, 3], [30, 2], [30, 5]] as const) for (let t = 0; t < stop; t += 0.1) {
      show('stopped', t, stop, undefined, seed);
      for (const [aspect, room] of [[390 / 844, 1.3], [844 / 390, 1.05]] as const) {
        const { x, z } = standingPose(aspect).position;
        for (const i of [0, 1]) for (const bone of [PELVIS, CHEST, HEAD]) expect(Math.hypot(boneOf(i, bone)[12]! - x, boneOf(i, bone)[14]! - z), `figure ${i} at ${t.toFixed(1)}, stop ${stop}, seed ${seed}`).toBeGreaterThan(room);
      }
    }
  });

  it('jogs round the car: 2 to 3.5 m/s on the way, both feet off the ground in every stride, up to speed and still again within half a second', () => {
    const { pairs } = stopPlan(30, 1);
    pairs.forEach(({ round, bring, back }, which) => ([[GUNNERS[which]!, round], [GUNNERS[which]! + 1, bring], [GUNNERS[which]! + 1, back]] as const).forEach(([i, { from, to }]) => {
      const speeds: number[] = [];
      let last: ArrayLike<number> | null = null;
      let flights = 0;
      let up = false;
      for (let t = from; t <= to; t += DT) {
        show('stopped', t, 30, undefined, 1);
        const at = Array.from(boneOf(i, PELVIS));
        if (last) speeds.push(Math.hypot(at[12]! - last[12]!, at[14]! - last[14]!) / DT);
        last = at;
        const air = Math.min(boneOf(i, TOES)[13]!, boneOf(i, TOES + 1)[13]!) > 0.031;
        if (air && !up) flights++;
        up = air;
      }
      const cruise = speeds.slice(36, -36).sort((a, b) => a - b);
      const middle = cruise[cruise.length >> 1]!;
      expect(middle, `figure ${i}`).toBeGreaterThan(2);
      expect(Math.max(...speeds), `figure ${i}`).toBeLessThan(3.5);
      expect(speeds[30]!, `start of ${i}`).toBeGreaterThan(0.7 * middle);
      // A longer or wider car is a longer way round it, in the same time.
      expect(speeds.at(-4)!, `stop of ${i}`).toBeLessThan(0.6 + (carShape().halfLength - LMP2.halfLength) + Math.max(0, carShape().halfWidth - LMP2.halfWidth));
      expect(flights, `figure ${i}`).toBeGreaterThanOrEqual(4);
    }));
  });

  it('keeps the air hoses to the car and off the ground before it when it goes', () => {
    const at = (which: number, k: number) => new Vector3().setFromMatrixPosition(crew.skeleton.bones[AIR + which * AIR_BONES + k]!.matrixWorld);
    for (const stop of STOPS) {
      show('stopped', stop, stop);
      for (const which of [0, 1]) for (let k = 0; k < AIR_BONES; k++) expect(at(which, k).x * GARAGE, `ring ${k}`).toBeGreaterThan(1.1);
      // While the gun is at work it hangs on it.
      const plan = stopPlan(stop);
      plan.pairs.forEach(({ first, second }, which) => [first, second].forEach((i) => {
        show('stopped', plan.wheels[i]!.tighten.from + 0.2, stop);
        const grip = new Vector3(0, -0.19, -0.28).applyMatrix4(crew.skeleton.bones[GUN + which]!.matrixWorld);
        expect(at(which, AIR_BONES - 1).distanceTo(grip)).toBeLessThan(0.02);
      }));
    }
  });

  it('never steps into the ground', () => {
    for (let t = 0; t < 34; t += 0.11) {
      show('stopped', t);
      vertices(crew, (p, bone) => bone < GUN && expect(p.y, `bone ${bone} at ${t.toFixed(2)}`).toBeGreaterThan(-0.05), 23);
    }
  }, 15000);

  it('sets its feet down and leaves them there until the next step', () => {
    for (const [stop, seed] of [[20, 0], [30, 9]] as const) {
      let last: number[][] | null = null;
      /** Since when both feet of each are in the air, and how often they were. */
      const since = Array.from({ length: FIGURES }, () => -1);
      const flights = Array.from({ length: FIGURES }, () => 0);
      const look = (phase: RoundPhase, t: number) => {
        show(phase, t, stop, phase === 'leaving' || t > stop + 5 ? stop + 5 : undefined, seed);
        const now = Array.from({ length: FIGURES * 2 }, (_, k) => Array.from(boneOf(k >> 1, TOES + (k % 2)).slice(12, 15)));
        now.forEach((a, k) => {
          const { large } = PEOPLE[k >> 1]!;
          expect(a[1]!, `foot ${k} at ${phase} ${t.toFixed(2)}`).toBeGreaterThan(0.0249 * large);
          const b = last?.[k];
          if (b && a[1]! < 0.0255 * large && b[1]! < 0.0255 * large) expect(Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!), `foot ${k} at ${phase} ${t.toFixed(2)}`).toBeLessThan(0.004);
        });
        // One of the two always carries, but for a moment in each stride of a jog.
        for (let i = 0; i < FIGURES; i++) {
          const low = Math.min(now[i * 2]![1]!, now[i * 2 + 1]![1]!);
          if (low < 0.0305) {
            since[i] = -1;
            continue;
          }
          if (since[i]! < 0) (since[i] = t, flights[i]!++);
          const what = `figure ${i} at ${phase} ${t.toFixed(2)}`;
          expect(low, what).toBeLessThan(i < 4 && phase === 'stopped' ? 0.2 : 0.06);
          expect(t - since[i]!, what).toBeLessThan(i < 4 ? 0.16 : 0.5);
        }
        last = now;
      };
      for (let t = 0; t < stop + 5.6; t += DT) look('stopped', t);
      // Round the car and back again: five steps and more, each with a moment in the air.
      for (const i of [0, 2]) expect(flights[i]).toBeGreaterThanOrEqual(4);
      for (const i of [1, 3]) expect(flights[i]).toBeGreaterThanOrEqual(12);
      for (let t = 0; t < 3; t += DT) look('leaving', t);
    }
  }, 15000);

  it('kneels on the ground, neither above it nor in it', () => {
    const plan = stopPlan(30);
    plan.pairs.forEach(({ first, second }, which) => [first, second].forEach((wheel) => {
      const { loosen } = plan.wheels[wheel]!;
      show('stopped', (loosen.from + loosen.to) / 2);
      let low = 9;
      const i = GUNNERS[which]!;
      vertices(crew, (p, bone) => (bone === i * BODY + KNEE_MID || bone === i * BODY + KNEE_MID + 1) && (low = Math.min(low, p.y)));
      // The one at the rear crouches over both feet.
      if (i === 2) expect(low).toBeGreaterThan(0.05);
      else expect(Math.abs(low), `knee of ${i}`).toBeLessThan(0.03);
    }));
  });

  const moments: [RoundPhase, number][] = [['ready', 1], ['over', 1]];
  for (let t = 0; t <= ARRIVE_TIME; t += 0.5) moments.push(['arriving', t]);
  for (let t = 0; t <= 34; t += 0.2) moments.push(['stopped', t]);
  for (let t = 0; t <= LEAVE_TIME; t += 0.25) moments.push(['leaving', t]);

  it('never has anybody inside somebody else', () => {
    const inverse = Array.from({ length: FIGURES * 3 }, () => new Matrix4());
    const q = new Vector3();
    for (const [phase, t] of moments) {
      show(phase, t);
      for (let i = 0; i < FIGURES; i++) [PELVIS, CHEST, HEAD].forEach((bone, k) => inverse[i * 3 + k]!.copy(crew.skeleton.bones[i * BODY + bone]!.matrixWorld).invert());
      vertices(crew, (p, bone) => {
        const own = bone < GUN ? Math.floor(bone / BODY) : bone < NOZZLE ? GUNNERS[bone - GUN]! : bone >= AIR ? GUNNERS[Math.floor((bone - AIR) / AIR_BONES)]! : bone === NOZZLE || bone >= HOSE ? 4 : bone - NOZZLE + 4;
        for (let i = 0; i < FIGURES; i++) {
          if (i === own || Math.hypot(p.x - boneOf(i, PELVIS)[12]!, p.z - boneOf(i, PELVIS)[14]!) > 0.8) continue;
          for (let k = 0; k < 3; k++) {
            q.copy(p).applyMatrix4(inverse[i * 3 + k]!);
            const y = k === 2 ? 0.18 : k ? 0.1 : -0.02;
            expect(Math.hypot(q.x / 0.15, (q.y - y) / 0.13, q.z / 0.11), `bone ${bone} in ${i} at ${phase} ${t.toFixed(2)}`).toBeGreaterThan(1);
          }
        }
      }, 17);
    }
  }, 30000);

  it('keeps legs, air hoses and carried wheels apart from legs, heads and arms, whatever goes wrong', () => {
    const at = (i: number, bone: number) => new Vector3().setFromMatrixPosition(crew.skeleton.bones[i * BODY + bone]!.matrixWorld);
    type Limb = readonly [Vector3, Vector3, number, string];
    /** How deep two limbs are in each other. */
    const deep = ([a, b, r]: Limb, [c, d, s]: Limb): number => {
      const [u, v, w] = [b.clone().sub(a), d.clone().sub(c), a.clone().sub(c)];
      const [uu, uv, vv, uw, vw] = [u.dot(u), u.dot(v), v.dot(v), u.dot(w), v.dot(w)];
      const within = (x: number) => Math.min(1, Math.max(0, x || 0));
      const k = within((uv * within((uv * within((uv * vw - vv * uw) / (uu * vv - uv * uv)) + vw) / vv) - uw) / uu);
      return r + s - a.clone().addScaledVector(u, k).distanceTo(c.clone().addScaledVector(v, within((uv * k + vw) / vv)));
    };
    const legs = (i: number): Limb[] => [0, 1].flatMap((side): Limb[] => [[at(i, THIGH + side), at(i, SHIN + side), 0.08, 'thigh'], [at(i, SHIN + side), at(i, FOOT + side), 0.06, 'shin']]);
    for (const [stop, seed] of [[30, 1], [30, 2], [30, 3], [20, 5], [20, 0], [25, 8], [45, 13], [120, 6], ...late([[32.5, 0], [32.5, 4], [32.5, 10], [32.5, 18]])] as const) for (let t = 0; t < Math.min(stop, 40); t += 0.07) {
      show('stopped', t, stop, undefined, seed);
      const when = `at ${t.toFixed(2)}, seed ${seed}`;
      for (const pair of [0, 1]) {
        const [gunner, carrier] = [pair * 2, pair * 2 + 1];
        for (const a of legs(gunner)) for (const b of legs(carrier)) expect(deep(a, b), `${a[3]} of ${gunner} in ${b[3]} of ${carrier} ${when}`).toBeLessThan(0.03);
        const head = at(gunner, HEAD);
        const upper: Limb[] = [[at(gunner, PELVIS), at(gunner, CHEST), 0.13, 'trunk'], [at(gunner, CHEST), head, 0.11, 'neck'], [head, head.clone().setY(head.y + 0.12), 0.14, 'head']];
        const hose = Array.from({ length: AIR_BONES }, (_, k) => at(0, AIR + pair * AIR_BONES + k));
        for (let k = 1; k < AIR_BONES; k++) for (const limb of upper) expect(deep(limb, [hose[k - 1]!, hose[k]!, 0.012, 'hose']), `hose in ${limb[3]} of ${gunner} ${when}`).toBeLessThan(0.02);
      }
      for (let k = 0; k < 8; k++) for (let i = 0; i < 4; i++) expect(wheelInArm(k, i), `wheel ${k} in arm of ${i} ${when}`).toBeLessThan(0.05);
    }
  }, 60000);

  // A split second each, and deeper or not by how he breathes just then: so at many such times. Not with the LMP2,
  // whose plan still has it in the first of these, at up to 0.057 m.
  it.runIf(carShape() !== LMP2)('keeps the rear gun mechanic\'s arms off the old rear left wheel as it is taken away', () => {
    for (const [stop, seed, moment] of [[20, 5, 15.54], [25, 8, 17.92]] as const) {
      for (let phase = 0; phase < 40; phase++) {
        play.step(0.15, { phase: 'ready', t: 0, stop: 30 });
        for (let t = moment - 0.3; t < moment + 0.3; t += 0.02) {
          show('stopped', t, stop, undefined, seed);
          expect(wheelInArm(2, 2), `stop ${stop}, seed ${seed}, at ${t.toFixed(2)}, phase ${phase}`).toBeLessThan(0.05);
        }
      }
    }
  });

  it('keeps the front gun mechanic clear of the rear carrier as he steps back with his hand up', () => {
    const inverse = [new Matrix4(), new Matrix4(), new Matrix4()];
    const q = new Vector3();
    for (let phase = 0; phase < 4; phase++) {
      play.step(1.55, { phase: 'ready', t: 0, stop: 30 });
      for (const [stop, seed] of [[30, 8], [30, 32], [45, 16]] as const) for (let t = 21; t < 24; t += 0.2) {
        show('stopped', t, stop, undefined, seed);
        for (const [one, other] of [[0, 3], [3, 0]] as const) {
          [PELVIS, CHEST, HEAD].forEach((bone, k) => inverse[k]!.copy(crew.skeleton.bones[other * BODY + bone]!.matrixWorld).invert());
          const middle = boneOf(other, PELVIS);
          let least = 9;
          vertices(crew, (p, bone) => {
            if (Math.floor(bone / BODY) !== one || Math.hypot(p.x - middle[12]!, p.z - middle[14]!) > 0.8) return;
            for (let k = 0; k < 3; k++) {
              q.copy(p).applyMatrix4(inverse[k]!);
              const y = k === 2 ? 0.18 : k ? 0.1 : -0.02;
              least = Math.min(least, Math.hypot(q.x / 0.15, (q.y - y) / 0.13, q.z / 0.11));
            }
          }, 3);
          expect(least, `figure ${one} in ${other} at ${t.toFixed(1)}, stop ${stop}, seed ${seed}, phase ${phase}`).toBeGreaterThan(1);
        }
      }
    }
  }, 120000);

  it('keeps the front carrier and the fuel man apart, however he shifts his weight just then', () => {
    const inverse = [new Matrix4(), new Matrix4(), new Matrix4()];
    const q = new Vector3();
    // Who waits moves with the time gone by since the box was built: several such times, for every length.
    for (let phase = 0; phase < 4; phase++) {
      play.step(1.55, { phase: 'ready', t: 0, stop: 30 });
      for (const stop of STOPS) for (let seed = 0; seed < 6; seed++) for (let t = 6; t < 9; t += 0.2) {
        show('stopped', t, stop, undefined, seed);
        for (const [one, other] of [[1, 4], [4, 1]] as const) {
          [PELVIS, CHEST, HEAD].forEach((bone, k) => inverse[k]!.copy(crew.skeleton.bones[other * BODY + bone]!.matrixWorld).invert());
          const middle = boneOf(other, PELVIS);
          let least = 9;
          vertices(crew, (p, bone) => {
            if (Math.floor(bone / BODY) !== one || Math.hypot(p.x - middle[12]!, p.z - middle[14]!) > 0.8) return;
            for (let k = 0; k < 3; k++) {
              q.copy(p).applyMatrix4(inverse[k]!);
              const y = k === 2 ? 0.18 : k ? 0.1 : -0.02;
              least = Math.min(least, Math.hypot(q.x / 0.15, (q.y - y) / 0.13, q.z / 0.11));
            }
          }, 5);
          expect(least, `figure ${one} in ${other} at ${t.toFixed(1)}, stop ${stop}, seed ${seed}, phase ${phase}`).toBeGreaterThan(1);
        }
      }
    }
  }, 120000);

  it('has the board out of an upright picture for two seconds at most when somebody passes', () => {
    const aspect = 390 / 844;
    const view = { ...standingPose(aspect), fovY: fovFor(aspect), aspect };
    for (const seed of [0, 1, 3]) for (let t = 1, gone = 0; t < 26; t += 0.05) {
      show('stopped', t, 30, undefined, seed);
      const sign = project(view, new Vector3(0, 0, SIGN).applyMatrix4(crew.skeleton.bones[BOARD]!.matrixWorld));
      gone = sign && Math.abs(sign.x) < 0.95 ? 0 : gone + 0.05;
      expect(gone, `at ${t.toFixed(2)}, seed ${seed}`).toBeLessThan(2.06);
    }
  });

  it('keeps bodies, legs and heads out of the car', () => {
    // How high the car is, on a grid of 5 cm.
    const hull = (car.group.getObjectByName('car-body') as Mesh).geometry;
    const p = hull.getAttribute('position');
    const at = (x: number, z: number) => Math.round((x + 1.5) * 20) * 200 + Math.round((z + 3) * 20);
    const top = new Map<number, number>();
    const [a, b, c, v] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < (hull.index ?? p).count; i += 3) {
      [a, b, c].forEach((q, k) => q.fromBufferAttribute(p, (hull.index ? hull.index.getX(i + k) : i + k)));
      for (const [k, l] of [[0.34, 0.33], [0.8, 0.1], [0.1, 0.8], [0.1, 0.1]] as const) {
        v.set(0, 0, 0).addScaledVector(a, k).addScaledVector(b, l).addScaledVector(c, 1 - k - l);
        // The wing and the mirrors stand free above the rest.
        if (v.z < 1.9 && v.y < 0.95) top.set(at(v.x, v.z), Math.max(top.get(at(v.x, v.z)) ?? 0, v.y));
      }
    }
    for (const [phase, t] of moments) {
      if (phase !== 'stopped') continue;
      show(phase, t);
      vertices(crew, (q, bone) => {
        const part = bone % BODY;
        if (bone >= GUN || (part >= FOREARM && part < TIPS + 2) || Math.abs(q.x) > 1.05) return;
        const h = top.get(at(q.x, q.z));
        if (h !== undefined) expect(q.y, `bone ${part} of ${Math.floor(bone / BODY)} at ${t.toFixed(2)}`).toBeGreaterThan(h + car.group.position.y - 0.06);
      }, 11);
    }
  });

  it('has the car controller on the side of the lane, his board before the nose in the view of the player, and both hands on it', () => {
    const board = () => crew.skeleton.bones[BOARD]!.matrixWorld;
    for (const stop of STOPS) {
      for (const t of [2, stop - 1]) {
        show('stopped', t, stop);
        const body = boneOf(5, PELVIS);
        expect(body[12]! * GARAGE).toBeLessThan(-0.7);
        expect(body[14]!).toBeLessThan(-2.6);
        const sign = new Vector3(0, 0, SIGN).applyMatrix4(board());
        const tip = new Vector3(0, TIP, SIGN).applyMatrix4(board());
        expect(tip.y, `tip at ${t}`).toBeGreaterThan(0.01);
        expect(tip.y, `tip at ${t}`).toBeLessThan(0.12);
        expect(Math.abs(sign.x)).toBeLessThan(0.95);
        expect(sign.z).toBeLessThan(-2.45);
        for (const [w, h] of [[390, 844], [844, 390]] as const) {
          const q = project({ ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h }, sign)!;
          expect(Math.max(Math.abs(q.x), Math.abs(q.y)), `${w}x${h} at ${t}`).toBeLessThan(0.95);
        }
      }
      show('stopped', stop, stop);
      for (const hand of [0, 1]) {
        const z = hand ? -0.24 : 0.12;
        expect(palm(5, hand).distanceTo(new Vector3(0, 0, z).applyMatrix4(board()))).toBeLessThan(0.07);
      }
    }
  });

  it('shows name, number and most of the arrow of the board beside the hands, without hiding tyre or windscreen', () => {
    for (const [w, h, arrow] of [[390, 844, 0.99], [844, 390, 0.75]] as const) {
      const aspect = w / h;
      const view = { ...standingPose(aspect), fovY: fovFor(aspect), aspect };
      const pixel = (v: Vector3): readonly [number, number] => {
        const q = project(view, v)!;
        return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h];
      };
      // What the hands beside the car cover: their triangles in the picture.
      const hands = createHands(null);
      hands.resize(aspect, view.fovY);
      hands.update(0, DT, view.yaw, view.pitch);
      hands.apply(1, new Matrix4());
      hands.scene.updateMatrixWorld(true);
      hands.camera.updateMatrixWorld(true);
      const covers: number[][] = [];
      hands.scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const at = o.geometry.getAttribute('position');
        const index = o.geometry.index;
        const seen = Array.from({ length: at.count }, (_, i) => {
          const v = new Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(hands.camera);
          return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
        });
        const n = index ? index.count : at.count;
        for (let i = 0; i < n; i += 3) covers.push([0, 1, 2].flatMap((k) => seen[index ? index.getX(i + k) : i + k]!));
      });
      const covered = (x: number, y: number) => covers.some(([ax, ay, bx, by, cx, cy]) => {
        const side = (px: number, py: number, qx: number, qy: number) => (qx - px) * (y - py) - (qy - py) * (x - px);
        const [d, e, f] = [side(ax!, ay!, bx!, by!), side(bx!, by!, cx!, cy!), side(cx!, cy!, ax!, ay!)];
        return (d >= 0 && e >= 0 && f >= 0) || (d <= 0 && e <= 0 && f <= 0);
      });
      const part = (points: Vector3[]) => points.filter((v) => {
        const [x, y] = pixel(v);
        return x > 2 && x < w - 2 && y > 2 && y < h - 2 && !covered(x, y);
      }).length / points.length;
      const grid = (z: number, from: number, to: number) => Array.from({ length: 9 * 9 }, (_, i) => new Vector3(0, from + ((to - from) * (i % 9)) / 8, SIGN - z + (2 * z * Math.floor(i / 9)) / 8));
      const board = (points: Vector3[]) => points.map((v) => v.applyMatrix4(crew.skeleton.bones[BOARD]!.matrixWorld));
      for (const [phase, t] of [['stopped', 1], ['stopped', 5], ['stopped', 24]] as const) {
        show(phase, t);
        const name = `${w}x${h} at ${t}`;
        // Name and number, then the arrow along its middle.
        expect(part(board(grid(0.21, -0.24, 0.12))), `sign, ${name}`).toBeGreaterThan(0.95);
        expect(part(board(grid(0.06, TIP + 0.06, -0.27))), `arrow, ${name}`).toBeGreaterThan(arrow);
        const [, tip] = pixel(board([new Vector3(0, TIP, SIGN)])[0]!);
        expect(tip, `tip, ${name}`).toBeLessThan(h);
        const edge = Math.min(...board(grid(0.24, TIP, 0.13)).map((v) => pixel(v)[0]));
        const top = Math.min(...board(grid(0.24, TIP, 0.13)).map((v) => pixel(v)[1]));
        for (const v of glassOutline()) expect(pixel(new Vector3(v.x, v.y, v.z))[1], `windscreen, ${name}`).toBeLessThan(top);
        const { x, z, r } = CORNERS[1]!.axle;
        for (let k = 0; k < 12; k++) expect(pixel(new Vector3(GARAGE * x, r + r * Math.sin(k), z + r * Math.cos(k)))[0], `tyre, ${name}`).toBeLessThan(edge);
      }
    }
  });

  it('shows both raised hands and the board on its way up in an upright picture, without the player turning', () => {
    const aspect = 390 / 844;
    const x = (v: Vector3) => ((project({ ...standingPose(aspect), fovY: fovFor(aspect), aspect }, v)!.x + 1) / 2) * 390;
    for (const stop of STOPS) {
      show('stopped', stop - 0.7, stop);
      for (const i of GUNNERS) for (const bone of [PALM, TIPS]) expect(x(new Vector3().setFromMatrixPosition(crew.skeleton.bones[i * BODY + bone + freeHand(i)]!.matrixWorld)), `hand of ${i}`).toBeLessThan(381);
      const from = boardFree(stopPlan(stop));
      for (let t = from - 0.1; t < from + 0.3; t += DT) {
        show('stopped', t, stop);
        for (const z of [-0.25, 0.25]) expect(x(new Vector3(0, 0, SIGN + z).applyMatrix4(crew.skeleton.bones[BOARD]!.matrixWorld)), `board at ${t.toFixed(2)}`).toBeLessThan(385);
      }
    }
  });

  it('has the car controller look at each mechanic who reports, nod to him, and look at both before the release', () => {
    const head = () => {
      const [m, body] = [boneOf(5, HEAD), boneOf(5, PELVIS)];
      const to = (i: number) => Math.atan2(boneOf(i, PELVIS)[12]! - body[12]!, boneOf(i, PELVIS)[14]! - body[14]!);
      return { yaw: Math.atan2(m[8]!, m[10]!), down: Math.atan2(-m[9]!, Math.hypot(m[8]!, m[10]!)), to };
    };
    // The car's own length of a stop: a shorter one may leave no time for a hand to come down.
    const stop = carShape().stop ?? 30;
    for (const seed of [0, 1, 2, 3, 4]) {
      const { pairs } = stopPlan(stop, seed);
      pairs.forEach(({ rest }, which) => {
        const down: number[] = [];
        for (let t = rest!.nod - 0.1; t < rest!.nod + 0.6; t += DT) {
          show('stopped', t, stop, undefined, seed);
          const h = head();
          down.push(h.down);
          expect(Math.abs(h.yaw - h.to(GUNNERS[which]!)), `at ${t.toFixed(2)}, seed ${seed}`).toBeLessThan(0.45);
        }
        expect(Math.max(...down) - Math.min(...down)).toBeGreaterThan(0.25);
      });
      const [turns, front, rear]: [number[], number[], number[]] = [[], [], []];
      for (let t = pairs[0].rest!.raise.from; t < stop - 1; t += DT) {
        show('stopped', t, stop, undefined, seed);
        const h = head();
        turns.push(h.yaw);
        front.push(h.to(0));
        rear.push(h.to(2));
      }
      expect(Math.min(...turns)).toBeLessThan(Math.min(...front, ...rear) + 0.4);
      expect(Math.max(...turns)).toBeGreaterThan(Math.max(...front, ...rear) - 0.4);
    }
  });

  it('asks for no pose that a body cannot take, and keeps arms out of legs in it', () => {
    const bones = Array.from({ length: BODY }, () => new Array<number>(16).fill(0));
    POSES.forEach((poses, i) => {
      for (const [name, p] of Object.entries(poses)) {
        const what = `${name} of figure ${i}`;
        expect(Math.abs(p[LOOK]!), what).toBeLessThanOrEqual(1.3);
        expect(p[LOOK + 1]!, what).toBeGreaterThanOrEqual(-0.4);
        expect(p[LOOK + 1]!, what).toBeLessThanOrEqual(0.9);
        for (const at of [FLARE, FLARE + 1, CLOSED, CLOSED + 1]) {
          expect(p[at]!, what).toBeGreaterThanOrEqual(0);
          expect(p[at]!, what).toBeLessThanOrEqual(1);
        }
        // At a wheel on the ground the hands are where the wheel is.
        if (name === 'low') continue;
        const { large } = PEOPLE[i]!;
        const q = p.slice();
        for (let k = 0; k < 6; k++) q[HAND + k] = q[HAND + k]! * large;
        poseBody(bones, 0, q, 0, 0, 0, large);
        for (const arm of [0, 1]) expect(armToLegs((b) => bones[b]!, arm), `${what}, arm ${arm}`).toBeGreaterThan(0.06);
      }
    });
  });

  it('keeps forearms out of the legs while hands are at work, and heads on their necks', () => {
    const last: Vector3[] = [];
    for (let t = 0; t < 32; t += 0.05) {
      show('stopped', t);
      for (let i = 0; i < FIGURES; i++) {
        const head = boneOf(i, HEAD);
        const chest = boneOf(i, PELVIS);
        const turn = Math.atan2(head[8]!, head[10]!) - Math.atan2(-chest[2]!, chest[0]!);
        expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))), `head of ${i} at ${t.toFixed(2)}`).toBeLessThan(1.65);
        for (const arm of [0, 1]) {
          const now = palm(i, arm);
          const slow = last[i * 2 + arm] && now.distanceTo(last[i * 2 + arm]!) < 0.008;
          last[i * 2 + arm] = now;
          if (slow) expect(armToLegs((b) => boneOf(i, b), arm), `arm ${arm} of ${i} at ${t.toFixed(2)}`).toBeGreaterThan(0.05);
        }
      }
    }
  });

  it('holds the guns with a palm on the grip and closed fingers, and the extinguisher by its handle', () => {
    const way = new Vector3();
    const { wheels } = stopPlan(30);
    for (const t of [wheels[1]!.loosen.from + 0.2, wheels[3]!.tighten.from + 0.3, 27.4, 28.4]) {
      show('stopped', t);
      for (const [which, i] of GUNNERS.entries()) {
        const gun = crew.skeleton.bones[GUN + which]!.matrixWorld;
        const hand = gunHand(i);
        const grip = new Vector3(0, -0.1, -0.29).applyMatrix4(gun);
        const f = boneOf(i, PALM + hand);
        way.copy(grip).sub(palm(i, hand)).normalize().multiplyScalar(hand ? 1 : -1);
        expect(way.dot(new Vector3(f[0], f[1], f[2]).normalize()), `palm ${i} at ${t}`).toBeGreaterThan(0.6);
        const tip = boneOf(i, TIPS + hand);
        expect(grip.distanceTo(new Vector3(tip[12], tip[13], tip[14])), `fingers ${i} at ${t}`).toBeLessThan(0.09);
      }
      const bottle = crew.skeleton.bones[EXTINGUISHER]!.matrixWorld.elements;
      expect(palm(6, 0).distanceTo(new Vector3(bottle[12], bottle[13], bottle[14])), `extinguisher at ${t}`).toBeLessThan(0.07);
    }
  });

  it('follows the car with the eyes', () => {
    for (const [phase, times] of [['arriving', [2, 2.6, 3.2]], ['leaving', [0.4, 0.8, 1.2]]] as const) for (const t of times) {
      show(phase, t);
      const z = car.group.position.z;
      for (let i = 0; i < FIGURES; i++) {
        const head = boneOf(i, HEAD);
        const [x, along] = [car.group.position.x - head[12]!, z - head[14]!];
        const far = Math.hypot(x, along);
        const size = Math.hypot(head[8]!, head[10]!);
        expect((head[8]! * x + head[10]! * along) / far / size, `figure ${i} ${phase} ${t}`).toBeGreaterThan(0.6);
      }
    }
  });

  it('keeps the car controller and his board away from the player and from the way onto the hood', () => {
    for (let t = 0; t < 31; t += 0.25) {
      show('stopped', t);
      const body = boneOf(5, CHEST);
      const sign = new Vector3(0, 0, SIGN).applyMatrix4(crew.skeleton.bones[BOARD]!.matrixWorld);
      for (const aspect of [390 / 844, 844 / 390]) {
        const from = standingPose(aspect);
        expect(Math.hypot(body[12]! - from.position.x, body[14]! - from.position.z), `at ${t}`).toBeGreaterThan(2.4);
        const to = hoodPoseFor({ outline: glassOutline(), center: glassCenter() }, aspect);
        for (let k = 0; k <= 10; k++) expect(sign.distanceTo(new Vector3().copy(jumpPose(from, to, k / 10).position)), `board at ${t}`).toBeGreaterThan(0.9);
      }
    }
  });

  it('is made of different people, who wait in different ways', () => {
    const key = (o: object) => JSON.stringify(o);
    expect(new Set(PEOPLE.map(key)).size).toBe(FIGURES);
    expect(new Set(PEOPLE.map((q) => q.helmet)).size).toBe(3);
    const sizes = PEOPLE.map((q) => q.large);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeGreaterThan(0.05);
    POSES.forEach((a, i) => POSES.forEach((b, k) => {
      if (i < k) expect(a.stand.reduce((n, v, c) => n + Math.abs(v - b.stand[c]!), 0), `${i} and ${k}`).toBeGreaterThan(0.25);
    }));
  });

  it('bends elbows and knees, and never stretches a bone', () => {
    const bones = Array.from({ length: BODY }, () => new Array<number>(16).fill(0));
    POSES.forEach((all, i) => Object.entries(all).forEach(([name, p]) => {
      poseBody(bones, 0, p, 0, 0, 0, PEOPLE[i]!.large);
      const d = (a: number, b: number) => Math.hypot(...[12, 13, 14].map((k) => bones[a]![k]! - bones[b]![k]!)) / PEOPLE[i]!.large;
      for (const s of [0, 1]) {
        expect(d(KNEE_MID + s, FOOT + s), `shin, ${name} of ${i}`).toBeCloseTo(0.42, 2);
        expect(d(PALM + s, FINGERS + s)).toBeCloseTo(0.092, 6);
      }
      for (const m of bones) for (const v of m) expect(Number.isFinite(v)).toBe(true);
    }));
  });
});

describe('what it costs', () => {
  const SKY = { calls: 1, triangles: 32 * 48 * 2 };

  /** All of `roots` drawn, as if it were all in the picture and threw its shadow. */
  const cost = (roots: { traverse(f: (o: object) => void): void }[]) => {
    let { calls, triangles } = SKY;
    for (const root of roots) {
      root.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const { index, drawRange, userData } = o.geometry;
        const n = Math.min(drawRange.count, index?.count ?? o.geometry.getAttribute('position').count) / 3;
        calls += o.castShadow ? 2 : 1;
        // Some throw their shadow with a coarser body.
        triangles += n + (o.castShadow ? ((userData.shadowTriangles as number | undefined) ?? n) : 0);
      });
    }
    return { calls, triangles };
  };

  it('stays within 36 draw calls and 200,000 triangles even if everything is in the picture and throws its shadow', () => {
    // The hands are drawn on top, in a few draws of their own. The backs are not drawn while playing.
    const playing = pit.group.children.filter((child) => child.name !== 'backs');
    const { calls, triangles } = cost([car.group, ...playing, createHands(null).scene]);
    expect(calls).toBeLessThanOrEqual(36);
    expect(triangles).toBeLessThanOrEqual(200_000);
    expect(car.group.children).not.toContain(car.wheels.mesh);
  });

  it('stays within 36 draw calls and 210,000 triangles in a replay, with the backs and without the hands', () => {
    const { calls, triangles } = cost([car.group, pit.group]);
    expect(calls).toBeLessThanOrEqual(36);
    expect(triangles).toBeLessThanOrEqual(210_000);
  });

  it('has the new tyres lying ready, and the old ones left behind, while the car is away', () => {
    const size = (bone: number) => {
      let [low, high] = [Infinity, -Infinity];
      vertices(car.wheels.mesh, (p, b) => {
        if (b === bone) [low, high] = [Math.min(low, p.x), Math.max(high, p.x)];
      });
      return high - low;
    };
    expect(car.wheels.mesh.parent).toBe(pit.group);
    show('ready', 0);
    expect(car.group.visible).toBe(false);
    for (const i of [0, 1, 2, 3]) expect([size(i) > 0.25, size(i + 4) > 0.25]).toEqual([false, true]);
    expect(size(8)).toBeLessThan(0.01); // the jacks belong to the car
    // While they carry the car: before and after they are drawn in.
    show('stopped', 15);
    expect(size(8)).toBeGreaterThan(0.3);
    show('leaving', LEAVE_TIME);
    // The new ones drive on with the car while it is seen, and are gone with it.
    const far = (bone: number) => {
      let z = Infinity;
      vertices(car.wheels.mesh, (p, b) => {
        if (b === bone) z = Math.min(z, p.z);
      });
      return z;
    };
    show('over', 0.5);
    for (const i of [0, 1, 2, 3]) expect([size(i) > 0.25, size(i + 4) > 0.25 && far(i + 4) < -30]).toEqual([true, true]);
    show('over', RUN_ON);
    for (const i of [0, 1, 2, 3]) expect([size(i) > 0.25, size(i + 4) > 0.25]).toEqual([true, false]);
    // "Same again" pressed at once, with the car still in sight: the next stop finds all as ever.
    show('leaving', LEAVE_TIME);
    show('over', 0.4);
    show('over', RUN_ON);
    show('ready', 0);
    expect(car.group.visible).toBe(false);
    for (const i of [0, 1, 2, 3]) expect([size(i) > 0.25, size(i + 4) > 0.25]).toEqual([false, true]);
    for (const i of [4, 5, 6, 7]) expect(far(i)).toBeGreaterThan(-10);
  });

  it('asks for shadows every frame while the car drives by, at most every second one while it stands, and never while nobody moves', () => {
    const count = (phase: RoundPhase, from: number, frames: number) => {
      show(phase, from);
      let n = 0;
      for (let k = 1; k <= frames; k++) {
        show(phase, from + k * DT);
        if (play.shadowsChanged) n++;
      }
      return n;
    };
    expect(count('arriving', 3, 30)).toBe(30);
    expect(count('stopped', 10, 30)).toBe(15);
    expect(count('ready', 0, 30)).toBe(0);
    show('leaving', 2.9);
    show('over', 0);
    expect(play.shadowsChanged).toBe(true); // the shadow of the car goes with it
  });

  it('places everything between two steps, so that it moves evenly at any frame rate', () => {
    play.step(DT, { phase: 'arriving', t: 1, stop: 30 });
    play.step(DT, { phase: 'arriving', t: 1 + DT, stop: 30 });
    const z = [0, 0.5, 1].map((alpha) => (play.apply(alpha), car.group.position.z));
    expect(z[1]).toBeCloseTo((z[0]! + z[2]!) / 2, 3);
    expect(z[0]).toBeGreaterThan(z[2]!);
  });
});

describe('on the hill of a track', () => {
  it('draws the car at its height and as steep as the ground', () => {
    setUp();
    driveOn(SPANK);
    pit.show(spank);
    for (const [phase, t] of [['arriving', 0.5], ['leaving', 3]] as [RoundPhase, number][]) {
      const place = carPlace({ phase, t, stop: 30, seed: 0 }, stopPlan(30, 0), newPlace());
      show(phase, t);
      expect(Math.abs(place.climb)).toBeGreaterThan(0.01);
      expect(car.group.position.y).toBeCloseTo(place.y + place.lift, 6);
      expect(car.group.rotation.x).toBeCloseTo(place.pitch + place.climb, 6);
    }
    driveOn(LONS);
  }, 60_000);
});
