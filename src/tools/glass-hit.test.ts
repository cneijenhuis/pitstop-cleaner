import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../camera/rig.ts';
import { fovFor } from '../camera/controller.ts';
import { GLASS_LIFT, GLASS_UV_SIZE, buildWindscreen, glassCenter, glassOutline, glassPoint, glassUv, isOnGlass } from '../scene/windscreen.ts';
import { glassSegments, screenToGlass } from './glass-hit.ts';
import type { ScreenView } from './glass-hit.ts';

const SIZES = [[390, 844], [844, 390], [1280, 800]] as const;

/** The game's camera on the hood, some way into its head bob, and the windscreen mesh it draws. */
function hood(width: number, height: number) {
  const rig = new CameraRig({ outline: glassOutline(), center: glassCenter() });
  rig.setAspect(width / height);
  rig.controller.toggle();
  for (let i = 0; i < 75; i++) rig.update(1 / 60);
  rig.apply(1);
  rig.camera.updateMatrixWorld();
  const view: ScreenView = { pose: rig.controller.view, fovY: fovFor(width / height), width, height };
  const data = buildWindscreen(28, 12, GLASS_LIFT);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(data.uvs, 2));
  geometry.setIndex(new BufferAttribute(data.indices, 1));
  return { rig, view, mesh: new Mesh(geometry, new MeshBasicMaterial()) };
}

const mm = ([u, v]: [number, number]) => ({ x: u * GLASS_UV_SIZE.u * 1000, y: v * GLASS_UV_SIZE.v * 1000 });

describe('screenToGlass', () => {
  it('lies within 5 mm of the dirt drawn under the screen point, at all three sizes', () => {
    for (const [width, height] of SIZES) {
      const { rig, view, mesh } = hood(width, height);
      const ray = new Raycaster();
      let checked = 0;
      let worst = 0;
      for (let px = 0; px < width; px += width / 40) {
        for (let py = 0; py < height; py += height / 40) {
          ray.setFromCamera(new Vector2((px / width) * 2 - 1, 1 - (py / height) * 2), rig.camera);
          const drawn = ray.intersectObject(mesh)[0];
          const hit = screenToGlass(view, { x: px, y: py });
          if (!drawn || !hit) continue;
          const want = mm([drawn.uv!.x, drawn.uv!.y]);
          worst = Math.max(worst, Math.hypot(hit.x - want.x, hit.y - want.y));
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(150);
      expect(worst).toBeLessThan(5);
    }
  });

  it('finds points of the glass through the projection and nothing beside it', () => {
    const { rig, view } = hood(390, 844);
    for (const s of [0.05, 0.3, 0.5, 0.8, 0.95]) {
      for (const t of [0.05, 0.4, 0.7, 0.95]) {
        const p = glassPoint(s, t, GLASS_LIFT);
        const q = new Vector3(p.x, p.y, p.z).project(rig.camera);
        const hit = screenToGlass(view, { x: ((q.x + 1) / 2) * 390, y: ((1 - q.y) / 2) * 844 })!;
        expect(isOnGlass(...glassUv(s, t))).toBe(true);
        const want = mm(glassUv(s, t));
        expect(Math.hypot(hit.x - want.x, hit.y - want.y)).toBeLessThan(1);
      }
    }
    for (const at of [{ x: 5, y: 5 }, { x: 195, y: 40 }, { x: 195, y: 800 }, { x: 1, y: 422 }]) {
      expect(screenToGlass(view, at)).toBeNull();
    }
  });

  it('cuts a move into connected pieces and leaves out what lies beside the glass', () => {
    const { view } = hood(390, 844);
    const whole = glassSegments(view, { x: 80, y: 420 }, { x: 310, y: 420 });
    expect(whole.length).toBeGreaterThan(20);
    for (let i = 1; i < whole.length; i++) expect(whole[i]![0]).toEqual(whole[i - 1]![1]);
    // Off the top and back again in one move each way.
    const out = glassSegments(view, { x: 195, y: 420 }, { x: 195, y: 100 });
    expect(out.length).toBeGreaterThan(0);
    expect(out.length).toBeLessThan(Math.ceil(320 / 4));
    expect(glassSegments(view, { x: 100, y: 60 }, { x: 300, y: 60 })).toEqual([]);
    const back = glassSegments(view, { x: 195, y: 100 }, { x: 195, y: 420 });
    expect(back.length).toBeGreaterThan(0);
  });
});
