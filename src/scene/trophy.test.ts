import { Box3, Mesh, MeshStandardMaterial } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { buildTrophy } from './trophy.ts';

const parts = (small = false, metal: 'bronze' | 'silver' | 'gold' = 'gold') => {
  const out: Mesh[] = [];
  buildTrophy(metal, small).traverse((o) => void (o instanceof Mesh && out.push(o)));
  return out;
};

describe('the trophy', () => {
  it('stands on the ground, as high as the picture has room for', () => {
    const { min, max } = new Box3().setFromObject(buildTrophy('gold'));
    expect(min.y).toBeCloseTo(0, 1);
    expect(max.y).toBeLessThan(1.9);
    expect(Math.max(-min.x, max.x)).toBeLessThan(0.98);
  });

  it('is of its metal, with nothing red', () => {
    const colours = (['bronze', 'silver', 'gold'] as const).map((metal) => parts(false, metal).map((m) => (m.material as MeshStandardMaterial).color.getHexString()));
    expect(new Set(colours.map((c) => c[1])).size).toBe(3);
    for (const hex of colours.flat()) {
      const [r, g] = [0, 2].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(r! - g!, hex).toBeLessThan(80);
    }
  });

  it('has fewer leaves in a small picture, and numbers its parts for the outline', () => {
    expect(parts(true).length).toBeLessThan(parts().length);
    expect(new Set(parts().map((m) => m.userData.id as number)).size).toBe(11);
    const triangles = parts().reduce((n, m) => n + ((m.geometry as BufferGeometry).index?.count ?? (m.geometry as BufferGeometry).getAttribute('position').count) / 3, 0);
    expect(triangles).toBeLessThan(60000);
  });
});
