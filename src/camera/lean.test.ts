import { describe, expect, it } from 'vitest';
import { GLASS_CELLS, cellCentre } from '../dirt/grid.ts';
import { glassCenter, glassOutline } from '../scene/windscreen.ts';
import { screenToGlass } from '../tools/glass-hit.ts';
import type { GlassPoint, ScreenPoint, ScreenView } from '../tools/glass-hit.ts';
import { CLOTH_SPEED } from '../tools/values.ts';
import { CameraController, fovFor } from './controller.ts';
import { project } from './framing.ts';
import { glassPlace } from './lean.ts';
import type { Vec3 } from './math.ts';
import type { Pose } from './pose.ts';

const SIZES = [[390, 844], [430, 932], [844, 390], [1280, 800]] as const;
const DT = 1 / 60;
const CELLS = Array.from(GLASS_CELLS, cellCentre).map(([x, y]): GlassPoint => ({ x, y }));
const [WIDTH, TOP] = [Math.max(...CELLS.map((c) => c.x)), Math.max(...CELLS.map((c) => c.y))];
const nearest = (x: number, y: number) => CELLS.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
/** Four corners, the middle and the middles of the sides, a little in from the edge. */
const PLACES = [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [0.5, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]].map(([u, v]) => nearest(60 + u! * (WIDTH - 120), 50 + v! * (TOP - 100)));
const MIDDLE = PLACES[4]!;
const off = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** A player on the hood, whose finger is at `finger` and whose tool is where `tool` says, or under the finger. */
function player(width: number, height: number, { side = 1, calm = false }: { side?: 1 | -1; calm?: boolean } = {}) {
  const camera = new CameraController({ outline: glassOutline(), center: glassCenter() });
  camera.side = side;
  camera.calm = calm;
  camera.setAspect(width / height);
  camera.follow({ at: 'hood' });
  camera.update(DT);
  const size = { width, height, fovY: fovFor(width / height) };
  const tan = Math.tan((size.fovY * Math.PI) / 360);
  const view = (pose: Readonly<Pose> = camera.still): ScreenView => ({ pose, ...size });
  const rest: Pose = structuredClone(camera.still) as Pose;
  return {
    camera, size, rest, view,
    pixel(at: GlassPoint, pose: Readonly<Pose> = camera.still): ScreenPoint {
      const q = project({ ...pose, fovY: size.fovY, aspect: width / height }, glassPlace(at, { x: 0, y: 0, z: 0 }))!;
      return { x: ((q.x + 1) / 2) * width, y: ((1 - q.y) / 2) * height };
    },
    step(action: 'wipe' | 'spray' | null, finger: ScreenPoint | null, tool?: GlassPoint, dt = DT) {
      camera.update(dt);
      const under = finger && screenToGlass(view(), finger);
      camera.work({
        action, aim: tool ?? under, under,
        finger: finger && action !== 'spray' ? { x: ((finger.x * 2 - width) / height) * tan, y: (1 - (finger.y / height) * 2) * tan } : null,
      });
      return under;
    },
  };
}
const way = (p: ReturnType<typeof player>) => off(p.camera.still.position, p.rest.position);

