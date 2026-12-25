import { describe, expect, it } from 'vitest';
import { useShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { TEST_SHAPE } from '../cars/test-shape.ts';
import { ways } from './passing.ts';

describe('the way onto another car', () => {
  it('ends on the hood where its glass begins', () => {
    const ends = () => ways().map(([, hood]) => [hood.position.y, hood.position.z]);
    const lmp2 = ends();
    useShape(TEST_SHAPE);
    const up = TEST_SHAPE.glass.base.y - LMP2.glass.base.y;
    const back = TEST_SHAPE.glass.base.z - LMP2.glass.base.z;
    ends().forEach(([y, z], i) => {
      expect(y! - lmp2[i]![0]!).toBeCloseTo(up, 9);
      expect(z! - lmp2[i]![1]!).toBeCloseTo(back, 9);
    });
    expect(Math.hypot(up, back)).toBeGreaterThan(0.02);
    useShape(LMP2);
    expect(ends()).toEqual(lmp2);
  });
});
