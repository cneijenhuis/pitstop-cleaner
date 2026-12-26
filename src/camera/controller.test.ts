import { carShape } from '../cars/current.ts';
import { describe, expect, it } from 'vitest';
import { CameraController, fovFor, hoodPoseFor } from './controller.ts';
import { project, spanOf } from './framing.ts';
import { JUMP_TIME } from './jump.ts';
import { MAX_YAW } from './look.ts';
import { DEG, directionOf } from './math.ts';
import { standingPose } from './pose.ts';
import { stopPlan } from '../round/stop-plan.ts';
import { carPlace, newPlace } from '../scene/drive.ts';
import { hoodSection } from '../scene/hood.ts';
import { topAt } from '../scene/loft.ts';
import { glassCenter, glassOutline } from '../scene/windscreen.ts';
import { TRACK } from '../sides.ts';

const glass = { outline: glassOutline(), center: glassCenter() };
const STEP = 1 / 60;

/** Where each controller's player is headed, as the round would say it step by step. */
const jumps = new WeakMap<CameraController, { to: 'hood' | 'standing'; t: number }>();

function run(c: CameraController, seconds: number): void {
  for (let t = 0; t < seconds; t += STEP) {
    const jump = jumps.get(c);
    if (jump) {
      jump.t += STEP;
      if (jump.t < JUMP_TIME[jump.to]) c.follow({ at: 'jumping', to: jump.to, progress: jump.t / JUMP_TIME[jump.to] });
      else {
        jumps.delete(c);
        c.follow(jump.to === 'hood' ? { at: 'hood' } : { at: 'standing', stumble: null });
      }
    }
    c.update(STEP);
  }
}

function leap(c: CameraController, to: 'hood' | 'standing' = 'hood'): void {
  jumps.set(c, { to, t: 0 });
  c.follow({ at: 'jumping', to, progress: 0 });
}

describe('hoodPoseFor', () => {
  it('frames the whole glass at both phone aspects', () => {
    for (const aspect of [390 / 844, 844 / 390, 1280 / 800]) {
      const pose = hoodPoseFor(glass, aspect);
      const span = spanOf({ ...pose, fovY: fovFor(aspect), aspect }, glass.outline);
      expect(span.visible).toBe(true);
      expect(Math.max(span.width, span.height)).toBeGreaterThanOrEqual(0.85);
      if (aspect < 1) expect(span.width).toBeGreaterThanOrEqual(0.85);
      if (aspect > 2) expect(span.height).toBeGreaterThanOrEqual(0.85);
    }
  });
});

describe('fovFor', () => {
  it('is 60 degrees vertical in landscape and square', () => {
    expect(fovFor(844 / 390)).toBe(60);
    expect(fovFor(1)).toBe(60);
  });
  it('gives a 50 degree horizontal FOV in portrait', () => {
    for (const a of [390 / 844, 393 / 659]) {
      const v = fovFor(a);
      const h = (2 * Math.atan(Math.tan((v * DEG) / 2) * a)) / DEG;
      expect(h).toBeCloseTo(50, 6);
    }
  });
  it('never goes below 60 vertical', () => {
    expect(fovFor(0.95)).toBeGreaterThanOrEqual(60);
  });
});

describe('hood position', () => {
  it('is an arm length from the glass in portrait', () => {
    for (const a of [390 / 844, 393 / 659]) {
      const p = hoodPoseFor(glass, a).position;
      const d = Math.hypot(p.x - glass.center.x, p.y - glass.center.y, p.z - glass.center.z);
      expect(d).toBeGreaterThan(0.6);
      // A glass one kneels at is wider, and seen from further off.
      // The GT3 is taller and its glass a quarter wider: all of it is in an upright picture only from further back.
      expect(d).toBeLessThan(carShape().cleanerPose === 'kneel' ? 1.6 : 1);
    }
  });

  it('stays well above the hood, in front of the glass, at a crouching eye height', () => {
    for (const a of [390 / 844, 844 / 390, 1280 / 800]) {
      const p = hoodPoseFor(glass, a).position;
      expect(p.y - topAt(hoodSection(p.z), p.x)).toBeGreaterThan(0.45);
      expect(p.z).toBeLessThan(Math.min(...glass.outline.map((q) => q.z)));
      expect(p.y).toBeLessThan(carShape().cleanerPose === 'kneel' ? 2.15 : 1.45);
    }
  });
});

