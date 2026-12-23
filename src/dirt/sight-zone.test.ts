import { describe, expect, it } from 'vitest';
import { DRIVER_EYE } from '../scene/driver-eye.ts';
import { buildWindscreen, glassPoint, glassUv, isOnVisibleGlass } from '../scene/windscreen.ts';
import { CELL_MM, GLASS_CELLS, GLASS_MASK, GRID_H, GRID_W, cellAt } from './grid.ts';
import { SIGHT_PITCH, createSightZone, driverZone, sightPoint } from './sight-zone.ts';

const zone = driverZone();
const column = (c: number) => (c % GRID_W) + 0.5;

describe('sight zone', () => {
  const shareOf = (cells: Uint8Array) => GLASS_CELLS.filter((c) => cells[c] === 1).length / GLASS_CELLS.length;

  it('covers 20% to 30% of the glass directly and 50% to 65% with the wider zone, also for another eye position', () => {
    for (const dx of [0, -0.05, 0.05, 0.18]) {
      const z = createSightZone({ ...DRIVER_EYE, x: DRIVER_EYE.x + dx });
      expect(shareOf(z.inside)).toBeGreaterThanOrEqual(0.2);
      expect(shareOf(z.inside)).toBeLessThanOrEqual(0.3);
      expect(shareOf(z.wide)).toBeGreaterThanOrEqual(0.5);
      expect(shareOf(z.wide)).toBeLessThanOrEqual(0.65);
      // Nested.
      expect(GLASS_CELLS.every((c) => z.inside[c] === 0 || z.wide[c] === 1)).toBe(true);
    }
  });

  it('has a wider zone that lies sideways, towards the middle of the car', () => {
    expect(zone.wideU).toBeLessThan(zone.u);
    expect(zone.wideU).toBeGreaterThanOrEqual(0.5);
    const [us, vs] = [zone.outline.map((p) => p[0]), zone.outline.map((p) => p[1])];
    const across = (Math.max(...us) - Math.min(...us)) * GRID_W * CELL_MM.u;
    const up = (Math.max(...vs) - Math.min(...vs)) * GRID_H * CELL_MM.v;
    expect(across).toBeGreaterThan(1.6 * up);
    for (const [u, v] of zone.outline) expect(isOnVisibleGlass(u, v)).toBe(true);
  });

  it("leaves the passenger's side and the strips at roof and base out of both zones", () => {
    for (const c of GLASS_CELLS) {
      const i = c % GRID_W;
      // The driver sits on the right of the picture: the passenger on the left.
      const passenger = i + 0.5 < 0.18 * GRID_W;
      // Within 10 mm of the roof or the base.
      const strip = [-2, 2].some((rows) => GLASS_MASK[c + rows * GRID_W] !== 1);
      if (passenger || strip) expect([zone.inside[c], zone.wide[c]]).toEqual([0, 0]);
      if (passenger && column(c) < 0.14 * GRID_W) expect(zone.weight[c]).toBe(1);
    }
  });

  it('lies fully on the visible glass', () => {
    const [width, height] = [GRID_W * CELL_MM.u, GRID_H * CELL_MM.v];
    for (let k = 0; k < 360; k++) {
      const a = (k * Math.PI) / 180;
      const x = zone.u * width + zone.radiusU * Math.cos(a);
      const y = zone.v * height + zone.radiusV * Math.sin(a);
      // The centre is rounded to whole millimetres.
      expect(isOnVisibleGlass(x / width, y / height)).toBe(true);
    }
  });

  it('contains the point where the driver looks straight ahead through the glass', () => {
    const level = sightPoint(DRIVER_EYE, 0);
    expect(level.point.y).toBeCloseTo(DRIVER_EYE.y, 9);
    const cell = cellAt(level.u * GRID_W * CELL_MM.u, level.v * GRID_H * CELL_MM.v);
    expect(zone.inside[cell]).toBe(1);
  });

  it('is centred where a line 10 degrees up from the eyes leaves through the glass', () => {
    expect(SIGHT_PITCH).toBeCloseTo((10 * Math.PI) / 180, 12);
    const { point } = zone;
    expect(point.x).toBeCloseTo(DRIVER_EYE.x, 9);
    expect(Math.atan2(point.y - DRIVER_EYE.y, DRIVER_EYE.z - point.z)).toBeCloseTo(SIGHT_PITCH, 9);
    // On the driver's side, which is the right of the screen (u above the middle).
    expect(zone.u).toBeGreaterThan(0.5);
  });

  it('maps points of the glass to the UV the mesh has there', () => {
    const data = buildWindscreen();
    for (const [s, t] of [[0.75, 0.5], [0.6, 0.75], [0.3, 0.25]] as const) {
      const p = glassPoint(s, t);
      // An eye placed so that its line of sight passes through the glass point.
      const d = 0.3;
      const found = sightPoint({ x: p.x, y: p.y - d * Math.sin(SIGHT_PITCH), z: p.z + d * Math.cos(SIGHT_PITCH) });
      const [u, v] = glassUv(s, t);
      // Within 3 mm: the mesh is flat between its vertices.
      expect(Math.abs(found.u - u)).toBeLessThan(0.0035);
      expect(Math.abs(found.v - v)).toBeLessThan(0.006);
    }
    expect(data.indices.length).toBeGreaterThan(0);
  });

  it('follows the driver sideways', () => {
    const left = createSightZone({ ...DRIVER_EYE, x: DRIVER_EYE.x - 0.05 });
    const right = createSightZone({ ...DRIVER_EYE, x: DRIVER_EYE.x + 0.05 });
    expect(left.point.x - zone.point.x).toBeCloseTo(-0.05, 3);
    expect(right.point.x - zone.point.x).toBeCloseTo(0.05, 3);
    // Towards -x is towards larger u, by about 5 cm of the 878 mm.
    expect(left.u - zone.u).toBeGreaterThan(0.04);
    expect(zone.u - right.u).toBeGreaterThan(0.04);
    const mean = (w: Uint8Array) => {
      const cells = GLASS_CELLS.filter((c) => w[c] === 1);
      return cells.reduce((s, c) => s + column(c), 0) / cells.length;
    };
    expect(mean(left.inside)).toBeGreaterThan(mean(zone.inside) + 3);
    expect(mean(right.inside)).toBeLessThan(mean(zone.inside) - 3);
    // The wider zone goes with it, only less far.
    expect(left.wideU).toBeGreaterThan(zone.wideU);
    expect(right.wideU).toBeLessThan(zone.wideU);
    expect(mean(left.wide)).toBeGreaterThan(mean(zone.wide));
    expect(mean(right.wide)).toBeLessThan(mean(zone.wide));
  });

  it('weighs cells 3 straight ahead, 2 in the wider zone and 1 outside, fading between', () => {
    let [between, outer] = [0, 0];
    for (const c of GLASS_CELLS) {
      const w = zone.weight[c]!;
      expect(w).toBeGreaterThanOrEqual(1);
      expect(w).toBeLessThanOrEqual(3);
      if (zone.inside[c]) expect(w).toBe(3);
      else if (zone.wide[c]) expect(w).toBeGreaterThanOrEqual(2);
      if (w !== 1 && w !== 2 && w !== 3) between++;
      if (w === 1) outer++;
    }
    expect(between).toBeGreaterThan(GLASS_CELLS.length * 0.05);
    expect(outer).toBeGreaterThan(GLASS_CELLS.length * 0.2);
    // No step from one cell to the next.
    for (const c of GLASS_CELLS) {
      for (const n of [c + 1, c + GRID_W]) if (GLASS_MASK[n] === 1) expect(Math.abs(zone.weight[n]! - zone.weight[c]!)).toBeLessThan(0.6);
    }
  });
});
