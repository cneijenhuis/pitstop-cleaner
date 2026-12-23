import { describe, expect, it } from 'vitest';
import { CameraController, fovFor } from '../camera/controller.ts';
import { project } from '../camera/framing.ts';
import { GLASS_LIFT, glassCenter, glassOutline, glassPoint } from '../scene/windscreen.ts';
import { HOP_OFF, MIN_TARGET, toolButtons } from './hud-layout.ts';
import type { Rect } from './hud-layout.ts';

const SIZES = [[390, 844], [844, 390], [1280, 800]] as const;

/** The outline of the glass on screen in the hood pose. */
function outline(width: number, height: number) {
  const controller = new CameraController({ outline: glassOutline(), center: glassCenter() });
  controller.setAspect(width / height);
  controller.follow({ at: 'hood' });
  for (let i = 0; i < 60; i++) controller.update(1 / 60);
  const view = { ...controller.view, fovY: fovFor(width / height), aspect: width / height };
  const n = 200;
  return [0, 1, 2, 3].flatMap((side) =>
    Array.from({ length: n }, (_, i) => {
      const k = i / n;
      const [s, t] = [[k, 0], [1, k], [1 - k, 1], [0, 1 - k]][side] as [number, number];
      const q = project(view, glassPoint(s, t, GLASS_LIFT))!;
      return { x: ((q.x + 1) / 2) * width, y: ((1 - q.y) / 2) * height };
    }),
  );
}

const inside = (p: { x: number; y: number }, r: Rect) =>
  p.x >= r.left && p.x <= r.left + r.width && p.y >= r.top && p.y <= r.top + r.height;

describe('hud layout', () => {
  it('puts a hop-off button of at least 44 px beside or above the glass', () => {
    expect(Math.min(HOP_OFF.width, HOP_OFF.height)).toBeGreaterThanOrEqual(MIN_TARGET);
    for (const [width, height] of SIZES) {
      const rect = { left: width - HOP_OFF.margin - HOP_OFF.width, top: HOP_OFF.margin, width: HOP_OFF.width, height: HOP_OFF.height };
      const glass = outline(width, height);
      expect(glass.some((p) => inside(p, rect))).toBe(false);
      // No corner of the button lies within the glass either.
      for (const corner of [{ x: rect.left, y: rect.top + rect.height }, { x: rect.left + rect.width, y: rect.top + rect.height }]) {
        const crossings = glass.filter((a, i) => {
          const b = glass[(i + 1) % glass.length]!;
          return a.y > corner.y !== b.y > corner.y && corner.x < ((b.x - a.x) * (corner.y - a.y)) / (b.y - a.y) + a.x;
        }).length;
        expect(crossings % 2).toBe(0);
      }
    }
  });

  it('puts the tool buttons over the hands: at least 44 px, on screen, apart, clear of the middle', () => {
    for (const [width, height] of SIZES) for (const active of ['spray', 'cloth'] as const) {
      const { bottle, cloth } = toolButtons(width, height, fovFor(width / height), active);
      for (const r of [bottle, cloth]) {
        expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(MIN_TARGET);
        expect(r.left).toBeGreaterThanOrEqual(0);
        expect(r.left + r.width).toBeLessThanOrEqual(width);
        expect(r.top + r.height).toBeLessThanOrEqual(height);
        expect(r.top).toBeGreaterThan(height / 2);
      }
      expect(bottle.left + bottle.width).toBeLessThan(width / 2);
      expect(cloth.left).toBeGreaterThan(width / 2);
    }
  });
});