describe('CameraController', () => {
  it('starts standing at eye height', () => {
    const c = new CameraController(glass);
    expect(c.currentPhase).toBe('standing');
    expect(c.sample(1).position.y).toBeCloseTo(1.7, 1);
  });

  it('jumps onto the hood within 1.1 s and back', () => {
    const c = new CameraController(glass);
    c.setAspect(390 / 844);
    leap(c);
    expect(c.currentPhase).toBe('jumping');
    run(c, 1.11);
    expect(c.currentPhase).toBe('hood');
    leap(c, 'standing');
    run(c, 0.91);
    expect(c.currentPhase).toBe('standing');
  });

  it('does not pop when the screen rotates mid-jump', () => {
    for (const [a0, a1] of [[390 / 844, 844 / 390], [844 / 390, 390 / 844]] as const) {
      const c = new CameraController(glass);
      c.setAspect(a0);
      leap(c);
      run(c, 0.3);
      let last = c.sample(1).position;
      let maxStep = 0;
      for (let i = 0; i < 80; i++) {
        if (i === 5) c.setAspect(a1);
        run(c, STEP / 2);
        const p = c.sample(1).position;
        // The resize itself re-targets the arc (a one-off shift); every other step, landing included, stays smooth.
        if (i !== 5) maxStep = Math.max(maxStep, Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z));
        last = p;
      }
      expect(c.currentPhase).toBe('hood');
      expect(maxStep).toBeLessThan(0.2);
    }
  });

  it('trips forward and down in a stumble and comes back, without rolling or turning', () => {
    const c = new CameraController(glass);
    const rest = standingPose();
    c.update(STEP);
    let low = 1.7;
    let forward = 0;
    const ahead = directionOf(rest.yaw, 0);
    for (let i = 0; i <= 60; i++) {
      c.follow({ at: 'standing', stumble: i < 60 ? i / 60 : null });
      c.update(STEP);
      const { position, yaw } = c.view;
      expect(yaw).toBe(rest.yaw);
      low = Math.min(low, position.y);
      forward = Math.max(forward, (position.x - rest.position.x) * ahead.x + (position.z - rest.position.z) * ahead.z);
    }
    expect(rest.position.y - low).toBeGreaterThan(0.15);
    expect(rest.position.y - low).toBeLessThan(0.3);
    expect(forward).toBeGreaterThan(0.25);
    expect(ahead.x * TRACK).toBeGreaterThan(0.2); // towards the car
    expect(c.view.position.y).toBeCloseTo(rest.position.y, 1);
    expect(c.view.pitch).toBeCloseTo(rest.pitch, 6);
  });

  it('turns the view when dragged while standing, up to 60 degrees', () => {
    const c = new CameraController(glass);
    const rest = standingPose();
    for (let i = 0; i < 50; i++) c.drag(40, 0, 390);
    c.update(STEP);
    expect(c.sample(1).yaw - rest.yaw).toBeCloseTo(MAX_YAW, 2);
    expect(MAX_YAW).toBeCloseTo(60 * DEG, 6);
  });

  it('does not turn the view on the hood', () => {
    const c = new CameraController(glass);
    leap(c);
    run(c, 1.2);
    const before = c.sample(1);
    c.drag(200, 100, 390);
    run(c, 0.1);
    const after = c.sample(1);
    expect(after.yaw).toBe(before.yaw);
    expect(after.pitch).toBe(before.pitch);
  });

  it('returns to the resting direction after a jump back', () => {
    const c = new CameraController(glass);
    c.drag(150, 0, 390);
    leap(c);
    run(c, 1.2);
    leap(c, 'standing');
    run(c, 1);
    expect(c.sample(1).yaw).toBeCloseTo(standingPose().yaw, 6);
  });

  it('stays within 1.5 cm of the hood pose over 5 seconds', () => {
    const c = new CameraController(glass);
    c.setAspect(844 / 390);
    leap(c);
    run(c, 1.2);
    const base = hoodPoseFor(glass, 844 / 390).position;
    let max = 0;
    let moved = 0;
    for (let t = 0; t < 5; t += STEP) {
      c.update(STEP);
      const p = c.sample(1).position;
      const d = Math.hypot(p.x - base.x, p.y - base.y, p.z - base.z);
      max = Math.max(max, d);
      moved = Math.max(moved, d);
    }
    expect(max).toBeLessThanOrEqual(0.015);
    expect(moved).toBeGreaterThan(0.001);
  });
});

