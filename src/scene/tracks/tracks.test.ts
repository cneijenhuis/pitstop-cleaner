import { BufferGeometry, Mesh, Texture } from 'three';
import type { EventDispatcher, Material } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BUILT } from '../../track/list.ts';
import { buildPit } from '../pit.ts';
import { trackOf } from './index.ts';

// Drawn on canvases, which do not exist here.
vi.mock('../pit/signs.ts', async (original) => ({ ...(await original<typeof import('../pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./lons/ground.ts', async (original) => ({ ...(await original<typeof import('./lons/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./spank/ground.ts', async (original) => ({ ...(await original<typeof import('./spank/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./neubuerger/ground.ts', async (original) => ({ ...(await original<typeof import('./neubuerger/ground.ts')>()), createLaneTexture: () => new Texture() }));

describe('changing the track', () => {
  it('keeps nothing of the former one, however often, and compiles nothing', () => {
    const pit = buildPit(trackOf('lons'));
    /** What takes memory on the graphics chip, and is not yet given back. */
    const alive = new Set<BufferGeometry | Texture>();
    const materials = new Set<Material>();
    const note = () =>
      pit.group.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const { map, lightMap } = o.material as { map?: Texture; lightMap?: Texture };
        materials.add(o.material as Material);
        for (const thing of [o.geometry as BufferGeometry, map, lightMap]) {
          if (!thing || alive.has(thing)) continue;
          alive.add(thing);
          const gone = () => alive.delete(thing);
          (thing as EventDispatcher<{ dispose: object }>).addEventListener('dispose', gone);
        }
      });
    note();
    const [things, looks] = [alive.size, materials.size];
    expect(things).toBeGreaterThan(8);
    const versions = [...materials].map((m) => m.version);
    for (let k = 1; k <= 20; k++) {
      const id = BUILT[k % BUILT.length]!;
      pit.show(trackOf(id));
      note();
      expect(alive.size, `after ${k}`).toBe(things);
    }
    expect(materials.size).toBe(looks);
    // Other pictures, but no other shaders.
    expect([...materials].map((m) => m.version)).toEqual(versions);
  }, 60_000);

  it('leaves the old one standing, complete, if the new one fails', () => {
    const pit = buildPit(trackOf('lons'));
    const meshes: Mesh[] = [];
    pit.group.traverse((o) => o instanceof Mesh && meshes.push(o));
    const parts = () => meshes.map((m) => m.geometry.uuid);
    const before = parts();
    let gone = 0;
    for (const m of meshes) (m.geometry as BufferGeometry).addEventListener('dispose', () => gone++);
    const broken = () => {
      throw new Error('no');
    };
    for (const part of ['build', 'layGround', 'lanePicture', 'signs', 'glow'] as const) {
      expect(() => pit.show({ ...trackOf('spank'), [part]: broken }), part).toThrow('no');
      expect([parts(), gone]).toEqual([before, 0]);
    }
    pit.show(trackOf('spank'));
    expect(parts()).not.toEqual(before);
  }, 60_000);
});
