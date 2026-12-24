import { fovFor } from './controller.ts';
import { describe, expect, it } from 'vitest';
import { HOOD_BOB, MAX_BOB, STAND_BOB, bobOffset } from './bob.ts';
import { framingDistance, project, spanOf } from './framing.ts';
import { JUMP_DURATION, jumpPose } from './jump.ts';
import { MAX_PITCH, MAX_YAW, applyDrag } from './look.ts';
import { DEG, directionOf } from './math.ts';
import { PressTracker, classifyPress } from './pointer.ts';
import { hoodPoseFor } from './controller.ts';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH, HOOD_PITCH, hoodPoseAt, standingPose } from './pose.ts';
import { stumbled } from './stumble.ts';
import { ARRIVE_TIME, LEAVE_TIME } from '../round/phase.ts';
import { stopPlan } from '../round/stop-plan.ts';
import { carPlace, newPlace } from '../scene/drive.ts';
import { GARAGE } from '../sides.ts';
import { glassCenter, glassOutline } from '../scene/windscreen.ts';

describe('standing pose', () => {
  const sizes = [[390, 844], [844, 390], [1280, 800]] as const;
  /** The front tyre on the side of the garages: its outer face, front and top. */
  const tyre = { x: GARAGE * 0.92, y: 0.34, z: -1.375 };

  it.each(sizes)('has the front tyre, the windscreen, the way onto the hood and the board before it in the picture at %ix%i', (w, h) => {
    const view = { ...standingPose(w / h), fovY: fovFor(w / h), aspect: w / h };
    const points = [
      ...[-0.34, 0.34].flatMap((d) => [{ ...tyre, z: tyre.z + d }, { ...tyre, y: 0.34 + d }]),
      ...glassOutline(),
      ...[-0.3, 0, 0.3].map((x) => ({ x, y: 0.7, z: -1.7 })),
      { x: 0.4, y: 1, z: -2.8 },
    ];
    expect(spanOf(view, points).visible).toBe(true);
  });

  it.each(sizes)('stands within 2.5 m of the front tyre on the side of the garages at %ix%i', (w, h) => {
    const { x, z } = standingPose(w / h).position;
    expect(x * GARAGE).toBeGreaterThan(CAR_HALF_WIDTH);
    expect(Math.hypot(x - tyre.x, z - (tyre.z - 0.34))).toBeLessThan(2.5);
  });

  it.each(sizes)('stays half a metre clear of the car on its way in and out at %ix%i, stumbling included', (w, h) => {
    const plan = stopPlan(30);
    const place = newPlace();
    for (const [phase, end] of [['arriving', ARRIVE_TIME], ['leaving', LEAVE_TIME]] as const) {
      for (let t = 0; t <= end; t += 0.02) {
        const { x, z, yaw } = carPlace({ phase, t, stop: 30 }, plan, place);
        for (let i = 0; i <= 10; i++) {
          const p = stumbled(standingPose(w / h), i / 10).position;
          const [dx, dz] = [p.x - x, p.z - z];
          const [across, along] = [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)];
          const far = Math.hypot(Math.max(0, Math.abs(across) - CAR_HALF_WIDTH), Math.max(0, Math.abs(along) - CAR_HALF_LENGTH));
          expect(far, `${phase} ${t.toFixed(2)}`).toBeGreaterThan(0.5);
        }
      }
    }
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
  it('treats small presses as taps, however long they last', () => {
    expect(classifyPress(3)).toBe('tap');
  });
  it('treats 10 px or more as a drag', () => {
    expect(classifyPress(10)).toBe('drag');
    expect(classifyPress(9.9)).toBe('tap');
  });
  it('only reports movement once the press has become a drag', () => {
    const t = new PressTracker();
    t.begin(100, 100);
    expect(t.move(104, 100)).toBeNull();
    expect(t.move(112, 100)).toBeNull(); // crosses the slop, nothing applied yet
    expect(t.move(120, 100)).toEqual({ dx: 8, dy: 0 });
    expect(t.end()).toBe('drag');
  });
  it('a tap never reports movement', () => {
    const t = new PressTracker();
    t.begin(0, 0);
    expect(t.move(2, 1)).toBeNull();
    expect(t.end()).toBe('tap');
  });
});
