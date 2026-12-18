import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { prism } from './geo.ts';
import type { PrismAxis } from './geo.ts';

describe('prism', () => {
  const square: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const axis of ['x', 'y', 'z'] as PrismAxis[]) {
    for (const [from, to] of [[-0.5, 0.5], [0.5, -0.5]]) {
      for (const outline of [square, [...square].reverse()]) {
        it(`winds outwards along ${axis} from ${from} to ${to}`, () => {
          const g = prism(outline, axis, from!, to!);
          const p = g.getAttribute('position');
          const idx = g.getIndex()!;
          const v = (i: number) => new Vector3(p.getX(i), p.getY(i), p.getZ(i));
          for (let t = 0; t < idx.count; t += 3) {
            const a = v(idx.getX(t));
            const b = v(idx.getX(t + 1));
            const c = v(idx.getX(t + 2));
            const n = b.clone().sub(a).cross(c.clone().sub(a));
            const mid = a.add(b).add(c).divideScalar(3);
            expect(n.dot(mid)).toBeGreaterThan(0);
          }
        });
      }
    }
  }
});
