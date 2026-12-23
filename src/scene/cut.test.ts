import { PlaneGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { cutHole, splitBy } from './cut.ts';

const area = (g: BufferGeometry) => {
  const p = g.getAttribute('position');
  let sum = 0;
  for (let i = 0; i < p.count; i += 3) {
    const [ax, ay] = [p.getX(i), p.getY(i)];
    sum += ((p.getX(i + 1) - ax) * (p.getY(i + 2) - ay) - (p.getX(i + 2) - ax) * (p.getY(i + 1) - ay)) / 2;
  }
  return sum;
};

describe('cutting surfaces', () => {
  const plane = () => new PlaneGeometry(2, 2, 3, 3);

  it('opens a rectangular hole and keeps the winding', () => {
    const g = cutHole(plane(), [(x) => 0.5 - Math.abs(x - 0.1), (_, y) => 0.4 - Math.abs(y)]);
    expect(area(g)).toBeCloseTo(4 - 0.8, 2);
  });

  it('leaves triangles away from the hole whole', () => {
    expect(cutHole(plane(), [(x) => x - 5, (_, y) => y]).getAttribute('position').count).toBe(18 * 3);
  });

  it('splits along a line without losing area, also for a field that is not linear', () => {
    const { inside, outside } = splitBy(plane(), (x) => (x > 0.2 ? 40 : 1) * (x - 0.2));
    expect(area(inside)).toBeCloseTo(1.6, 2);
    expect(area(inside) + area(outside)).toBeCloseTo(4, 5);
  });
});
