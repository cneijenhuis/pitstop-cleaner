/* The cameras against the real box: what each may show is seen from it, and nothing is at its lens. */
import { Mesh, MeshStandardMaterial, PerspectiveCamera, SkinnedMesh, Texture, Vector3 } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { STEP } from '../engine/loop.ts';
import { buildCurrentCar } from '../scene/current-car.ts';
import { createCleaner } from '../scene/cleaner.ts';
import { cleanerMoves } from '../scene/cleaner-moves.ts';
import { cleanerTrack } from '../scene/cleaner-track.ts';
import { buildPit } from '../scene/pit.ts';
import { trackOf } from '../scene/tracks/index.ts';
import type { Track } from '../scene/tracks/track.ts';
import { BUILT } from '../track/list.ts';
import { driveOn } from '../round/way.ts';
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
vi.mock('../scene/tracks/lons/ground.ts', async (original) => ({ ...(await original<typeof import('../scene/tracks/lons/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('../scene/tracks/spank/ground.ts', async (original) => ({ ...(await original<typeof import('../scene/tracks/spank/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('../scene/tracks/neubuerger/ground.ts', async (original) => ({ ...(await original<typeof import('../scene/tracks/neubuerger/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('../scene/tracks/nightona/ground.ts', async (original) => ({ ...(await original<typeof import('../scene/tracks/nightona/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('../scene/tracks/loosail/ground.ts', async (original) => ({ ...(await original<typeof import('../scene/tracks/loosail/ground.ts')>()), createLaneTexture: () => new Texture() }));

vi.setConfig({ testTimeout: 240_000 });

/** Who a triangle belongs to: a subject does not hide itself. */
type Owner = 'car' | 'crew' | 'cleaner' | 'thing';

/** Triangles of one mesh, boxed in runs of neighbours, so that a ray does not have to try them all. */
interface Soup {
  /** Nine numbers a triangle. */
  at: Float32Array;
  /** Low and high corner of each run of `RUN` triangles. */
  boxes: Float32Array;
  owner: Owner;
  see: boolean;
  /** Where the mesh stood when this was made: what has not moved is not made again. */
  stood: string;
}
type World = Soup[];
const RUN = 48;

const skinned = new Vector3();
function soup(mesh: Mesh, owner: Owner, stood: string): Soup {
  const p = mesh.geometry.getAttribute('position');
  const world = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    skinned.fromBufferAttribute(p, i);
    if (mesh instanceof SkinnedMesh) mesh.applyBoneTransform(i, skinned);
    skinned.applyMatrix4(mesh.matrixWorld);
    world[i * 3] = skinned.x;
    world[i * 3 + 1] = skinned.y;
    world[i * 3 + 2] = skinned.z;
  }
  const index = mesh.geometry.index;
  const n = Math.floor((index ? index.count : p.count) / 3) * 3;
  const at = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = (index ? index.getX(i) : i) * 3;
    at[i * 3] = world[v]!;
    at[i * 3 + 1] = world[v + 1]!;
    at[i * 3 + 2] = world[v + 2]!;
  }
  const boxes = new Float32Array(Math.ceil(at.length / (9 * RUN)) * 6);
  for (let b = 0; b * 6 < boxes.length; b++) {
    boxes.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9], b * 6);
    for (let i = b * 9 * RUN; i < Math.min(at.length, (b + 1) * 9 * RUN); i++) {
      const k = i % 3;
      boxes[b * 6 + k] = Math.min(boxes[b * 6 + k]!, at[i]!);
      boxes[b * 6 + 3 + k] = Math.max(boxes[b * 6 + 3 + k]!, at[i]!);
    }
  }
  return { at, boxes, owner, see: (mesh.material as { transparent?: boolean }).transparent === true, stood };
}

const made = new WeakMap<Mesh, Soup>();
function collect(roots: Object3D[], car: Object3D): World {
  const out: World = [];
  const walk = (o: Object3D, who: Owner) => {
    if (!o.visible || o.name === 'glow' || o.name === 'shade') return;
    if (o === car) who = 'car';
    if (o.name === 'crew' || o.name === 'cleaner') who = o.name;
    if (o instanceof Mesh) {
      const mesh = o as Mesh;
      const moves = mesh instanceof SkinnedMesh || (mesh as { isInstancedMesh?: boolean }).isInstancedMesh === true;
      const stood = moves ? '' : mesh.matrixWorld.elements.join();
      let mine = made.get(mesh);
      if (!mine || moves || mine.stood !== stood) made.set(mesh, (mine = soup(mesh, who, stood)));
      out.push(mine);
    }
    for (const child of o.children) walk(child, who);
  };
  for (const root of roots) {
    root.updateMatrixWorld(true);
    walk(root, 'thing');
  }
  return out;
}

/** Calls `test` for the triangles of the runs that reach into the box, until it says yes. */
function some(world: World, low: number[], high: number[], skip: (s: Soup) => boolean, test: (at: Float32Array, i: number) => boolean): boolean {
  for (const s of world) {
    if (skip(s)) continue;
    const { at, boxes } = s;
    for (let b = 0; b * 6 < boxes.length; b++) {
      const j = b * 6;
      if (boxes[j]! > high[0]! || boxes[j + 1]! > high[1]! || boxes[j + 2]! > high[2]! || boxes[j + 3]! < low[0]! || boxes[j + 4]! < low[1]! || boxes[j + 5]! < low[2]!) continue;
      const end = Math.min(at.length, (b + 1) * 9 * RUN);
      next: for (let i = b * 9 * RUN; i < end; i += 9) {
        for (let k = 0; k < 3; k++) {
          const p = at[i + k]!;
          const q = at[i + 3 + k]!;
          const r = at[i + 6 + k]!;
          if ((p < low[k]! && q < low[k]! && r < low[k]!) || (p > high[k]! && q > high[k]! && r > high[k]!)) continue next;
        }
        if (test(at, i)) return true;
      }
    }
  }
  return false;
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
  return some(world, low, high, (s) => s.see || s.owner === ignore, (a, i) => {
    const [ax, ay, az] = [a[i]!, a[i + 1]!, a[i + 2]!];
    const [e1x, e1y, e1z] = [a[i + 3]! - ax, a[i + 4]! - ay, a[i + 5]! - az];
    const [e2x, e2y, e2z] = [a[i + 6]! - ax, a[i + 7]! - ay, a[i + 8]! - az];
    const [px, py, pz] = [dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x];
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) return false;
    const [sx, sy, sz] = [ox - ax, oy - ay, oz - az];
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return false;
    const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x];
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) return false;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    return t > 0.02 && t < end;
  });
}

/** Whether a triangle comes within `reach` of the point (to the spacing of the points tried on it). */
function touches(world: World, p: Vector3, reach: number): boolean {
  const q = new Vector3();
  const [u, v, w] = [new Vector3(), new Vector3(), new Vector3()];
  return some(world, [p.x - reach, p.y - reach, p.z - reach], [p.x + reach, p.y + reach, p.z + reach], () => false, (a, i) => {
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
    return false;
  });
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
    case 'signal': return s.moments.filter((m) => m.kind === 'signal').map((m) => [m.from, m.to]);
  }
}

interface Sample {
  id: string;
  time: number;
  aspect: number;
  /** Share of the points of the subject that are in the picture and not hidden. */
  seen: number;
  /** The cleaner's helmet (or, up close, a hand and the cloth) is in the picture. */
  whole: boolean;
  near: boolean;
}

/** Every camera at every moment it may be chosen for, against the box as it then is. */
function survey(name: string, every: number, track: Track): Sample[] {
  const live = playStop({ ...STOPS[name]!, hands: 'busy' });
  const summary = summarize(live.recording);
  const moves = cleanerMoves(cleanerTrack(live.recording));
  const angles = createAngles(summary, moves);
  const cleaner = createCleaner(new MeshStandardMaterial());
  cleaner.prepare(live.recording);
  const car = buildCurrentCar();
  driveOn(track.lane);
  // Cameras and stop are planned with the box on the right, and mirrored together (`sides.test.ts`).
  const pit = buildPit({ ...track, mirrored: false });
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
      cleaner.step(STEP, player);
    }
    const due = CAMERAS.filter((c) => views.get(c)!.some(([a, b]) => time >= a && time <= b) && angles.angles.find((a) => a.id === c.id)!.usable(time));
    if (!due.length) continue;
    play.apply(1);
    cleaner.apply(1);
    const world = collect([car.group, pit.group, cleaner.group], car.group);
    for (const c of due) {
      // Eye and points are mostly the same in both formats: each ray once.
      const known = new Map<string, boolean>();
      let near: boolean | undefined;
      const span = views.get(c)!.find(([a, b]) => time >= a && time <= b)!;
      for (const aspect of [390 / 844, 844 / 390]) {
        const progress = Math.min(1, (time - span[0]) / 3);
        const from = Math.max(span[0], time - 1.5);
        angles.view(c, from, Math.min(span[1], from + 3), time, progress, aspect, view);
        camera.position.set(view.x, view.y, view.z);
        camera.lookAt(view.tx, view.ty, view.tz);
        camera.fov = view.fov;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        let points: [number, number, number][];
        /** What must be in the picture, hidden or not. */
        let needed: [number, number, number][] = [];
        let ignore: Owner | null = null;
        if (c.subject === 'car') {
          const at = angles.carAt(time);
          points = [-1.6, 0, 1.6].map((dz) => [at.x, 0.95, at.z + dz]);
          ignore = 'car';
        } else if (c.subject === 'cleaner') {
          const who = angles.cleanerAt(time);
          const near = c.look === 'spot';
          // From inside one sees him, and the spot he works on where the dashboard is not before it.
          points = near && !c.inside ? [who.spot, who.left, who.right] : [who.head, who.chest, who.spot, who.right];
          // His waist, as it were: between chest and cloth.
          const middle = who.chest.map((v, i) => (v + who.spot[i]!) / 2) as [number, number, number];
          // From inside the roof hides his head, and upright the frame is too narrow for both hands.
          if (c.inside) points = [middle, who.chest];
          needed = c.inside ? [middle] : near ? [who.spot] : [who.head, who.chest];
          ignore = 'cleaner';
        } else {
          // The wheel and the man at it.
          points = [
            [view.tx, 0.45, view.tz],
            [view.tx + Math.sign(view.tx) * 0.2, 0.95, view.tz],
            [view.tx, 0.75, view.tz],
          ];
          if (c.id === 'over-box') points = [[1.2, 0.7, -1.4], [1.2, 0.7, 1.6], [-1.2, 0.7, -1.4], [-1.2, 0.7, 1.6]];
          if (c.look === 'hand') points = [[view.tx, 1.0, view.tz], [view.tx, view.ty, view.tz], [view.tx, 1.8, view.tz]];
          ignore = 'crew';
        }
        const eye = camera.position.clone();
        const inPicture = (p: [number, number, number]) => {
          const ndc = new Vector3(...p).project(camera);
          return ndc.z < 1 && Math.abs(ndc.x) <= 0.95 && Math.abs(ndc.y) <= 0.95;
        };
        const blocked = (p: [number, number, number]) => {
          const key = `${p} ${eye.toArray()}`;
          let was = known.get(key);
          if (was === undefined) known.set(key, (was = hidden(world, eye, new Vector3(...p), ignore)));
          return was;
        };
        const good = points.filter((p) => inPicture(p) && !blocked(p));
        // Inside the car it is tight: there nothing may come nearer than 0.15 m (the near plane is at 0.1 m).
        out.push({ id: c.id, time, aspect, seen: good.length / points.length, whole: needed.every(inPicture), near: (near ??= touches(world, eye, c.inside ? 0.15 : 0.25)) });
      }
    }
  }
  return out;
}

