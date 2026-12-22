import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { creasedNormals } from './normals.ts';

describe('creasedNormals', () => {
  it('keeps the corners of a box sharp', () => {
    const n = creasedNormals(new BoxGeometry(1, 2, 3), 40).getAttribute('normal');
    expect(n.count).toBe(36);
    for (let i = 0; i < n.count; i++) {
      expect(Math.max(Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i)))).toBeCloseTo(1);
    }
  });

  it('smooths shallow folds, weighted by area, and drops empty triangles', () => {
    const g = new BufferGeometry();
    // A large flat face, a small one tilted by about 27 degrees, and a triangle without area.
    g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, 4, 4, 0, 0, 0, 0, 0, 0.2, 0, 0, 0, 0.1, -0.2, 0, 0, 0, 0, 0, 0, 1, 0, 0], 3));
    const n = creasedNormals(g, 40).getAttribute('normal');
    expect(n.count).toBe(6);
    expect(n.getY(0)).toBeGreaterThan(0.999);
    expect(n.getX(0)).toBeCloseTo(n.getX(3), 6);
  });
});
