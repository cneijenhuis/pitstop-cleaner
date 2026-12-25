import { BufferGeometry, Mesh, Texture } from 'three';
import type { BufferAttribute } from 'three';
import type { EventDispatcher, Material } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { riseOf } from '../../track/lane.ts';
import { SPANK } from '../../track/spank.ts';
import { BUILT } from '../../track/list.ts';
import { hour } from '../daylight.ts';
import { buildPit } from '../pit.ts';
import { trackOf } from './index.ts';

// Drawn on canvases, which do not exist here.
vi.mock('../pit/signs.ts', async (original) => ({ ...(await original<typeof import('../pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('./lons/ground.ts', async (original) => ({ ...(await original<typeof import('./lons/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./spank/ground.ts', async (original) => ({ ...(await original<typeof import('./spank/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./neubuerger/ground.ts', async (original) => ({ ...(await original<typeof import('./neubuerger/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./nightona/ground.ts', async (original) => ({ ...(await original<typeof import('./nightona/ground.ts')>()), createLaneTexture: () => new Texture() }));
vi.mock('./loosail/ground.ts', async (original) => ({ ...(await original<typeof import('./loosail/ground.ts')>()), createLaneTexture: () => new Texture() }));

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

describe('a track with hills', () => {
  const rise = riseOf(SPANK)!;
  const corners = (pit: ReturnType<typeof buildPit>, name: string) => {
    const p = (pit.group.getObjectByName(name) as Mesh).geometry.getAttribute('position') as BufferAttribute;
    return Array.from({ length: p.count }, (_, i) => ({ x: p.getX(i), y: p.getY(i), z: p.getZ(i) }));
  };

  it('lays ground and dark spots on its heights', () => {
    const pit = buildPit(trackOf('spank'));
    // Before the turns begin the lane runs along z.
    const near = (name: string, up: number) => corners(pit, name).filter((v) => Math.abs(v.z) < 50 && v.z > -50 && Math.abs(v.x) < 11).map((v) => v.y - up - rise.height(v.z));
    for (const [name, up] of [['ground', 0], ['shade', 0.008]] as const) {
      const off = near(name, up);
      expect(off.length, name).toBeGreaterThan(20);
      expect(Math.max(...off.map(Math.abs)), name).toBeLessThan(1e-4);
    }
  }, 60_000);

  it('lifts the halos of its lamps with the lane', () => {
    const pit = buildPit(trackOf('spank'));
    // The one at 55 m: 3.24 m above the lane there, 0.42 m either way.
    const y = corners(pit, 'glow').filter((v) => Math.abs(v.z - 55) < 1e-6).map((v) => v.y);
    expect((Math.min(...y) + Math.max(...y)) / 2).toBeCloseTo(3.24 + rise.height(55), 3);
  }, 60_000);

  it('tells the shadows on the lane where its own buildings stand', () => {
    const pit = buildPit(trackOf('lons'));
    expect([hour.sunRise.value.z, hour.sunRise.value.w]).toEqual([0, 0]);
    expect(hour.sunRoof.value[1].y).toBe(13.3);
    pit.show(trackOf('spank'));
    expect(hour.sunGarages.value[1].y).toBe(6.9);
    // No roof over its lane, and ground that rises to the south and falls to the north.
    expect(hour.sunRoof.value[1].y).toBeLessThan(0);
    expect(hour.sunRise.value.z).toBeGreaterThan(0.02);
    expect(hour.sunRise.value.w).not.toBe(0);
  }, 60_000);
});
