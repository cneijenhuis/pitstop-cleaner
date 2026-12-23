import { fovFor } from './controller.ts';
import { describe, expect, it } from 'vitest';
import { HOOD_BOB, MAX_BOB, STAND_BOB, bobOffset } from './bob.ts';
import { framingDistance, project, spanOf } from './framing.ts';
import { JUMP_DURATION, jumpPose } from './jump.ts';
import { MAX_PITCH, MAX_YAW, applyDrag } from './look.ts';
import { DEG, directionOf } from './math.ts';
import { PressTracker, classifyPress } from './pointer.ts';
import { hoodPoseFor } from './controller.ts';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, CAR_HEIGHT, HOOD_PITCH, hoodPoseAt, standingPose } from './pose.ts';
import { stumbled } from './stumble.ts';
import { glassCenter, glassOutline } from '../scene/windscreen.ts';

describe('standing pose', () => {
  // The car's extents, checked against the built model in `scene/car.test.ts`.
  const sizes = [[390, 844], [844, 390], [1280, 800]] as const;

  it.each(sizes)('has the whole car in the picture at %ix%i', (w, h) => {
    const corners = [-CAR_HALF_WIDTH, CAR_HALF_WIDTH].flatMap((x) =>
      [0, CAR_HEIGHT].flatMap((y) => [-CAR_HALF_LENGTH, CAR_HALF_LENGTH].map((z) => ({ x, y, z }))),
    );
    const span = spanOf({ ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h }, corners);
    expect(span.visible).toBe(true);
  });

  it.each(sizes)('stays half a metre clear of the car’s path at %ix%i, stumbling included', (w, h) => {
    // The car drives straight along z, so only the distance to the side counts.
    for (let i = 0; i <= 20; i++) expect(stumbled(standingPose(w / h), i / 20).position.x - CAR_HALF_WIDTH).toBeGreaterThan(0.5);
  });

  it('stands further back on narrow screens at the same eye height', () => {
    const wide = standingPose(844 / 390);
    const narrow = standingPose(390 / 844);
    expect(narrow.position.y).toBe(wide.position.y);
    expect(narrow.position.z).toBeLessThan(wide.position.z);
    expect(directionOf(narrow.yaw, narrow.pitch).z).toBeGreaterThan(0.8);
  });

  it('stands at eye height facing the car', () => {
    const p = standingPose();
    expect(p.position.y).toBeCloseTo(1.7, 2);
    const d = directionOf(p.yaw, p.pitch);
    expect(d.z).toBeGreaterThan(0.8); // towards the car (+z)
  });
});

describe('look clamping', () => {
  it('stops at 60 degrees sideways however far the drag goes', () => {
    let look = { yaw: 0, pitch: 0 };
    for (let i = 0; i < 100; i++) look = applyDrag(look, 50, 0, 390);
    expect(look.yaw).toBeCloseTo(60 * DEG, 6);
    expect(MAX_YAW).toBeCloseTo(60 * DEG, 6);
    for (let i = 0; i < 100; i++) look = applyDrag(look, -50, 0, 390);
    expect(look.yaw).toBeCloseTo(-60 * DEG, 6);
  });

  it('stops at 25 degrees up and down', () => {
    let look = { yaw: 0, pitch: 0 };
    for (let i = 0; i < 100; i++) look = applyDrag(look, 0, 50, 390); // finger down
    expect(look.pitch).toBeCloseTo(-25 * DEG, 6);
    for (let i = 0; i < 100; i++) look = applyDrag(look, 0, -50, 390);
    expect(look.pitch).toBeCloseTo(25 * DEG, 6);
    expect(MAX_PITCH).toBeCloseTo(25 * DEG, 6);
  });

  it('turns in the drag direction', () => {
    const right = applyDrag({ yaw: 0, pitch: 0 }, 30, 0, 390);
    expect(right.yaw).toBeGreaterThan(0);
  });
});

describe('jump', () => {
  const aspects = [390 / 844, 844 / 390, 1280 / 800];
  const glass = { outline: glassOutline(), center: glassCenter() };
  it('lasts between 0.5 and 0.8 seconds', () => {
    expect(JUMP_DURATION).toBeGreaterThanOrEqual(0.5);
    expect(JUMP_DURATION).toBeLessThanOrEqual(0.8);
  });

  it('starts and ends at the poses and arcs above both', () => {
    for (const aspect of aspects) {
      const from = standingPose(aspect);
      const to = hoodPoseFor(glass, aspect);
      const a = jumpPose(from, to, 0);
      const b = jumpPose(from, to, 1);
      expect(a.position).toEqual(from.position);
      expect(b.position.y).toBeCloseTo(to.position.y, 9);
      let top = -Infinity;
      for (let i = 0; i <= 100; i++) top = Math.max(top, jumpPose(from, to, i / 100).position.y);
      expect(top).toBeGreaterThan(Math.max(from.position.y, to.position.y));
    }
  });

  it('eases the view direction from one pose to the other', () => {
    const from = standingPose();
    const to = hoodPoseAt(glassCenter(), 1);
    const mid = jumpPose(from, to, 0.5);
    expect(mid.pitch).toBeLessThan(from.pitch);
    expect(mid.pitch).toBeGreaterThan(to.pitch);
  });
});

