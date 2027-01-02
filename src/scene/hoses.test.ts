/*
 * The hoses over whole stops: how deep they are in people, wheels, car and ground, how their length changes and how
 * fast they move. A few stops here; `SWEEP=20 npx vitest run src/scene/hoses` prints the worst of many.
 */
import { Matrix4, Mesh, Raycaster, SkinnedMesh, Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { carShape } from '../cars/current.ts';
import { stopPlan } from '../round/stop-plan.ts';
import { buildCurrentCar } from './current-car.ts';
import { buildPit } from './pit.ts';
import { lons } from './tracks/lons/index.ts';
import { createPlay } from './play.ts';
import { BODY_BONES as BODY, CHEST, FOOT, FOREARM, HEAD, PALM, PELVIS, SHIN, THIGH, UPPER_ARM } from './crew-body.ts';
import { AIR, AIR_BONES, FIGURES, HOSE, HOSE_BONES } from './crew.ts';
import { GUNNERS } from './crew-plan.ts';
import { CORNERS } from './wheels.ts';

// Drawn on a canvas, which does not exist here.
vi.mock('./textures.ts', async (original) => ({
  ...(await original<typeof import('./textures.ts')>()),
  createLiveryTexture: () => new Texture(),
  createRoughnessTexture: () => new Texture(),
}));
vi.mock('./pit/signs.ts', async (original) => ({ ...(await original<typeof import('./pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./crew-kit.ts', async (original) => ({ ...(await original<typeof import('./crew-kit.ts')>()), createCrewSheet: () => ({}) }));
vi.mock('./tracks/lons/ground.ts', async (original) => ({ ...(await original<typeof import('./tracks/lons/ground.ts')>()), createLaneTexture: () => new Texture() }));

const DT = 1 / 60;
const HOSES = [
  { name: 'fuel', first: HOSE, count: HOSE_BONES, radius: 0.034, holder: 4 },
  { name: 'front air', first: AIR, count: AIR_BONES, radius: 0.0105, holder: GUNNERS[0]! },
  { name: 'rear air', first: AIR + AIR_BONES, count: AIR_BONES, radius: 0.0105, holder: GUNNERS[1]! },
];
/** The body as a few capsules: from bone to bone, this thick. */
const LIMBS: [number, number, number, string][] = [
  [PELVIS, CHEST, 0.13, 'trunk'], [CHEST, HEAD, 0.12, 'trunk'], [HEAD, HEAD, 0.11, 'head'],
  ...[0, 1].flatMap((s): [number, number, number, string][] => [
    [THIGH + s, SHIN + s, 0.075, 'leg'], [SHIN + s, FOOT + s, 0.055, 'leg'], [UPPER_ARM + s, FOREARM + s, 0.05, 'arm'], [FOREARM + s, PALM + s, 0.04, 'arm'],
  ]),
];

export interface Fault {
  depth: number;
  at: string;
}

/** Runs one stop, the player staying on `late` seconds, and hands every step to `see`. */
function sweep(stop: number, seed: number, late: number, worst: Map<string, Fault>): void {
  const car = buildCurrentCar();
  const pit = buildPit(lons);
  const play = createPlay(car, pit);
  const crew = pit.group.getObjectByName('crew') as SkinnedMesh;
  // The car as the height above each spot of it.
  car.group.updateMatrixWorld(true);
  const [STEP, NX, NZ] = [0.05, 45, 111];
  const tops = new Float64Array(NX * NZ);
  const ray = new Raycaster();
  const body = car.group.getObjectByName('car-body') as Mesh;
  for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) {
    ray.set(new Vector3((i - (NX - 1) / 2) * STEP, 5, (k - (NZ - 1) / 2) * STEP), new Vector3(0, -1, 0));
    tops[i * NZ + k] = ray.intersectObject(body, true)[0]?.point.y ?? 0;
  }
  const note = (key: string, depth: number, at: () => string): void => {
    const old = worst.get(key);
    if (!old || depth > old.depth) worst.set(key, { depth, at: at() });
  };
  const points = HOSES.map((h) => Array.from({ length: h.count }, () => new Vector3()));
  const before = HOSES.map((h) => Array.from({ length: h.count }, () => new Vector3()));
  const lengths = HOSES.map(() => [9e9, 0]);
  const [a, b, p, q] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const inverse = new Matrix4();
  const end = stop + late;
  let started = false;
  for (let t = 0; t < end; t += DT) {
    play.step(DT, { phase: 'stopped', t, stop, seed });
    if (Math.round(t / DT) % 2) continue;
    play.apply(1);
    pit.group.updateMatrixWorld(true);
    car.group.updateMatrixWorld(true);
    const when = () => `stop ${stop} seed ${seed} t ${t.toFixed(2)}`;
    HOSES.forEach((hose, h) => {
      const line = points[h]!;
      line.forEach((v, k) => {
        before[h]![k]!.copy(v);
        v.setFromMatrixPosition(crew.skeleton.bones[hose.first + k]!.matrixWorld);
      });
      let long = 0;
      for (let k = 1; k < line.length; k++) long += line[k]!.distanceTo(line[k - 1]!);
      lengths[h] = [Math.min(lengths[h]![0]!, long), Math.max(lengths[h]![1]!, long)];
      // How fast the line itself moves: from each point to the nearest of the line as it was, so that sliding along does not count.
      if (started) line.forEach((v, k) => {
        let near = 9;
        for (let n = 1; n < line.length; n++) {
          b.copy(before[h]![n]!).sub(before[h]![n - 1]!);
          const s = Math.min(1, Math.max(0, q.copy(v).sub(before[h]![n - 1]!).dot(b) / (b.lengthSq() || 1)));
          near = Math.min(near, q.copy(before[h]![n - 1]!).addScaledVector(b, s).distanceTo(v));
        }
        note(`${hose.name} speed`, near / (2 * DT), () => `${when()} point ${k}`);
        if (t < 1.6) note(`${hose.name} speed at the start`, near / (2 * DT), () => `${when()} point ${k}`);
      });
      // Between the bones too; not where it is fixed, at both ends.
      for (let k = 2; k < line.length - 3; k++) for (const u of [0, 0.5]) {
        p.copy(line[k]!).lerp(line[k + 1]!, u);
        note(`${hose.name} in the ground`, hose.radius * 0.4 - p.y, when);
        for (let f = 0; f < FIGURES; f++) {
          for (const [from, to, thick, kind] of LIMBS) {
            // Who holds it has the end of it in his hands and against his arms.
            if (f === hose.holder && kind === 'arm' && (hose.name === 'fuel' || k >= hose.count - 8)) continue;
            a.setFromMatrixPosition(crew.skeleton.bones[f * BODY + from]!.matrixWorld);
            b.setFromMatrixPosition(crew.skeleton.bones[f * BODY + to]!.matrixWorld);
            if (kind === 'head') b.y += 0.09, a.y += 0.06;
            b.sub(a);
            const s = Math.min(1, Math.max(0, q.copy(p).sub(a).dot(b) / (b.lengthSq() || 1)));
            const depth = thick + hose.radius - q.copy(a).addScaledVector(b, s).distanceTo(p);
            note(`${hose.name} in ${f === hose.holder ? 'its holder' : 'a body'}`, depth, () => `${when()} point ${k} figure ${f} ${kind}`);
          }
        }
        for (let w = 0; w < 8; w++) {
          const { r, w: wide } = CORNERS[w % 4]!.axle;
          q.copy(p).applyMatrix4(inverse.copy(car.wheels.mesh.skeleton.bones[w]!.matrixWorld).invert());
          note(`${hose.name} in a wheel`, Math.min(r - Math.hypot(q.x, q.y), wide / 2 - Math.abs(q.z)) + hose.radius, () => `${when()} point ${k} wheel ${w}`);
        }
        if (car.group.visible) {
          q.copy(p).applyMatrix4(inverse.copy(car.group.matrixWorld).invert());
          const i = Math.round(q.x / STEP + (NX - 1) / 2);
          const n = Math.round(q.z / STEP + (NZ - 1) / 2);
          if (i >= 0 && i < NX && n >= 0 && n < NZ && q.y > 0.15) note(`${hose.name} in the car`, Math.min(tops[i * NZ + n]! - q.y, q.y - 0.15), () => `${when()} point ${k} at ${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)}`);
        }
      }
    });
    started = true;
  }
  HOSES.forEach((hose, h) => note(`${hose.name} stretch`, lengths[h]![1]! - lengths[h]![0]!, () => `stop ${stop} seed ${seed}: ${lengths[h]![0]!.toFixed(2)} to ${lengths[h]![1]!.toFixed(2)} m`));
}

/** While the gun mechanic is at work the hose he has laid stays on the ground, and bends there in a curve. */
function laid(stop: number): { up: number; corner: number } {
  const car = buildCurrentCar();
  const pit = buildPit(lons);
  const play = createPlay(car, pit);
  const crew = pit.group.getObjectByName('crew') as SkinnedMesh;
  const plan = stopPlan(stop);
  let [up, corner] = [0, 0];
  plan.pairs.forEach(({ first }, which) => {
    const { off, tighten } = plan.wheels[first]!;
    for (let t = off.from + 1.2; t < tighten.to - 0.3; t += 0.05) {
      play.step(DT, { phase: 'stopped', t, stop });
      play.apply(1);
      const line = Array.from({ length: AIR_BONES }, (_, k) => new Vector3().setFromMatrixPosition(crew.skeleton.bones[AIR + which * AIR_BONES + k]!.matrixWorld));
      up = Math.max(up, Math.min(...line.map((v) => v.y)));
      // From the boom down to where it runs along the ground.
      const down = line.findIndex((v) => v.y < 0.03);
      for (let k = Math.max(1, down - 2); k < down + 2 && k + 1 < AIR_BONES; k++) {
        corner = Math.max(corner, line[k]!.clone().sub(line[k - 1]!).angleTo(line[k + 1]!.clone().sub(line[k]!)));
      }
    }
  });
  return { up, corner };
}

const MANY = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SWEEP ?? 0);

describe('the hoses over whole stops', () => {
  it('keeps a laid air hose on the ground, without a sharp corner where it gets there', () => {
    const { up, corner } = laid(carShape().stop ?? 30);
    expect(up).toBeLessThan(0.05);
    expect(corner).toBeLessThan(1.2);
  });

  it('keeps them out of people, wheels, car and ground, and moves them without leaps', () => {
    const worst = new Map<string, Fault>();
    const stop = carShape().stop ?? 30;
    for (let seed = 0; seed < Math.max(2, MANY); seed++) sweep(seed % 3 === 2 ? 20 : stop, seed, 4, worst);
    if (MANY) console.log([...worst].sort().map(([k, f]) => `${k}: ${f.depth.toFixed(3)} (${f.at})`).join('\n'));
    for (const { name } of HOSES) {
      const of = (what: string) => worst.get(`${name} ${what}`)?.depth ?? -9;
      // Deeper than its own thickness and a finger it is seen to pass through.
      // (A tyre is round at its shoulders, which the cylinder here is not: a little more for wheels.)
      for (const what of ['in a wheel', 'in a body', 'in its holder', 'in the car', 'in the ground']) expect.soft(of(what), `${name} ${what}`).toBeLessThan(what === 'in a wheel' ? 0.035 : 0.03);
      expect.soft(of('speed'), `${name} speed`).toBeLessThan(8);
      // As the gun mechanics set off through where their hoses hang, these do not flip from one side of them to the other.
      expect.soft(of('speed at the start'), `${name} speed at the start`).toBeLessThan(5.5);
    }
    // The fuel hose is as long as it is; the air hoses come off their reels.
    expect(worst.get('fuel stretch')!.depth).toBeLessThan(0.01);
  }, 600_000);
});
