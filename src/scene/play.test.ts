import { Mesh, SkinnedMesh, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ARRIVE_TIME, LEAVE_TIME } from '../round/phase.ts';
import type { RoundMoment, RoundPhase } from '../round/phase.ts';
import { hoodPoseFor, fovFor } from '../camera/controller.ts';
import { project } from '../camera/framing.ts';
import { JUMP_DURATION } from '../camera/jump.ts';
import { standingPose } from '../camera/pose.ts';
import { LIFT, PAT_FIRST, PAT_SECOND, lastPat, stopPlan } from '../round/stop-plan.ts';
import { FUEL_PORT, buildCar } from './car.ts';
import type { Car } from './car.ts';
import { ARRIVE_WAY, carPlace } from './drive.ts';
import { buildPit } from './pit.ts';
import type { PitScene } from './pit.ts';
import { createPlay } from './play.ts';
import type { Play } from './play.ts';
import { FUEL_PAT, PAT_POINT as PAT_PLAN } from './crew-plan.ts';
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
vi.mock('./pit/ground-picture.ts', () => ({ createLaneTexture: () => new Texture() }));

/** The fuel man works on the side of the garages: the plan is written for the car's left, with its left hand on the car. */
const PAT_POINT = { ...PAT_PLAN, x: -GARAGE * PAT_PLAN.x };
const PAT_HAND = GARAGE > 0 ? 1 : 0;
const STOPS = [10, 30, 120];
const DT = 1 / 60;
let car: Car;
let pit: PitScene;
let play: Play;
let crew: SkinnedMesh;
beforeAll(() => {
  car = buildCar();
  pit = buildPit();
  play = createPlay(car, pit);
  crew = pit.group.getObjectByName('crew') as SkinnedMesh;
});