describe('the arriving car', () => {
  /** The view through an arrival: yaw per step, with what the player does meanwhile. */
  function arrival(aspect: number, during: (c: CameraController, step: number) => void = () => {}) {
    const c = new CameraController(glass);
    c.setAspect(aspect);
    const rest = c.view.yaw;
    const yaws: number[] = [];
    for (let i = 1; i <= 240; i++) {
      const t = i / 60;
      during(c, i);
      c.watch('arriving', t, carPlace({ phase: 'arriving', t: i === 240 ? 4 : t, stop: 30 }, stopPlan(30), newPlace()));
      c.follow({ at: 'standing', stumble: null });
      c.update(STEP);
      yaws.push(c.view.yaw - rest);
    }
    return { c, rest, yaws };
  }

  it('is followed by an upright view, softly, which is back at rest when the car stands', () => {
    const { yaws } = arrival(390 / 844);
    const far = Math.max(...yaws.map(Math.abs));
    expect(far).toBeGreaterThan(8 * DEG);
    expect(far).toBeLessThan(25 * DEG);
    yaws.forEach((yaw, i) => expect(Math.abs(yaw - (yaws[i - 1] ?? 0))).toBeLessThan(1 * DEG));
    expect(Math.abs(yaws[0]!)).toBeLessThan(0.2 * DEG);
    expect(yaws[239]).toBe(0);
  });

  it('is in the picture all the way in on an upright phone', () => {
    const { rest, yaws } = arrival(390 / 844);
    const { position, pitch } = standingPose(390 / 844);
    yaws.forEach((turn, i) => {
      const { x, z } = carPlace({ phase: 'arriving', t: (i + 1) / 60, stop: 30 }, stopPlan(30), newPlace());
      const q = project({ position, yaw: rest + turn, pitch, fovY: fovFor(390 / 844), aspect: 390 / 844 }, { x, y: 0.6, z });
      expect(Math.abs(q!.x), `at ${(i + 1) / 60}`).toBeLessThan(0.9);
    });
  });

  it.each([390 / 844, 844 / 390])('is looked after when it turns out, smoothly, and the view starts afresh for the next stop (aspect %f)', (aspect) => {
    const c = new CameraController(glass);
    c.setAspect(aspect);
    const rest = c.view.yaw;
    let [last, seen] = [rest, 0];
    for (let i = 0; i <= 180; i++) {
      const place = carPlace({ phase: 'leaving', t: i / 60, stop: 30 }, stopPlan(30), newPlace());
      c.watch('leaving', i / 60, place);
      c.follow({ at: 'standing', stumble: null });
      c.update(STEP);
      expect(Math.abs(c.view.yaw - last)).toBeLessThan(2.2 * DEG);
      last = c.view.yaw;
      const q = project({ ...c.view, fovY: fovFor(aspect), aspect }, { x: place.x, y: 0.6, z: place.z });
      if (q && Math.abs(q.x) < 0.95 && place.z < -6) seen++;
    }
    expect(seen / 60).toBeGreaterThan(0.9);
    c.watch('over', 1, { x: 0, z: 0 });
    c.update(STEP);
    expect(c.view.yaw).toBeCloseTo(last, 9);
    c.watch('ready', 0, { x: 0, z: 0 });
    c.update(STEP);
    expect(c.view.yaw).toBeCloseTo(rest, 9);
  });

  /** The view while the car leaves, step by step, with what happens meanwhile. */
  function departure(aspect: number, before: (c: CameraController) => void = () => {}, during: (c: CameraController, step: number) => void = () => {}) {
    const c = new CameraController(glass);
    c.setAspect(aspect);
    const rest = c.view.yaw;
    before(c);
    const yaws: number[] = [];
    const seen: boolean[] = [];
    for (let i = 0; i <= 180; i++) {
      during(c, i);
      const place = carPlace({ phase: 'leaving', t: i / 60, stop: 30 }, stopPlan(30), newPlace());
      c.watch('leaving', i / 60, place);
      c.follow({ at: 'standing', stumble: null });
      c.update(STEP);
      yaws.push(c.view.yaw - rest);
      // Its nose, its middle or its tail.
      seen.push([-2.3, 0, 2.3].some((along) => {
        const q = project({ ...c.view, fovY: fovFor(aspect), aspect }, { x: place.x - Math.sin(place.yaw) * along, y: 0.6, z: place.z + Math.cos(place.yaw) * along });
        return !!q && Math.abs(q.x) < 1 && Math.abs(q.y) < 1;
      }));
    }
    return { c, yaws, seen };
  }

  it.each([[390 / 844, 138], [844 / 390, 118]])('turns after it at an even speed, soft at both ends (aspect %f)', (aspect, degrees) => {
    const { yaws } = departure(aspect);
    const speed = (i: number) => (yaws[i + 1]! - yaws[i]!) * 60;
    const even = (degrees * DEG) / (0.75 * 2.4);
    for (const i of [40, 72, 104]) expect(speed(i)).toBeCloseTo(even, 2);
    expect(speed(1)).toBeLessThan(0.1 * even);
    expect(speed(141)).toBeLessThan(0.1 * even);
    expect(yaws[144]).toBeCloseTo(degrees * DEG, 6);
    expect(yaws[180]).toBeCloseTo(degrees * DEG, 6);
  });

  it.each([390 / 844, 844 / 390])('lets go of the player\'s own look, and has the car in view from any (aspect %f)', (aspect) => {
    for (const way of [-1, 1]) {
      const { c, seen, yaws } = departure(aspect, (c) => {
        c.drag(way * 2000, way * 2000, 390);
        c.follow({ at: 'standing', stumble: null });
        c.update(STEP);
      });
      seen.forEach((in_, i) => i >= 60 && expect(in_, `${way} at ${i}`).toBe(true));
      expect(yaws[180]).toBeCloseTo(departure(aspect).yaws[180]!, 3);
      expect(c.view.pitch).toBeCloseTo(standingPose(aspect).pitch, 3);
    }
  });

  it('leaves the view to the player from his first drag on', () => {
    const { c, yaws } = departure(390 / 844, undefined, (c, i) => i === 60 && c.drag(40, 0, 390));
    const turned = yaws[60]!;
    expect(turned - departure(390 / 844).yaws[59]!).not.toBeCloseTo(0, 2);
    yaws.forEach((yaw, i) => i >= 60 && expect(yaw).toBeCloseTo(turned, 9));
    c.watch('over', 1, { x: 0, z: 0 });
    c.update(STEP);
    expect(c.view.yaw - standingPose(390 / 844).yaw).toBeCloseTo(turned, 9);
    // The next car is followed again.
    c.reset();
    c.watch('leaving', 2.4, { x: 0, z: -20 });
    c.update(STEP);
    expect(c.view.yaw - standingPose(390 / 844).yaw).toBeCloseTo(138 * DEG, 6);
  });

  it('turns not at all with reduced motion, also when that is chosen on the way', () => {
    const calm = departure(390 / 844, (c) => (c.calm = true));
    expect(calm.yaws.every((yaw) => yaw === 0)).toBe(true);
    const half = departure(390 / 844, undefined, (c, i) => i === 70 && (c.calm = true));
    expect(half.yaws[69]).toBeGreaterThan(20 * DEG);
    half.yaws.forEach((yaw, i) => i >= 70 && expect(yaw).toBe(half.yaws[69]));
  });

  it('does not turn a wide view', () => {
    expect(arrival(844 / 390).yaws.every((yaw) => yaw === 0)).toBe(true);
  });

  it('leaves the turn of the player on top', () => {
    const { yaws } = arrival(390 / 844, (c, i) => i === 60 && c.drag(40, 0, 390));
    const plain = arrival(390 / 844).yaws;
    const turned = yaws[239]!;
    expect(Math.abs(turned)).toBeGreaterThan(1 * DEG);
    yaws.forEach((yaw, i) => i >= 60 && expect(yaw - plain[i]!).toBeCloseTo(turned, 6));
  });

  it('lets a jump at the moment the car stands land on the exact hood pose', () => {
    const { c, rest } = arrival(390 / 844);
    c.watch('stopped', 0, { x: 0, z: 0 });
    leap(c);
    c.update(STEP);
    expect(c.view.yaw).toBeCloseTo(rest, 6);
    run(c, JUMP_TIME.hood + 0.05);
    expect(c.currentPhase).toBe('hood');
    expect(c.view.yaw).toBe(0);
  });

  it('keeps turning evenly through a stumble', () => {
    const c = new CameraController(glass);
    c.setAspect(390 / 844);
    let last = c.view.yaw;
    for (let i = 1; i <= 300; i++) {
      c.watch(i < 240 ? 'arriving' : 'stopped', i / 60, carPlace({ phase: 'arriving', t: Math.min(4, i / 60), stop: 30 }, stopPlan(30), newPlace()));
      c.follow({ at: 'standing', stumble: i > 100 && i < 160 ? (i - 100) / 60 : null });
      c.update(STEP);
      expect(Math.abs(c.view.yaw - last)).toBeLessThan(1 * DEG);
      last = c.view.yaw;
    }
    expect(last).toBeCloseTo(standingPose(390 / 844).yaw, 9);
  });
});
