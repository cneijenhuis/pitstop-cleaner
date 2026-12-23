import { describe, expect, it } from 'vitest';
import { dot, len, sub } from './hand-mesh.ts';
import { FINGERS, REST_POSE, THUMB, mixPose, poseSkeleton } from './hand-skeleton.ts';
import type { HandPose } from './hand-skeleton.ts';
import { GRIP_POSE } from './hand-poses.ts';

const flat: HandPose = {
  fingers: [0, 0, 0, 0].map(() => ({ flex: [0, 0, 0], splay: 0 })) as unknown as HandPose['fingers'],
  thumb: { out: 0, palmar: 0, roll: 0, flex: [0, 0] },
  cup: 0,
};

describe('poseSkeleton', () => {
  it('stretches the fingers along the hand when nothing is bent, with unequal lengths', () => {
    const s = poseSkeleton(flat);
    s.fingers.forEach((c, i) => {
      const spec = FINGERS[i]!;
      expect(c.tip[1]).toBeCloseTo(spec.base[1] + spec.bones[0] + spec.bones[1] + spec.bones[2]);
      expect(c.tip[2]).toBeCloseTo(spec.base[2]);
    });
    const tips = s.fingers.map((c) => c.tip[1]);
    expect(new Set(tips.map(Math.round)).size).toBe(4);
    expect(Math.max(...tips)).toBe(tips[1]);
  });

  it('keeps bone lengths and square frames in any pose', () => {
    const s = poseSkeleton(GRIP_POSE);
    for (const c of [...s.fingers, s.thumb]) {
      c.bones.forEach((f, i) => {
        const end = c.bones[i + 1]?.o ?? c.tip;
        expect(len(sub(end, f.o))).toBeCloseTo(c.lengths[i]!);
        expect(dot(f.x, f.y)).toBeCloseTo(0);
        expect(dot(f.y, f.z)).toBeCloseTo(0);
      });
    }
  });

  it('bends towards the palm, each joint by its own angle', () => {
    const pose = structuredClone(flat);
    pose.fingers[1]!.flex = [0, 90, 0];
    const c = poseSkeleton(pose).fingers[1]!;
    expect(c.bones[1]!.y[2]).toBeCloseTo(-1);
    expect(c.bones[2]!.o[2]).toBeCloseTo(2 - FINGERS[1]!.bones[1]);
    expect(poseSkeleton(pose).fingers[0]!.tip[2]).toBeCloseTo(0);
  });

  it('grows the thumb from near the wrist, not from the knuckles', () => {
    expect(THUMB.base[1]).toBeLessThan(FINGERS[0]!.base[1] / 3);
  });

  it('mixes poses', () => {
    const m = mixPose(flat, REST_POSE, 0.5);
    expect(m.fingers[3]!.splay).toBeCloseTo(REST_POSE.fingers[3]!.splay / 2);
    expect(m.thumb.out).toBeCloseTo(REST_POSE.thumb.out / 2);
  });
});
