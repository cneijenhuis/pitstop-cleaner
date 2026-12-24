/* The cameras against the real box: what each may show is seen from it, and nothing is at its lens. */
import { Mesh, PerspectiveCamera, SkinnedMesh, Texture, Vector3 } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { STEP } from '../engine/loop.ts';
import { buildCar } from '../scene/car.ts';
import { buildPit } from '../scene/pit.ts';
import { createPlay } from '../scene/play.ts';
import { CAMERAS, createAngles, newView } from './angles.ts';
import type { Camera } from './angles.ts';
import { planReplay } from './cut.ts';
import type { ShotKind } from './cut.ts';
import { createPlayer } from './player.ts';
import { STOPS, playStop } from './stops.ts';
import { summarize } from './summary.ts';
import type { Summary } from './summary.ts';

// Drawn on a canvas, which does not exist here.
vi.mock('../scene/hand-textures.ts', () => ({ clothTextures: () => ({}), gloveTextures: () => ({}) }));
vi.mock('../scene/textures.ts', async (original) => ({
  ...(await original<typeof import('../scene/textures.ts')>()),
  createLiveryTexture: () => new Texture(),
  createRoughnessTexture: () => new Texture(),
}));
vi.mock('../scene/pit/signs.ts', async (original) => ({ ...(await original<typeof import('../scene/pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('../scene/crew-kit.ts', async (original) => ({ ...(await original<typeof import('../scene/crew-kit.ts')>()), createCrewSheet: () => ({}) }));
vi.mock('../scene/pit/ground-picture.ts', () => ({ createLaneTexture: () => new Texture() }));

vi.setConfig({ testTimeout: 240_000 });

/** Who a triangle belongs to: a subject does not hide itself. */
type Owner = 'car' | 'crew' | 'thing';
interface World {
  /** Nine numbers a triangle. */
  at: Float32Array;
  owner: Owner[];
  see: boolean[];
}

const skinned = new Vector3();
function collect(roots: Object3D[], car: Object3D): World {
  const at: number[] = [];
  const owner: Owner[] = [];
  const see: boolean[] = [];
  const walk = (o: Object3D, who: Owner) => {
    if (!o.visible || o.name === 'glow' || o.name === 'shade') return;
    if (o === car) who = 'car';
    if (o.name === 'crew') who = 'crew';
    if (o instanceof Mesh) {
      const mesh = o as Mesh;
      const p = mesh.geometry.getAttribute('position');
      const world = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        skinned.fromBufferAttribute(p, i);
        if (mesh instanceof SkinnedMesh) mesh.applyBoneTransform(i, skinned);
        skinned.applyMatrix4(mesh.matrixWorld);
        world.set([skinned.x, skinned.y, skinned.z], i * 3);
      }
      const index = mesh.geometry.index;
      const n = index ? index.count : p.count;
      const clear = (mesh.material as { transparent?: boolean }).transparent === true;
      for (let i = 0; i + 2 < n; i += 3) {
        for (let k = 0; k < 3; k++) {
          const v = index ? index.getX(i + k) : i + k;
          at.push(world[v * 3]!, world[v * 3 + 1]!, world[v * 3 + 2]!);
        }
        owner.push(who);
        see.push(clear);
      }
    }
    for (const child of o.children) walk(child, who);
  };
  for (const root of roots) {
    root.updateMatrixWorld(true);
    walk(root, 'thing');
  }
  return { at: Float32Array.from(at), owner, see };
}

/** Whether anything solid lies between the two points, a hand's breadth short of the second one. */
function hidden(world: World, from: Vector3, to: Vector3, ignore: Owner | null): boolean {
  const dir = to.clone().sub(from);
  const far = dir.length();
  dir.divideScalar(far);
  const end = far - 0.12;
  const [ox, oy, oz] = [from.x, from.y, from.z];
  const [dx, dy, dz] = [dir.x, dir.y, dir.z];
  const low = [Math.min(ox, ox + dx * end), Math.min(oy, oy + dy * end), Math.min(oz, oz + dz * end)];
  const high = [Math.max(ox, ox + dx * end), Math.max(oy, oy + dy * end), Math.max(oz, oz + dz * end)];
  const a = world.at;
  next: for (let t = 0, i = 0; i < a.length; t++, i += 9) {
    if (world.see[t] || world.owner[t] === ignore) continue;
    for (let k = 0; k < 3; k++) {
      const [p, q, r] = [a[i + k]!, a[i + 3 + k]!, a[i + 6 + k]!];
      if ((p < low[k]! && q < low[k]! && r < low[k]!) || (p > high[k]! && q > high[k]! && r > high[k]!)) continue next;
    }
    const [ax, ay, az] = [a[i]!, a[i + 1]!, a[i + 2]!];
    const [e1x, e1y, e1z] = [a[i + 3]! - ax, a[i + 4]! - ay, a[i + 5]! - az];
    const [e2x, e2y, e2z] = [a[i + 6]! - ax, a[i + 7]! - ay, a[i + 8]! - az];
    const [px, py, pz] = [dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x];
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const [sx, sy, sz] = [ox - ax, oy - ay, oz - az];
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x];
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const s = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (s > 0.02 && s < end) return true;
  }
  return false;
}

/** Whether a triangle comes within `reach` of the point (to the spacing of the points tried on it). */
function touches(world: World, p: Vector3, reach: number): boolean {
  const a = world.at;
  const q = new Vector3();
  const [u, v, w] = [new Vector3(), new Vector3(), new Vector3()];
  next: for (let i = 0; i < a.length; i += 9) {
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = [a[i + k]!, a[i + 3 + k]!, a[i + 6 + k]!];
      const c = p.getComponent(k);
      if (Math.min(x, y, z) > c + reach || Math.max(x, y, z) < c - reach) continue next;
    }
    u.fromArray(a, i);
    v.fromArray(a, i + 3);
    w.fromArray(a, i + 6);
    const n = Math.max(1, Math.ceil(Math.max(u.distanceTo(v), v.distanceTo(w), w.distanceTo(u)) / 0.08));
    for (let k = 0; k <= n; k++) {
      for (let l = 0; l <= n - k; l++) {
        q.set(0, 0, 0).addScaledVector(u, k / n).addScaledVector(v, l / n).addScaledVector(w, (n - k - l) / n);
        if (q.distanceTo(p) < reach) return true;
      }
    }
  }
  return false;
}

/** The times at which a shot of `kind` can be running. */
function moments(s: Summary, kind: ShotKind): [number, number][] {
  const jump = s.jumps[0]!;
  const hop = s.hops.at(-1)!;
  switch (kind) {
    case 'arrival': return [[1.5, s.arrived + 0.4]];
    case 'departure': return [[s.release - 0.2, s.release + 3.6]];
    case 'stumble': return s.stumble === null ? [] : [[s.stumble, s.stumble + 1.4]];
    case 'jump': return [[jump - 0.5, jump + 1.9]];
    case 'hopOff': return [[hop - 0.7, hop + 1.5]];
    case 'overrun': return [[s.done - 0.4, s.release]];
    case 'wait': return [[s.arrived, jump]];
    case 'clean': return s.hood.map((h) => [h.from, h.to]);
    case 'tyres': return s.wheels.map((h) => [h.from, h.to]);
  }
}

interface Sample {
  id: string;
  time: number;
  aspect: number;
  /** Share of the points of the subject that are in the picture and not hidden. */
  seen: number;
  near: boolean;
}

/** Every camera at every moment it may be chosen for, against the box as it then is. */
function survey(name: string, every: number): Sample[] {
  const live = playStop({ ...STOPS[name]!, hands: 'busy' });
  const summary = summarize(live.recording);
  const angles = createAngles(summary);
  const car = buildCar();
  const pit = buildPit();
  pit.backs.visible = true;
  const play = createPlay(car, pit);
  const player = createPlayer(live.recording);
  const out: Sample[] = [];
  const camera = new PerspectiveCamera();
  const view = newView();
  const views = new Map<Camera, [number, number][]>(CAMERAS.map((c) => [c, c.kinds.flatMap((k) => moments(summary, k))]));
  const jobs = Math.ceil(angles.duration / every);
  for (let j = 0, done = 0; j < jobs; j++) {
    const time = j * every + 0.05;
    for (; done * STEP <= time && player.step(); done++) {
      play.step(STEP, player.moment);
    }
    const due = CAMERAS.filter((c) => views.get(c)!.some(([a, b]) => time >= a && time <= b) && angles.angles.find((a) => a.id === c.id)!.usable(time));
    if (!due.length) continue;
    play.apply(1);
    const world = collect([car.group, pit.group], car.group);
    for (const c of due) {
      const span = views.get(c)!.find(([a, b]) => time >= a && time <= b)!;
      for (const aspect of [390 / 844, 844 / 390]) {
        const progress = Math.min(1, (time - span[0]) / 3);
        angles.view(c, span[0], time, progress, aspect, view);
        camera.position.set(view.x, view.y, view.z);
        camera.lookAt(view.tx, view.ty, view.tz);
        camera.fov = view.fov;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const on = angles.boarding(time);
        let points: [number, number, number][];
        let ignore: Owner | null = null;
        if (c.subject === 'car') {
          const at = angles.carAt(time);
          points = [-1.6, 0, 1.6].map((dz) => [at.x, 0.95, at.z + dz]);
          ignore = 'car';
        } else if (c.subject === 'cleaner') {
          const mix = (a: number, b: number) => a + (b - a) * on;
          points = [
            [mix(1.65, 0), mix(1.65, 1.6), mix(-3.75, -1.55)],
            [mix(1.65, 0), mix(1.2, 1.3), mix(-3.75, -1.7)],
            [mix(1.65, 0), mix(1, 0.95), mix(-3.75, -1.1)],
          ];
          if (c.look === 'hands') points = [points[0]!, points[2]!, [0.2, 0.95, -1.05], [-0.2, 0.95, -1.05]];
          if (c.id === 'screen') points = [[0, 1.6, -1.55], [0, 1.3, -1.7], [0.1, 0.95, -1.1]];
        } else {
          // The wheel and the man at it.
          points = [
            [view.tx, 0.45, view.tz],
            [view.tx + Math.sign(view.tx) * 0.2, 0.95, view.tz],
            [view.tx, 0.75, view.tz],
          ];
          if (c.id === 'over-box') points = [[1.2, 0.7, -1.4], [1.2, 0.7, 1.6], [-1.2, 0.7, -1.4], [-1.2, 0.7, 1.6]];
          ignore = 'crew';
        }
        const eye = camera.position.clone();
        const good = points.filter((p) => {
          const to = new Vector3(...p);
          const ndc = to.clone().project(camera);
          return ndc.z < 1 && Math.abs(ndc.x) <= 0.95 && Math.abs(ndc.y) <= 0.95 && !hidden(world, eye, to, ignore);
        });
        // Inside the car it is tight: there nothing may come nearer than 0.15 m (the near plane is at 0.1 m).
        out.push({ id: c.id, time, aspect, seen: good.length / points.length, near: touches(world, eye, c.inside ? 0.15 : 0.25) });
      }
    }
  }
  return out;
}

describe('the cameras of the replay', () => {
  it('are at least ten, among them those asked for', () => {
    expect(CAMERAS.length).toBeGreaterThanOrEqual(10);
    for (const id of ['low', 'side', 'shoulder', 'screen', 'gantry', 'front', 'rear']) expect(CAMERAS.map((c) => c.id)).toContain(id);
  });

  it('are only chosen for the moments they are made and checked for', () => {
    const astray = new Set<string>();
    for (const name of Object.keys(STOPS)) {
      const { recording } = playStop({ ...STOPS[name]!, hands: 'busy' });
      const summary = summarize(recording);
      const { angles } = createAngles(summary);
      for (let seed = 1; seed <= 100; seed++) {
        for (const shot of planReplay(summary, angles, seed)) {
          if (!CAMERAS.find((c) => c.id === shot.angle)!.kinds.includes(shot.kind)) astray.add(`${name}: ${shot.angle} for ${shot.kind} at ${shot.from.toFixed(1)}`);
        }
      }
    }
    expect([...astray]).toEqual([]);
  });

  it('see their subject for most of the time, in both formats, with nothing at the lens', () => {
    const all = ['usual', 'stumbleEarly', 'overrun', 'onAndOff'].flatMap((name) => survey(name, name === 'usual' ? 0.8 : 1.6));
    const report = CAMERAS.map((c) => {
      const mine = all.filter((s) => s.id === c.id);
      const share = (aspect: number) => {
        const list = mine.filter((s) => (s.aspect < 1) === aspect < 1);
        return Math.round((100 * list.filter((s) => s.seen >= 0.5).length) / Math.max(1, list.length));
      };
      const near = mine.filter((s) => s.near);
      const lost = mine.filter((s) => s.seen < 0.5);
      return { id: c.id, samples: mine.length, portrait: share(0.5), landscape: share(2), near: near.length, nearAt: near.slice(0, 4).map((s) => s.time.toFixed(1)).join(' '), lostAt: [...new Set(lost.map((s) => s.time.toFixed(1)))].slice(0, 8).join(' ') };
    });
    console.log(report.map((r) => JSON.stringify(r)).join('\n'));
    for (const r of report) {
      expect(r.samples, r.id).toBeGreaterThan(0);
      expect(r.portrait, `${r.id} portrait`).toBeGreaterThanOrEqual(80);
      expect(r.landscape, `${r.id} landscape`).toBeGreaterThanOrEqual(80);
      expect(r.near, `${r.id} at the lens at ${r.nearAt}`).toBe(0);
    }
  });
});
