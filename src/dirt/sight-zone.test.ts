import { describe, expect, it } from 'vitest';
import { DRIVER_EYE } from '../scene/driver-eye.ts';
import { buildWindscreen, glassPoint, glassUv, isOnVisibleGlass } from '../scene/windscreen.ts';
import { CELL_MM, GLASS_CELLS, GRID_H, GRID_W, cellAt } from './grid.ts';
import { SIGHT_PITCH, createSightZone, driverZone, sightPoint } from './sight-zone.ts';

const zone = driverZone();
const column = (c: number) => (c % GRID_W) + 0.5;

describe('sight zone', () => {
  it('covers 20% to 35% of the glass, also for another eye position', () => {
    for (const dx of [0, -0.05, 0.05, 0.18]) {
      const z = createSightZone({ ...DRIVER_EYE, x: DRIVER_EYE.x + dx });
      const share = GLASS_CELLS.filter((c) => z.inside[c] === 1).length / GLASS_CELLS.length;
      expect(share).toBeGreaterThanOrEqual(0.2);
      expect(share).toBeLessThanOrEqual(0.35);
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
  });

  it('weighs cells 2 inside, fading to 1 over 3 cm outside', () => {
    let between = 0;
    for (const c of GLASS_CELLS) {
      const w = zone.weight[c]!;
      expect(w).toBeGreaterThanOrEqual(1);
      expect(w).toBeLessThanOrEqual(2);
      if (zone.inside[c]) expect(w).toBe(2);
      else if (w > 1) between++;
    }
    const inside = GLASS_CELLS.filter((c) => zone.inside[c] === 1).length;
    expect(between).toBeGreaterThan(inside * 0.1);
    expect(between).toBeLessThan(inside * 0.5);
  });
});