describe('the cameras of the replay', () => {
  it('are at least ten, among them those asked for', () => {
    expect(CAMERAS.length).toBeGreaterThanOrEqual(10);
    for (const id of ['low', 'side', 'shoulder', 'screen', 'gantry', 'front', 'rear', 'walk']) expect(CAMERAS.map((c) => c.id)).toContain(id);
  });

  it('are only chosen for the moments they are made and checked for', () => {
    const astray = new Set<string>();
    for (const name of Object.keys(STOPS)) {
      // The cut's choice does not hang on what was cleaned.
      const { recording } = playStop({ ...STOPS[name]!, hands: 'none' });
      const summary = summarize(recording);
      const { angles } = createAngles(summary, cleanerMoves(cleanerTrack(recording)));
      for (let seed = 1; seed <= 100; seed++) {
        for (const shot of planReplay(summary, angles, seed)) {
          if (!CAMERAS.find((c) => c.id === shot.angle)!.kinds.includes(shot.kind)) astray.add(`${name}: ${shot.angle} for ${shot.kind} at ${shot.from.toFixed(1)}`);
        }
      }
    }
    expect([...astray]).toEqual([]);
  });

  it.each(BUILT)('see their subject for most of the time, in both formats, with nothing at the lens: %s', (id) => {
    const all = ['usual', 'stumbleEarly', 'overrun', 'onAndOff'].flatMap((name) => survey(name, name === 'usual' ? 0.8 : 1.6, trackOf(id)));
    driveOn(trackOf('lons').lane);
    const report = CAMERAS.map((c) => {
      const mine = all.filter((s) => s.id === c.id);
      const share = (aspect: number) => {
        const list = mine.filter((s) => (s.aspect < 1) === aspect < 1);
        return Math.round((100 * list.filter((s) => s.seen >= 0.5).length) / Math.max(1, list.length));
      };
      const near = mine.filter((s) => s.near);
      const lost = mine.filter((s) => s.seen < 0.5);
      const whole = Math.round((100 * mine.filter((s) => s.whole).length) / Math.max(1, mine.length));
      return { whole, id: c.id, samples: mine.length, portrait: share(0.5), landscape: share(2), near: near.length, nearAt: near.slice(0, 4).map((s) => s.time.toFixed(1)).join(' '), lostAt: [...new Set(lost.map((s) => s.time.toFixed(1)))].slice(0, 8).join(' ') };
    });
    console.log(report.map((r) => JSON.stringify(r)).join('\n'));
    for (const r of report) {
      expect(r.samples, r.id).toBeGreaterThan(0);
      expect(r.portrait, `${r.id} portrait`).toBeGreaterThanOrEqual(80);
      expect(r.landscape, `${r.id} landscape`).toBeGreaterThanOrEqual(80);
      expect(r.whole, `${r.id} shows him`).toBeGreaterThanOrEqual(90);
      expect(r.near, `${r.id} at the lens at ${r.nearAt}`).toBe(0);
    }
  });
});