/** Shows a moment directly. */
function show(phase: RoundPhase, t: number, stop = 30, off?: number): void {
  const moment: RoundMoment = { phase, t, stop, off };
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
const BODY = 13;
/** The middle of a figure's left (0) or right (1) palm. */
function palm(figure: number, hand: number): Vector3 {
  const f = crew.skeleton.bones[figure * BODY + 5 + hand]!.matrixWorld.elements;
  return new Vector3(f[12]! - f[4]! * 0.33, f[13]! - f[5]! * 0.33, f[14]! - f[6]! * 0.33);
}
const wheelBone = (k: number) => (car.wheels.mesh.skeleton.bones[k]!.matrixWorld.elements);

describe('the car on its way', () => {
  it('stands exactly at its mark from the moment it has stopped', () => {
    for (const [phase, t] of [['arriving', ARRIVE_TIME], ['stopped', 0], ['stopped', 30], ['leaving', 0]] as const) {
      show(phase, t);
      expect(car.group.position.toArray(), `${phase} ${t}`).toEqual([0, 0, 0]);
      expect(Math.abs(car.group.rotation.x)).toBe(0);
    }
  });

  it('brakes without a jolt, never rolls back, and dives a little', () => {
    const plan = stopPlan(30);
    const at = (t: number) => ({ ...carPlace({ phase: 'arriving', t, stop: 30 }, plan, { visible: false, z: 0, pitch: 0, lift: 0 }) });
    expect(at(0).z).toBeCloseTo(ARRIVE_WAY, 6);
    let [fastest, dive] = [0, 0];
    for (let t = 0; t < ARRIVE_TIME; t += DT) {
      const [a, b] = [at(t), at(Math.min(ARRIVE_TIME, t + DT))];
      expect(b.z).toBeLessThan(a.z);
      fastest = Math.max(fastest, (a.z - b.z) / DT);
      dive = Math.min(dive, a.pitch);
    }
    expect(fastest).toBeLessThan(17);
    expect((at(ARRIVE_TIME - 0.1).z - at(ARRIVE_TIME).z) / 0.1).toBeLessThan(0.3);
    expect(dive).toBeLessThan(-0.005);
    expect(dive).toBeGreaterThan(-0.012); // the splitter stays off the ground
  });

  it('is out of sight before and after, and gone behind the end of the lane when the round is over', () => {
    for (const phase of ['ready', 'over'] as const) {
      show(phase, 1);
      expect(car.group.visible).toBe(false);
    }
    show('leaving', LEAVE_TIME);
    expect(car.group.position.z + 2.4).toBeLessThan(-34.2);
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
  it('keeps clear of the lane with everything it has whenever the car drives', () => {
    const moments: [RoundPhase, number][] = [['ready', 1], ['over', 1]];
    for (let t = 0; t <= ARRIVE_TIME; t += 0.5) moments.push(['arriving', t]);
    for (let t = 0; t <= LEAVE_TIME; t += 0.2) moments.push(['leaving', t]);
    for (const stop of STOPS) {
      for (const [phase, t] of moments) {
        // Off in time, and only after a few seconds more, in the middle of a pat.
        const over = t % 1 < 0.5 ? 0 : PAT_FIRST + JUMP_DURATION;
        show('stopped', stop + over, stop, stop + over - JUMP_DURATION);
        show(phase, t, stop);
        let nearest = 9;
        vertices(crew, (p) => (nearest = Math.min(nearest, Math.abs(p.x))), 5);
        const lying = phase === 'leaving' || phase === 'over' ? [0, 1, 2, 3] : [4, 5, 6, 7];
        vertices(car.wheels.mesh, (p, bone) => lying.includes(bone) && (nearest = Math.min(nearest, Math.abs(p.x))), 5);
        expect(nearest, `${phase} ${t}, stop ${stop}`).toBeGreaterThan(1.1);
      }
    }
  });

  it('never comes near the player who stands before the car', () => {
    const moments: [RoundPhase, number][] = [];
    for (let t = 0; t <= ARRIVE_TIME; t += 0.25) moments.push(['arriving', t]);
    for (let t = 0; t <= 30; t += 0.25) moments.push(['stopped', t]);
    for (let t = 0; t <= LEAVE_TIME; t += 0.25) moments.push(['leaving', t]);
    for (const [phase, t] of moments) {
      show(phase, t);
      for (const aspect of [390 / 844, 844 / 390]) {
        const { x, z } = standingPose(aspect).position;
        vertices(crew, (p) => expect(Math.hypot(p.x - x, p.z - z), `${phase} ${t}`).toBeGreaterThan(0.8), 9);
      }
    }
  });

  it.each(STOPS)('has the guns on the nuts, the hose in the car and the wheels in the hands when the plan says so (stop %i)', (stop) => {
    const plan = stopPlan(stop);
    const bone = (k: number) => crew.skeleton.bones[k]!.matrixWorld.elements;
    const GUN = 7 * BODY;
    plan.wheels.forEach((w, i) => {
      const { axle, side } = CORNERS[i]!;
      for (const span of [w.loosen, w.tighten]) {
        for (const k of [0.02, 0.5, 0.98]) {
          show('stopped', span.from + (span.to - span.from) * k, stop);
          const g = bone(GUN + i);
          const nut = new Vector3(side * (axle.x + axle.w / 2), axle.y + LIFT - 0.03, axle.z);
          expect(nut.distanceTo(new Vector3(g[12], g[13], g[14])), `gun ${i} at ${span.from}`).toBeLessThan(0.03);
        }
      }
      // The palms are at the tyre.
      for (const [t, wheel] of [[w.off.to, i], [w.on.from, i + 4]] as const) {
        show('stopped', t, stop);
        const c = wheelBone(wheel);
        for (const hand of [0, 1]) {
          const f = bone(i * BODY + 5 + hand);
          const palm = new Vector3(f[12]! - f[4]! * 0.33, f[13]! - f[5]! * 0.33, f[14]! - f[6]! * 0.33);
          const d = palm.distanceTo(new Vector3(c[12], c[13], c[14]));
          expect(d, `hand ${hand} of ${i} at ${t}`).toBeGreaterThan(axle.r - 0.06);
          expect(d, `hand ${hand} of ${i} at ${t}`).toBeLessThan(axle.r + 0.1);
        }
      }
      // In between, the hub is bare.
      show('stopped', (w.off.to + w.on.from) / 2, stop);
      for (const wheel of [i, i + 4]) expect(Math.abs(wheelBone(wheel)[12]!)).toBeGreaterThan(1.3);
    });
    for (const t of [plan.fuel.from, (plan.fuel.from + plan.fuel.to) / 2, plan.fuel.to]) {
      show('stopped', t, stop);
      const n = bone(GUN + 4);
      expect(new Vector3(FUEL_PORT[0], FUEL_PORT[1] + LIFT, FUEL_PORT[2]).distanceTo(new Vector3(n[12], n[13], n[14]))).toBeLessThan(0.01);
    }
  });

  it.each(STOPS)('moves without jumps through the whole stop, also at the turns between phases (stop %i)', (stop) => {
    const joints = Array.from({ length: 7 * BODY + 5 }, (_, k) => k);
    let last: number[][] | null = null;
    const off = stop + PAT_FIRST + 1;
    const check = (phase: RoundPhase, t: number) => {
      show(phase, t, stop, phase === 'stopped' && t >= off ? off : undefined);
      const now = joints.map((k) => Array.from(crew.skeleton.bones[k]!.matrixWorld.elements.slice(12, 15)));
      if (last) for (const k of joints) expect(Math.hypot(...[0, 1, 2].map((c) => now[k]![c]! - last![k]![c]!)), `bone ${k} at ${phase} ${t.toFixed(2)}`).toBeLessThan(0.115);
      last = now;
    };
    for (let t = 3; t < ARRIVE_TIME; t += DT) check('arriving', t);
    for (let t = 0; t < off + JUMP_DURATION; t += DT) if (t < 10 || t > stop - 9) check('stopped', t);
      else last = null;
    for (let t = 0; t < LEAVE_TIME; t += DT) check('leaving', t);
  });

  it.each(STOPS)('moves its hands no faster than people do (stop %i)', (stop) => {
    const palms = new Float64Array(15 * 2);
    let last: Float64Array | null = null;
    for (let t = 0; t < stop + 1; t += DT) {
      if (t > 12 && t < stop - 20) {
        last = null;
        continue;
      }
      show('stopped', t, stop);
      for (let i = 0; i < 5; i++) for (const h of [0, 1]) palm(i, h).toArray(palms, (i * 2 + h) * 3);
      if (last) for (let k = 0; k < 10; k++) expect(Math.hypot(...[0, 1, 2].map((c) => palms[k * 3 + c]! - last![k * 3 + c]!)) / DT, `hand ${k} at ${t.toFixed(2)}`).toBeLessThan(5.2);
      last = palms.slice();
    }
  });

  it('has every mechanic busy all the time from the first wheel to the last (stop 120)', () => {
    for (let i = 0; i < 4; i++) {
      for (let from = 5; from < 114; from += 4) {
        const box = [new Vector3(9, 9, 9), new Vector3(-9, -9, -9)] as const;
        for (let t = from; t < from + 4; t += 0.2) {
          show('stopped', t, 120);
          for (const h of [0, 1]) if (h || t > 60) (box[0].min(palm(i, h)), box[1].max(palm(i, h)));
        }
        expect(box[0].distanceTo(box[1]), `mechanic ${i} from ${from}`).toBeGreaterThan(0.09);
      }
    }
  });

  it('holds what it carries: the guns until they stand on the ground, and the nozzle with both hands', () => {
    const plan = stopPlan(30);
    const at = (bone: number, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(crew.skeleton.bones[bone]!.matrixWorld);
    for (let t = 1; t < 29; t += 0.05) {
      show('stopped', t);
      plan.wheels.forEach((w, i) => {
        if (t < w.off.from + 0.32 || t > w.on.from + 0.7) expect(palm(i, 1).distanceTo(at(7 * BODY + i, -0.02, -0.09, -0.28)), `gun ${i} at ${t}`).toBeLessThan(0.06);
      });
      if (t > 1.3) for (const [hand, x, z] of [[1 - PAT_HAND, 0.03 * GARAGE, -0.52], [PAT_HAND, -0.05 * GARAGE, -0.4]] as const) expect(palm(4, hand).distanceTo(at(7 * BODY + 4, x, -0.01, z)), `nozzle, hand ${hand} at ${t}`).toBeLessThan(0.05);
    }
  });

  it('stands the guns clear of the wheels that lie beside them', () => {
    const plan = stopPlan(30);
    plan.wheels.forEach((w, i) => {
      for (const [t, wheel] of [[w.off.to + 1, i], [w.on.from - 1.2, i], [w.off.to + 1, i + 4]] as const) {
        show('stopped', t);
        const { r, w: width } = CORNERS[i]!.axle;
        const e = wheelBone(wheel);
        let near = 9;
        vertices(crew, (v, bone) => {
          if (bone === 7 * BODY + i && v.y < width) near = Math.min(near, Math.hypot(v.x - e[12]!, v.z - e[14]!) - r);
        });
        expect(near, `gun ${i}, wheel ${wheel}`).toBeGreaterThan(0.005);
      }
    });
  });

  it('has the hose beside the fuel man, never through him, and him clear of the wheels on the ground', () => {
    const p = new Vector3();
    for (let t = 0; t < 36; t += 0.07) {
      show('stopped', t);
      const chest = crew.skeleton.bones[4 * BODY + 1]!.matrixWorld.clone().invert();
      for (let k = 0; k < 40; k++) {
        const [a, b] = [Math.floor(k / 3), Math.min(13, Math.floor(k / 3) + 1)].map((n) => new Vector3().setFromMatrixPosition(crew.skeleton.bones[7 * BODY + 5 + n]!.matrixWorld));
        p.lerpVectors(a!, b!, (k % 3) / 3).applyMatrix4(chest);
        if (p.y > -0.2 && p.y < 0.4) expect(Math.hypot(p.x / 0.2, p.z / 0.14), `hose at ${t.toFixed(2)}`).toBeGreaterThan(1.05);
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

  it('pats the car while the player overstays, where they see it, and never on the glass', () => {
    const outline = glassOutline();
    for (const stop of STOPS) {
      const first = stop + PAT_FIRST;
      for (const t of [first, first + PAT_SECOND, first + 1.8 * 3]) {
        expect(lastPat({ phase: 'stopped', t: t + 1e-6, stop })).toBeCloseTo(t, 5);
        show('stopped', t, stop);
        const hand = palm(4, PAT_HAND);
        expect(hand.distanceTo(new Vector3(PAT_POINT.x, PAT_POINT.y, PAT_POINT.z))).toBeLessThan(0.02);
        for (const [width, height] of [[390, 844], [844, 390]] as const) {
          const aspect = width / height;
          const view = { ...hoodPoseFor({ outline, center: glassCenter() }, aspect), fovY: fovFor(aspect), aspect };
          const pixel = (v: { x: number; y: number; z: number }) => {
            const q = project(view, v)!;
            return [((q.x + 1) / 2) * width, ((1 - q.y) / 2) * height] as const;
          };
          const [x, y] = pixel(hand);
          expect(Math.min(x, y, width - x, height - y)).toBeGreaterThan(20);
          // Clear of the hop-off button, and outside the glass.
          expect(x < width - 92 - 20 || y > 100).toBe(true);
          let inside = false;
          const ring = outline.map(pixel);
          ring.forEach(([ax, ay], k) => {
            const [bx, by] = ring[(k + 1) % ring.length]!;
            if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
          });
          expect(inside).toBe(false);
        }
      }
      // The hand lifts in between, and he is back before the car can go.
      show('stopped', first + PAT_SECOND / 2, stop);
      expect(palm(4, PAT_HAND).y).toBeGreaterThan(PAT_POINT.y + 0.05);
      show('stopped', first + JUMP_DURATION, stop, first);
      expect(palm(4, PAT_HAND).x * GARAGE).toBeGreaterThan(1.1);
    }
  });

  it('pats bodywork, not air, and leans over the car without standing in it', () => {
    show('stopped', 30 + PAT_FIRST);
    /** Height of the body above (x, z), and its half width at z up to the height of a leg. */
    const hull = (car.group.getObjectByName('car-body') as Mesh).geometry;
    const [p, index] = [hull.getAttribute('position'), hull.index];
    let top = 0;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < (index ?? p).count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, index ? index.getX(i + k) : i + k));
      const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      const u = ((b.z - c.z) * (PAT_POINT.x - c.x) + (c.x - b.x) * (PAT_POINT.z - c.z)) / d;
      const v = ((c.z - a.z) * (PAT_POINT.x - c.x) + (a.x - c.x) * (PAT_POINT.z - c.z)) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, u * a.y + v * b.y + (1 - u - v) * c.y);
    }
    expect(palm(4, PAT_HAND).y - top).toBeGreaterThan(0.01);
    expect(palm(4, PAT_HAND).y - top).toBeLessThan(0.05);
    let side = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - FUEL_PAT.z) < 0.35 && p.getY(i) < 0.6) side = Math.max(side, Math.abs(p.getX(i)));
    let near = 9;
    vertices(crew, (v, bone) => Math.floor(bone / BODY) === 4 && v.y < 0.6 && (near = Math.min(near, v.x * GARAGE)));
    expect(near).toBeGreaterThan(side - 0.02);
  });

  it('has stepped back with an arm in the air one second after it is done', () => {
    for (const stop of STOPS) {
      show('stopped', stop, stop);
      show('leaving', 1, stop);
      for (let i = 0; i < 5; i++) {
        let [high, near] = [0, 9];
        vertices(crew, (p, bone) => {
          if (Math.floor(bone / BODY) !== i) return;
          high = Math.max(high, p.y);
          near = Math.min(near, Math.abs(p.x));
        }, 3);
        expect(high, `arm of ${i}`).toBeGreaterThan(1.95);
        expect(near).toBeGreaterThan(1.4);
      }
    }
  });

  it('never steps into the ground', () => {
    for (let t = 0; t < 34; t += 0.11) {
      show('stopped', t);
      vertices(crew, (p, bone) => bone < 7 * BODY && expect(p.y, `bone ${bone} at ${t.toFixed(2)}`).toBeGreaterThan(-0.05), 7);
    }
  });
});

describe('what it costs', () => {
  const SKY = { calls: 1, triangles: 32 * 48 * 2 };

  it('stays within 36 draw calls and 178,000 triangles even if everything is in the picture and throws its shadow', () => {
    let { calls, triangles } = SKY;
    // The hands are drawn on top, in a few draws of their own.
    for (const root of [car.group, pit.group, createHands(null).scene]) {
      root.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const n = (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3;
        const times = o.castShadow ? 2 : 1;
        calls += times;
        triangles += n * times;
      });
    }
    expect(calls).toBeLessThanOrEqual(36);
    expect(triangles).toBeLessThanOrEqual(178_000);
    expect(car.group.children).not.toContain(car.wheels.mesh);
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
    for (const i of [0, 1, 2, 3]) expect([size(i) > 0.3, size(i + 4) > 0.3]).toEqual([false, true]);
    expect(size(8)).toBeLessThan(0.01); // the jacks belong to the car
    show('stopped', 30);
    expect(size(8)).toBeGreaterThan(0.3);
    show('leaving', LEAVE_TIME);
    show('over', 0.5);
    for (const i of [0, 1, 2, 3]) expect([size(i) > 0.3, size(i + 4) > 0.3]).toEqual([true, false]);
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
