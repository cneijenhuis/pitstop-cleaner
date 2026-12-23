import { Group, Mesh, SkinnedMesh, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ARRIVE_TIME, LEAVE_TIME } from '../round/phase.ts';
import type { RoundMoment, RoundPhase } from '../round/phase.ts';
import { LIFT, stopPlan } from '../round/stop-plan.ts';
import { buildCar } from './car.ts';
import type { Car } from './car.ts';
import { ARRIVE_WAY, carPlace } from './drive.ts';
import { buildPit } from './pit.ts';
import type { PitScene } from './pit.ts';
import { createPlay } from './play.ts';
import type { Play } from './play.ts';
import { CORNERS } from './wheels.ts';

// Drawn on a canvas, which does not exist here.
vi.mock('./textures.ts', async (original) => ({
  ...(await original<typeof import('./textures.ts')>()),
  createLiveryTexture: () => new Texture(),
  createRoughnessTexture: () => new Texture(),
  createGroundTexture: () => new Texture(),
}));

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
function show(phase: RoundPhase, t: number, stop = 30): void {
  const moment: RoundMoment = { phase, t, stop };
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
        show('stopped', stop, stop); // the player was off in time
        show(phase, t, stop);
        let nearest = 9;
        vertices(crew, (p) => (nearest = Math.min(nearest, Math.abs(p.x))), 5);
        const lying = phase === 'leaving' || phase === 'over' ? [0, 1, 2, 3] : [4, 5, 6, 7];
        vertices(car.wheels.mesh, (p, bone) => lying.includes(bone) && (nearest = Math.min(nearest, Math.abs(p.x))), 5);
        expect(nearest, `${phase} ${t}, stop ${stop}`).toBeGreaterThan(1.1);
      }
    }
  });

  it('keeps the fixed things of the pit clear of the lane as well', () => {
    const p = (pit.group.getObjectByName('props') as Mesh).geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0.01 && p.getY(i) < 1.6 && Math.abs(p.getZ(i)) < 34) expect(Math.abs(p.getX(i))).toBeGreaterThan(1.3);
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
      expect(new Vector3(-0.337, 0.78 + LIFT, 0.3).distanceTo(new Vector3(n[12], n[13], n[14]))).toBeLessThan(0.01);
    }
  });

  it.each(STOPS)('moves without jumps through the whole stop, also at the turns between phases (stop %i)', (stop) => {
    const joints = Array.from({ length: 7 * BODY + 5 }, (_, k) => k);
    let last: number[][] | null = null;
    const check = (phase: RoundPhase, t: number) => {
      show(phase, t, stop);
      const now = joints.map((k) => Array.from(crew.skeleton.bones[k]!.matrixWorld.elements.slice(12, 15)));
      if (last) for (const k of joints) expect(Math.hypot(...[0, 1, 2].map((c) => now[k]![c]! - last![k]![c]!)), `bone ${k} at ${phase} ${t.toFixed(2)}`).toBeLessThan(0.115);
      last = now;
    };
    for (let t = 3; t < ARRIVE_TIME; t += DT) check('arriving', t);
    for (let t = 0; t < stop + 2; t += DT) if (t < 10 || t > stop - 9) check('stopped', t);
      else last = null;
    for (let t = 0; t < LEAVE_TIME; t += DT) check('leaving', t);
  });

  it('has stepped back with an arm in the air one second after it is done', () => {
    for (const stop of STOPS) {
      show('stopped', stop + 1, stop);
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
  const triangles = (root: Group) => {
    let n = 0;
    root.traverse((o) => {
      if (o instanceof Mesh) n += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3;
    });
    return n;
  };

  it('stays within 25,000 more triangles than before anything moved, and adds a single mesh', () => {
    const before = 37_697 + 13_408; // car with its driver, and pit with the standing crew
    expect(triangles(car.group) + triangles(pit.group)).toBeLessThan(before + 25_000);
    // The wheels only moved over from the car.
    expect(pit.group.children).toHaveLength(6);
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
