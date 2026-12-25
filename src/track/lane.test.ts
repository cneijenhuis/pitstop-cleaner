import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { around, bendPoint, middleAt } from '../round/bends.ts';
import { ARRIVE_TIME, LEAVE_TIME, RUN_ON } from '../round/phase.ts';
import type { RoundPhase } from '../round/phase.ts';
import { stopPlan } from '../round/stop-plan.ts';
import { driveOn } from '../round/way.ts';
import { carPlace, newPlace } from '../scene/drive.ts';
import { riseOf } from './lane.ts';
import { LONS } from './lons.ts';
import { DOWNHILL, SPANK, UPHILL } from './spank.ts';

const rise = riseOf(SPANK)!;

describe('the heights along the lane of Spank-Old-Champs', () => {
  it('leave the box level, at least 12 m either way, and Me Lons altogether', () => {
    for (let z = -12; z <= 12; z += 0.5) expect([rise.height(z), rise.slope(z)]).toEqual([0, 0]);
    expect(riseOf(LONS)).toBeNull();
  });

  it('have no kink: the slope changes evenly, and is what the height gains', () => {
    const h = 0.01;
    for (let z = -400; z < 400; z += 0.73) {
      expect(rise.slope(z)).toBeCloseTo((rise.height(z + h) - rise.height(z - h)) / (2 * h), 4);
      // Around the box, where one stands and looks at it, more gently than anywhere: 2 m further it is no more than 0.6% steeper.
      expect(Math.abs(rise.slope(z + 2) - rise.slope(z)), `at ${z.toFixed(1)}`).toBeLessThan(Math.abs(z) < 78 ? 0.006 : 0.022);
    }
  });

  it('come down from the south, dip after the box, and rise like a wall behind the dip', () => {
    expect(rise.height(100)).toBeGreaterThan(4);
    expect(rise.height(-90)).toBeLessThan(-3);
    expect(rise.height(-250) - rise.height(-90)).toBeGreaterThan(30);
  });
});

describe('the bends of Spank-Old-Champs', () => {
  it('go to the left at the bottom, to the right up the hill, and to the left at its top, without a kink', () => {
    const [p, q] = [bendPoint(), bendPoint()];
    const turns: number[] = [];
    for (let s = 0; s < 300; s += 1) {
      middleAt(UPHILL, s, p);
      middleAt(UPHILL, s + 1, q);
      expect(Math.abs(q.angle - p.angle)).toBeLessThan(0.02);
      expect(q.angle - p.angle).toBeCloseTo((p.turn + q.turn) / 2, 2);
      const way = Math.sign(p.turn);
      if (way && way !== turns.at(-1)) turns.push(way);
    }
    expect(turns).toEqual([-1, 1, -1]);
    expect(middleAt(DOWNHILL, 100, p).x).toBeGreaterThan(0);
  });
});

describe('the car on the hill', () => {
  beforeAll(() => driveOn(SPANK));
  afterAll(() => driveOn(LONS));
  const plan = stopPlan(30);
  const each = (step: number, run: (place: ReturnType<typeof newPlace>, what: string) => void) => {
    for (const [phase, end] of [['arriving', ARRIVE_TIME], ['stopped', 32], ['leaving', LEAVE_TIME], ['over', RUN_ON]] as [RoundPhase, number][]) {
      for (let t = 0; t < end; t += step) run(carPlace({ phase, t, stop: 30 }, plan, newPlace()), `${phase} ${t.toFixed(2)}`);
    }
  };

  it('has every wheel on the ground, and its body as they stand', () => {
    each(0.05, (place, what) => {
      const [sin, cos] = [Math.sin(place.yaw), Math.cos(place.yaw)];
      for (const [w, [x, z]] of ([[-0.775, -1.375], [0.775, -1.375], [-0.765, 1.63], [0.765, 1.63]] as const).entries()) {
        const along = place.z - x * sin + z * cos;
        // Before the bends begin the lane runs along z.
        if (along > -UPHILL.from && along < DOWNHILL.from) expect(place.ground[w]!, `wheel ${w}, ${what}`).toBeCloseTo(rise.height(along), 3);
        // The plane of the car passes through its wheels, to within what a tyre gives.
        expect(Math.abs(place.y - z * Math.sin(place.climb) - place.ground[w]!), `body at ${w}, ${what}`).toBeLessThan(0.012);
      }
    });
  });

  it('comes down the hill and drives on down it, and stands level', () => {
    const at = (phase: RoundPhase, t: number) => carPlace({ phase, t, stop: 30 }, plan, newPlace());
    expect(at('arriving', 0).y).toBeGreaterThan(0.6);
    expect(at('arriving', 0).climb).toBeLessThan(-0.03);
    expect([at('stopped', 1).y, at('stopped', 1).climb]).toEqual([0, 0]);
    expect(at('over', RUN_ON - 0.05).y).toBeLessThan(-2);
    expect(at('over', 0.5).climb).toBeLessThan(-0.03);
  });

  it('has its times and places at the box as at Me Lons', () => {
    const all = (lane: typeof LONS) => {
      driveOn(lane);
      return [['arriving', 1], ['arriving', 2.5], ['stopped', 5], ['leaving', 1.5], ['leaving', 3]].map(([phase, t]) => {
        const { x, z, yaw } = carPlace({ phase: phase as RoundPhase, t: t as number, stop: 30 }, plan, newPlace());
        return [x, z, yaw];
      });
    };
    const spank = all(SPANK);
    expect(all(LONS)).toEqual(spank);
    driveOn(SPANK);
  });

  it('keeps every width in its bends, as far as things stand beside it', () => {
    for (let s = 0; s < 260; s += 7) {
      for (const [bend, x] of [[UPHILL, -30], [UPHILL, 30], [DOWNHILL, -40], [DOWNHILL, 40]] as const) {
        const [a, b] = [around(bend, x, bend.way * (bend.from + s)), around(bend, x + 3, bend.way * (bend.from + s))];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(3, 6);
        // Nothing is turned inside out: a step along the lane goes forward on either side.
        const c = around(bend, x, bend.way * (bend.from + s + 1));
        expect(Math.hypot(c[0] - a[0], c[1] - a[1])).toBeGreaterThan(0.5);
      }
    }
  });
});
