import { describe, expect, it } from 'vitest';
import { CORNER, ENTRY, EXIT } from '../track/lons.ts';
import { around, bendPoint, middleAt } from './bends.ts';

describe('the turns at the ends of the lane', () => {
  it.each([['entry', ENTRY], ['exit', EXIT], ['corner', CORNER]] as const)('%s: begins without a kink and keeps its radius', (_, bend) => {
    const z = (s: number) => bend.way * (bend.from + s);
    expect(around(bend, -5, z(-3))).toEqual([-5, z(-3)]);
    const [x, along] = around(bend, -5, z(0.01));
    expect(x).toBeCloseTo(-5, 3);
    expect(along).toBeCloseTo(z(0.01), 3);
    // To the right for who comes out of the lane northwards, and from the right for who comes from the south.
    const p = middleAt(bend, bend.ramp + 10, bendPoint());
    expect(p.x).toBeGreaterThan(0);
    expect(p.turn).toBeCloseTo(1 / bend.radius, 9);
  });

  it('keep every width: what is 3 m apart on the straight plan is 3 m apart in the bend', () => {
    for (const bend of [ENTRY, EXIT, CORNER]) {
      for (let s = 0; s < 250; s += 7) {
        const [a, b] = [around(bend, -8, bend.way * (bend.from + s)), around(bend, -5, bend.way * (bend.from + s))];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(3, 6);
      }
    }
  });

  it('are wide after the exit and tight at the entry', () => {
    expect(EXIT.radius).toBeGreaterThan(4 * ENTRY.radius);
  });
});
