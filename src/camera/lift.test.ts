import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Round } from '../round/round.ts';
import { LIFT, carLift, stopPlan } from '../round/stop-plan.ts';
import { glassFrame } from '../scene/glass-surface.ts';
import type { GlassFrame } from '../scene/glass-surface.ts';
import { GLASS_UV_SIZE, glassCenter, glassOutline } from '../scene/windscreen.ts';
import { screenToGlass } from '../tools/glass-hit.ts';
import { fovFor } from './controller.ts';
import { JUMP_TIME } from './jump.ts';
import { CameraRig } from './rig.ts';

const DT = 1 / 60;
const STOP = 10;

/** A round with its rig and the car's height, stepped like the scene does. */
function setup(width = 390, height = 844) {
  const round = new Round({ stop: STOP, dirtiness: 0.6, seed: 1 }, () => ({ coverage: 0, quality: 1, zoneCoverage: 0, restCoverage: 0 }));
  const rig = new CameraRig({ outline: glassOutline(), center: glassCenter() });
  rig.setAspect(width / height);
  const plan = stopPlan(STOP, 1);
  const heights: number[] = [];
  const lifts: number[] = [];
  const step = () => {
    round.step(DT);
    rig.controller.follow(round.stance);
    rig.update(DT);
    const lift = carLift(round.moment, plan);
    rig.apply(1, lift);
    lifts.push(lift);
    heights.push(rig.camera.position.y - rig.controller.sample(1).position.y);
  };
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) step();
  };
  round.start();
  while (round.phase !== 'stopped') step();
  return { round, rig, plan, run, step, heights, lifts, width, height };
}

/** The largest change of the added height from one step to the next. */
const jolt = (heights: number[]) => Math.max(...heights.slice(1).map((h, i) => Math.abs(h - heights[i]!)));

describe('the car on its air jacks', () => {
  it('takes a jump while the car rises without a jolt', () => {
    const { round, run, heights, lifts } = setup();
    round.jump();
    run(1.5);
    expect(round.stance.at).toBe('hood');
    // The hop begins while the car is still going up, and at the landing the view is with it.
    const landing = heights.length - Math.round(1.5 / DT) + Math.round(JUMP_TIME.hood / DT) - 1;
    const hop = heights.findIndex((h) => h > 0.001);
    expect(lifts[hop]).toBeGreaterThan(0.02);
    expect(lifts[hop]).toBeLessThan(LIFT);
    expect(heights[landing]).toBeCloseTo(lifts[landing]!, 6);
    expect(heights.at(-1)).toBeCloseTo(LIFT, 6);
    expect(jolt(heights)).toBeLessThan(0.008);
  });

  it('takes a hop-off while the car goes down without a jolt', () => {
    const { round, run, plan, heights } = setup();
    round.jump();
    run(plan.down.from + 0.1);
    expect(heights.at(-1)!).toBeGreaterThan(0.08);
    round.hopOff();
    run(1);
    expect(round.stance.at).toBe('standing');
    expect(heights.at(-1)).toBe(0);
    expect(jolt(heights)).toBeLessThan(0.008);
  });

  it('leaves a player beside the car where they are', () => {
    const { run, heights } = setup();
    run(3);
    expect(Math.max(...heights.map(Math.abs))).toBe(0);
  });

  it.each([[390, 844], [844, 390], [1280, 800]])('keeps the aim exact at every height at %ix%i', (width, height) => {
    const { round, rig, plan, run } = setup(width, height);
    round.jump();
    run(1.2);
    const frame: GlassFrame = { p: new Vector3(), right: new Vector3(), up: new Vector3(), normal: new Vector3() } as GlassFrame;
    const middle = { x: GLASS_UV_SIZE.u * 500, y: GLASS_UV_SIZE.v * 500 };
    glassFrame(new Matrix4(), middle.x, middle.y, frame);
    const target = frame.p.clone();
    const screen = () => ({ pose: rig.controller.view, width, height, fovY: fovFor(width / height) });
    const hits: { x: number; y: number }[] = [];
    for (const lift of [0, LIFT / 3, LIFT * 0.7, LIFT, carLift(round.moment, plan)]) {
      // The point of the glass where it is drawn: on the raised car, seen by the raised camera.
      rig.apply(1, lift);
      rig.camera.updateMatrixWorld();
      const q = target.clone().setY(target.y + lift).project(rig.camera);
      const at = { x: ((q.x + 1) / 2) * width, y: ((1 - q.y) / 2) * height };
      const hit = screenToGlass(screen(), at);
      // Within the few millimetres between the glass and the sheet the dirt lies on.
      expect(Math.abs(hit!.x - middle.x)).toBeLessThan(5);
      expect(Math.abs(hit!.y - middle.y)).toBeLessThan(5);
      hits.push(hit!);
    }
    for (const hit of hits) {
      expect(hit.x).toBeCloseTo(hits[0]!.x, 6);
      expect(hit.y).toBeCloseTo(hits[0]!.y, 6);
    }
  });
});