describe('the lean on the hood', () => {
  it('keeps the place under a finger that lies still, within a millimetre, from the first touch to the full lean', () => {
    for (const [w, h] of SIZES) for (const place of PLACES) {
      const p = player(w, h);
      const finger = p.pixel(place);
      let worst = 0;
      for (let i = 0; i < 150; i++) {
        const under = p.step('wipe', finger);
        expect(under).not.toBeNull();
        worst = Math.max(worst, Math.hypot(under!.x - place.x, under!.y - place.y));
      }
      expect(worst).toBeLessThan(1);
    }
  });

  it('keeps it too where a finger rests after a quick stroke, while the view still comes after it', () => {
    for (const [w, h] of SIZES) for (const [from, to] of [[0, 8], [6, 2], [3, 5], [8, 4]] as const) {
      const p = player(w, h);
      const [a, b] = [p.pixel(PLACES[from]!), p.pixel(PLACES[to]!)];
      for (let i = 0; i < 60; i++) p.step('wipe', a);
      for (let i = 1; i <= 18; i++) p.step('wipe', { x: a.x + ((b.x - a.x) * i) / 18, y: a.y + ((b.y - a.y) * i) / 18 });
      const rested = p.step('wipe', b);
      if (!rested) continue;
      for (let i = 0; i < 120; i++) {
        const under = p.step('wipe', b)!;
        expect(Math.hypot(under.x - rested.x, under.y - rested.y)).toBeLessThan(5);
      }
    }
  });

  it('goes to the side of the hand and nearer to it, further for a far place, and back again', () => {
    for (const [w, h] of SIZES) {
      const ways = PLACES.map((place) => {
        const p = player(w, h);
        for (let i = 0; i < 120; i++) p.step('wipe', null, place);
        const { position } = p.camera.still;
        const at = glassPlace(place, { x: 0, y: 0, z: 0 });
        expect(way(p)).toBeLessThan(0.45);
        if (place !== MIDDLE) expect(off(position, at)).toBeLessThan(off(p.rest.position, at));
        if (Math.abs(place.x - MIDDLE.x) > 100) expect(position.x * at.x).toBeGreaterThan(0.02 * Math.abs(at.x));
        const furthest = way(p);
        for (let i = 0; i < 150; i++) p.step(null, null);
        expect(way(p)).toBeLessThan(0.003);
        expect(Math.abs(p.camera.still.yaw)).toBeLessThan(0.003);
        return furthest;
      });
      expect(ways[4]).toBeLessThan(0.03);
      for (const corner of [6, 8]) expect(ways[corner]).toBeGreaterThan(0.1);
    }
  });

  it('starts and stops softly: never past its end, at the pace of a body, and hardly at all for rubbing to and fro', () => {
    for (const [w, h] of SIZES) {
      let [fast, hard, turn] = [0, 0, 0];
      const p = player(w, h);
      let [a, b] = [structuredClone(p.rest) as Pose, structuredClone(p.rest) as Pose];
      const watch = () => {
        const c = structuredClone(p.camera.still) as Pose;
        fast = Math.max(fast, off(c.position, b.position) / DT);
        turn = Math.max(turn, Math.hypot(c.yaw - b.yaw, c.pitch - b.pitch) / DT);
        const [x, y, z] = (['x', 'y', 'z'] as const).map((k) => c.position[k] - 2 * b.position[k] + a.position[k]) as [number, number, number];
        hard = Math.max(hard, Math.hypot(x, y, z) / DT ** 2);
        [a, b] = [b, c];
      };
      // From corner to corner as if there were no limit to the arm.
      for (const k of [6, 8, 0, 2, 6]) for (let i = 0; i < 45; i++) {
        p.step('wipe', null, PLACES[k]!);
        watch();
      }
      for (let i = 0; i < 120; i++) {
        p.step(null, null);
        watch();
      }
      expect(fast).toBeLessThan(0.9);
      expect(hard).toBeLessThan(7);
      expect(turn).toBeLessThan(0.5);

      // One way: always nearer to the end.
      const q = player(w, h);
      let last = 0;
      for (let i = 0; i < 150; i++) {
        q.step('wipe', null, PLACES[6]!);
        expect(way(q)).toBeGreaterThan(last - 1e-9);
        last = way(q);
      }

      const r = player(w, h);
      const xs: number[] = [];
      for (let i = 0; i < 300; i++) {
        r.step('wipe', null, { x: MIDDLE.x + 200 * Math.sin(2 * Math.PI * 2 * i * DT), y: MIDDLE.y });
        if (i > 120) xs.push(r.camera.still.position.x);
      }
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.02);
    }
  });

  it('is the same at any frame rate', () => {
    const at = (rate: number) => {
      const p = player(390, 844);
      const finger = p.pixel(PLACES[6]!);
      for (let i = 0; i < rate * 0.6; i++) p.step('wipe', finger, undefined, 1 / rate);
      return structuredClone(p.camera.still) as Pose;
    };
    const [slow, usual, quick] = [at(30), at(60), at(120)];
    expect(off(slow.position, usual.position)).toBeLessThan(0.02);
    expect(off(quick.position, usual.position)).toBeLessThan(0.01);
  });

  it('leans little for squirts, so that quick taps at changing places hit what was aimed at', () => {
    for (const [w, h] of SIZES) {
      const p = player(w, h);
      let worst = 0;
      let hit: GlassPoint | null = null;
      const order = [6, 2, 4, 8, 0, 5, 3, 7, 1, 6, 8];
      for (const k of order) {
        const place = PLACES[k]!;
        // Aimed with what was seen a tenth of a second before the finger is down.
        let finger: ScreenPoint = { x: 0, y: 0 };
        for (let i = 0; i < 30; i++) {
          if (i === 24) finger = p.pixel(place);
          p.step(i < 9 ? 'spray' : null, null, i < 9 ? (hit ?? undefined) : undefined);
        }
        hit = screenToGlass(p.view(p.camera.view), finger);
        const seen = p.pixel(place, p.camera.view);
        // Millimetres of the glass there, from the pixels it is off.
        const right = p.pixel({ x: place.x + 10, y: place.y }, p.camera.view);
        worst = Math.max(worst, (Math.hypot(seen.x - finger.x, seen.y - finger.y) / Math.hypot(right.x - seen.x, right.y - seen.y)) * 10);
      }
      expect(worst).toBeLessThan(25);
    }
  });

  it('shows at least 80% of the glass at the furthest lean, and with squirts nearly all of it', () => {
    for (const [w, h] of SIZES) for (const action of ['wipe', 'spray'] as const) for (const place of PLACES) {
      const p = player(w, h);
      for (let i = 0; i < 150; i++) p.step(action, null, place);
      const some = CELLS.filter((_, i) => i % 23 === 0);
      const seen = some.filter((c) => {
        const { x, y } = p.pixel(c);
        return x > 0 && x < w && y > 0 && y < h;
      });
      expect(seen.length / some.length).toBeGreaterThan(action === 'wipe' ? 0.8 : 0.95);
    }
  });

  it('has the far side back in the picture before the cloth can be there', () => {
    for (const [w, h] of SIZES) for (const [from, to] of [[3, 5], [5, 3], [0, 8], [8, 0], [6, 2], [2, 6]] as const) {
      const p = player(w, h);
      const [a, b] = [PLACES[from]!, PLACES[to]!];
      for (let i = 0; i < 120; i++) p.step('wipe', null, a);
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.ceil(length / CLOTH_SPEED / DT);
      for (let i = 1; i <= n; i++) {
        const u = i / n;
        p.step('wipe', null, { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
        // The cloth itself never leaves the picture.
        const { x, y } = p.pixel({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
        expect(Math.min(x, w - x, y, h - y)).toBeGreaterThan(0);
      }
    }
  });

  it('is a fifth for reduced motion', () => {
    const [full, less] = [false, true].map((calm) => {
      const p = player(390, 844, { calm });
      for (let i = 0; i < 150; i++) p.step('wipe', null, PLACES[6]!);
      return way(p);
    });
    expect(less! / full!).toBeCloseTo(0.2, 1);
  });

  it('leans the same way on the screen where the box is on the other side', () => {
    const p = player(390, 844, { side: -1 });
    const q = player(390, 844);
    for (let i = 0; i < 90; i++) for (const r of [p, q]) r.step('wipe', null, PLACES[6]!);
    expect(p.camera.still).toEqual(q.camera.still);
    // Its pose is in the plan, which is mirrored into the world.
    expect(p.camera.view.position.x).toBeCloseTo(-q.camera.view.position.x, 9);
    expect(p.camera.view.yaw).toBeCloseTo(-q.camera.view.yaw, 9);
  });

  it('hops off from where he leans, without a jump of the view, and lands upright', () => {
    const p = player(390, 844);
    for (let i = 0; i < 120; i++) p.step('wipe', null, PLACES[6]!);
    const before = p.camera.view.position;
    p.camera.follow({ at: 'jumping', to: 'standing', progress: 0.001 });
    p.camera.update(DT);
    expect(off(p.camera.view.position, before)).toBeLessThan(0.02);
    p.camera.follow({ at: 'standing', stumble: null });
    p.camera.update(DT);
    p.camera.follow({ at: 'jumping', to: 'hood', progress: 0.999 });
    p.camera.update(DT);
    p.camera.follow({ at: 'hood' });
    p.camera.update(DT);
    expect(way(p)).toBe(0);
  });
});