describe('project', () => {
  const view = { position: { x: 0, y: 1, z: 0 }, yaw: 0, pitch: 0, fovY: 60, aspect: 1 };
  it('matches the camera convention: +z ahead, -x on the right, +y up', () => {
    const right = project(view, { x: -1, y: 1, z: 4 });
    const above = project(view, { x: 0, y: 2, z: 4 });
    expect(right?.x).toBeGreaterThan(0);
    expect(above?.y).toBeGreaterThan(0);
    expect(project(view, { x: 0, y: 1, z: -4 })).toBeNull();
  });
  it('puts a point straight ahead at the screen centre', () => {
    const c = project(view, { x: 0, y: 1, z: 5 });
    expect(c?.x).toBeCloseTo(0, 9);
    expect(c?.y).toBeCloseTo(0, 9);
  });
});

describe('hood framing', () => {
  const target = glassCenter();
  const fovY = 60; // landscape value
  function frame(aspect: number, fill: number) {
    const viewAt = (d: number) => {
      const pose = hoodPoseAt(target, d);
      return { position: pose.position, yaw: pose.yaw, pitch: pose.pitch, fovY, aspect };
    };
    const d = framingDistance({ points: glassOutline(), target, viewAt, fill });
    return { d, span: spanOf(viewAt(d), glassOutline()) };
  }

  it('fills at least 85% of the width in portrait with the whole glass visible', () => {
    const { span } = frame(390 / 844, 0.9);
    expect(span.visible).toBe(true);
    expect(span.width).toBeGreaterThanOrEqual(0.85);
  });

  it('fills most of the height in landscape before the view is centred on the glass', () => {
    const { span } = frame(844 / 390, 0.9);
    expect(span.visible).toBe(true);
    // `hoodPoseFor` also centres the glass and reaches 85%: see controller.test.ts.
    expect(span.height).toBeGreaterThanOrEqual(0.8);
  });

  it('moves the camera back for narrower screens', () => {
    expect(frame(390 / 844, 0.9).d).toBeGreaterThan(frame(844 / 390, 0.9).d);
  });

  it('looks down at the glass', () => {
    expect(HOOD_PITCH).toBeLessThan(0);
  });
});

describe('head bob', () => {
  it('never moves more than 1.5 cm', () => {
    for (const amp of [STAND_BOB, HOOD_BOB]) {
      let max = 0;
      for (let t = 0; t < 600; t += 0.037) {
        const o = bobOffset(t, amp);
        max = Math.max(max, Math.hypot(o.x, o.y, o.z));
      }
      expect(max).toBeLessThanOrEqual(MAX_BOB);
      expect(max).toBeGreaterThan(0.002); // it does move
    }
  });

  it('is scaled by its weight', () => {
    const o = bobOffset(1.7, STAND_BOB, 0);
    expect(Math.hypot(o.x, o.y, o.z)).toBe(0);
  });
});

describe('tap versus drag', () => {
  it('treats small quick presses as taps', () => {
    expect(classifyPress(3, 120)).toBe('tap');
  });
  it('treats 10 px or more as a drag', () => {
    expect(classifyPress(10, 120)).toBe('drag');
    expect(classifyPress(9.9, 120)).toBe('tap');
  });
  it('ignores long still presses', () => {
    expect(classifyPress(0, 400)).toBe('none');
  });
  it('only reports movement once the press has become a drag', () => {
    const t = new PressTracker();
    t.begin(100, 100, 0);
    expect(t.move(104, 100)).toBeNull();
    expect(t.move(112, 100)).toBeNull(); // crosses the slop, nothing applied yet
    expect(t.move(120, 100)).toEqual({ dx: 8, dy: 0 });
    expect(t.end(200)).toBe('drag');
  });
  it('a tap never reports movement', () => {
    const t = new PressTracker();
    t.begin(0, 0, 0);
    expect(t.move(2, 1)).toBeNull();
    expect(t.end(100)).toBe('tap');
  });
});
