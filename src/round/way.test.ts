import { describe, expect, it } from 'vitest';
import { TRACK } from '../sides.ts';
import { carPlace, newPlace } from '../scene/drive.ts';
import { ENTRY, EXIT } from '../track/lons.ts';
import { around } from './bends.ts';
import { ARRIVE_TIME, LEAVE_TIME, RUN_ON } from './phase.ts';
import { stopPlan } from './stop-plan.ts';
import { DRIVING_LANE, wayAt, wayPoint } from './way.ts';

/** Front left, front right, rear left, rear right: across and along from the middle of the car. */
const WHEELS = [[-0.775, -1.375], [0.775, -1.375], [-0.765, 1.63], [0.765, 1.63]] as const;
const at = (s: number) => {
  const p = wayAt(s, wayPoint());
  const [sin, cos] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  return { ...p, wheels: WHEELS.map(([x, z]) => ({ x: p.x + x * cos + z * sin, z: p.z - x * sin + z * cos })) };
};

describe('the way of the car', () => {
  it('stands exactly at its mark, straight, with straight wheels', () => {
    const p = at(0);
    expect([p.x, p.z, p.yaw, ...p.steer, ...p.roll].map(Math.abs)).toEqual(Array(11).fill(0));
  });

  it('comes along the driving lane and goes back into it, straight', () => {
    for (const s of [44, 30, -28, -38]) {
      expect(at(s).x).toBeCloseTo(TRACK * DRIVING_LANE, 6);
      expect(Math.abs(at(s).yaw)).toBeLessThan(1e-9);
    }
  });

  it('never slides: every wheel moves where it points, and turns as far as it rolls', () => {
    const h = 0.004;
    for (let s = -150; s < 170; s += s > -38 && s < 44 ? 0.13 : 0.37) {
      const [a, p, b] = [at(s + h), at(s), at(s - h)];
      p.wheels.forEach((_, w) => {
        const [dx, dz] = [b.wheels[w]!.x - a.wheels[w]!.x, b.wheels[w]!.z - a.wheels[w]!.z];
        const far = Math.hypot(dx, dz);
        const turn = p.yaw + p.steer[w]!;
        // Forward is -z, turned by heading and steering.
        const aside = (dx * Math.cos(turn) - dz * Math.sin(turn)) / far;
        expect(Math.abs(aside), `wheel ${w} at ${s.toFixed(2)}`).toBeLessThan(0.004);
        // Much further than it ever drives nobody has worked out how far the wheels have turned.
        if (Math.abs(s) < 74) expect((a.roll[w]! - b.roll[w]!) / far, `roll of ${w} at ${s.toFixed(2)}`).toBeCloseTo(1, 2);
      });
    }
  });

  it('stays in the middle of its lane around both turns, and is in the turn before it is gone', () => {
    for (const [bend, s] of [[EXIT, -140], [EXIT, -70], [ENTRY, 130], [ENTRY, 165]] as const) {
      // The middle of the lane passes close to the car's rear axle.
      const p = at(s);
      const [x, z] = [(p.wheels[2]!.x + p.wheels[3]!.x) / 2, (p.wheels[2]!.z + p.wheels[3]!.z) / 2];
      let near = Infinity;
      for (let d = Math.abs(s) - 12; d < Math.abs(s) + 12; d += 0.02) {
        const [lx, lz] = around(bend, TRACK * DRIVING_LANE, bend.way * d);
        near = Math.min(near, Math.hypot(lx - x, lz - z));
      }
      expect(near, `at ${s}`).toBeLessThan(0.05);
    }
    const last = carPlace({ phase: 'over', t: RUN_ON - 0.01, stop: 30 }, stopPlan(30), newPlace());
    // To the right, with the wheels turned that way.
    expect(last.yaw).toBeLessThan(-0.03);
    expect(last.steer[0]).toBeLessThan(-0.005);
  });

  it('steers no further and no faster than a driver does, and stays below 2.5 g', () => {
    const plan = stopPlan(30);
    const [a, b, c] = [newPlace(), newPlace(), newPlace()];
    const dt = 0.01;
    for (const [phase, end] of [['arriving', ARRIVE_TIME], ['leaving', LEAVE_TIME]] as const) {
      let [most, side, turned] = [0, 0, 0];
      for (let t = dt; t < end - dt; t += dt) {
        carPlace({ phase, t: t - dt, stop: 30 }, plan, a);
        carPlace({ phase, t, stop: 30 }, plan, b);
        carPlace({ phase, t: t + dt, stop: 30 }, plan, c);
        most = Math.max(most, Math.abs(b.steer[0]!), Math.abs(b.steer[1]!));
        side = Math.max(side, (Math.hypot(c.x - a.x, c.z - a.z) * Math.abs(c.yaw - a.yaw)) / (4 * dt * dt));
        turned = Math.max(turned, Math.abs(b.yaw));
        expect(Math.abs(c.steer[0]! - a.steer[0]!) / (2 * dt), `${phase} ${t.toFixed(2)}`).toBeLessThan(1.45);
      }
      expect(most).toBeLessThan(0.3);
      expect(side).toBeLessThan(24.5);
      // It is seen to turn.
      expect(turned).toBeGreaterThan(0.3);
    }
  });
});
