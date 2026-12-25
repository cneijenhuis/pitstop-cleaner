import { describe, expect, it } from 'vitest';
import { courseOf } from '../race/course.ts';
import { isSunny } from './daylight.ts';
import { DUSK, duskLighting, lightAt, lightingFor, towardsSun } from './time-of-day.ts';

describe('lightingFor', () => {
  it('is deterministic', () => {
    expect(lightingFor(DUSK)).toEqual(lightingFor(DUSK));
    expect(lightingFor(7.3)).toEqual(lightingFor(7.3));
  });

  it('makes the floodlights stronger than the sun at dusk', () => {
    const p = duskLighting();
    expect(p.time).toBe(DUSK);
    expect(p.floodStrength).toBeGreaterThan(p.sunIntensity);
  });

  it('keeps the sun direction normalised and low at dusk', () => {
    const [x, y, z] = duskLighting().sunDirection;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 6);
    expect(y).toBeLessThan(0.2);
  });

  it('wraps hours and stays continuous across the day boundary', () => {
    expect(lightingFor(25).skyTop).toBe(lightingFor(1).skyTop);
    const a = lightingFor(23.999);
    const b = lightingFor(0);
    expect(Math.abs(a.floodStrength - b.floodStrength)).toBeLessThan(0.01);
  });

  it('returns plain data only', () => {
    expect(JSON.parse(JSON.stringify(duskLighting()))).toEqual(duskLighting());
  });
});

describe('a track with lights of its own', () => {
  it('has them at their hours, and that of every track at all others', () => {
    const own = [{ ...lightingFor(18), time: 14.5, exposure: 0.5 }];
    expect(lightAt(14.5, own)).toEqual(own[0]);
    expect(lightAt(14.5, own)).not.toBe(own[0]);
    for (const hours of [DUSK, 18, 14.4]) expect(lightAt(hours, own)).toEqual(lightingFor(hours));
    expect(lightAt(14.5)).toEqual(lightingFor(14.5));
  });
});

describe('the hours of a race', () => {
  const [afternoon, dusk, night, dawn, noon] = courseOf('lons').stops.map((stop) => lightingFor(stop.time));

  it('has the sun where it stands at that place in June', () => {
    const near = (hours: number, height: number, compass: number) => {
      const [x, y, z] = lightingFor(hours).sunDirection;
      expect((Math.asin(y) * 180) / Math.PI).toBeCloseTo(height, 0);
      // North is -z, where the cars drive to; east is +x, where the garages are.
      expect(((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360).toBeCloseTo(compass, 0);
    };
    near(18, 37, 265);
    near(21.75, 1, 304);
    near(1.5, -18, 353);
    near(6 + 1 / 3, 2, 56);
    near(12.5, 60, 136);
    expect(towardsSun(0, 90).map((v) => Math.round(v) + 0)).toEqual([1, 0, 0]);
  });

  it('lets the sun throw the shadows by day and the lamps otherwise', () => {
    expect([afternoon, dusk, night, dawn, noon, duskLighting()].map((p) => isSunny(p!))).toEqual([true, false, false, false, true, false]);
  });

  it('has the box in the shade of the garages at dawn, and in the sun by day', () => {
    /** How high the light passes over the edge of the garages, 4.9 m beside the car. */
    const passes = ([x, y]: readonly number[]) => (x! > 0 ? (4.9 / x!) * y! : Infinity);
    expect(passes(dawn!.sunDirection)).toBeLessThan(dawn!.paint.shade);
    for (const p of [afternoon!, noon!]) expect(passes(p.sunDirection)).toBeGreaterThan(p.paint.shade);
  });

  it('has lamps, windows and headlights on when it is dark, and sparks in the stands', () => {
    for (const dark of [dusk!, night!]) for (const day of [afternoon!, noon!]) {
      expect(dark.paint.lamps).toBeGreaterThan(5 * day.paint.lamps);
      expect(dark.paint.windows).toBeGreaterThan(2 * day.paint.windows);
      expect(dark.headlights).toBeGreaterThan(2 * day.headlights);
      expect([dark.paint.night > 0, day.paint.night]).toEqual([true, 0]);
    }
  });

  it('leaves Quick Stop its light, and sets dusk, night and dawn apart from it and from each other', () => {
    const p = duskLighting();
    expect([p.pool, p.garage, p.track, p.reflections, p.tail, p.headlights, p.paint.fade]).toEqual([[0.62, 0.75], 1, 1, 1, 0, 1, 1]);
    const blue = (hex: number) => (hex & 255) / (hex >> 16);
    // Lamps: warm at dusk, cold at night, as good as off at dawn.
    expect(blue(night!.floodColor)).toBeGreaterThan(1.1);
    expect(blue(dusk!.floodColor)).toBeLessThan(blue(p.floodColor));
    expect(dawn!.floodStrength).toBeLessThan(0.3 * night!.floodStrength);
    // Beyond the lamps it is far darker at night, and the way out needs the rear lights.
    expect(night!.paint.sky[1]).toBeLessThan(0.3 * dusk!.paint.sky[1]);
    for (const dark of [dusk!, night!]) expect(dark.tail).toBeGreaterThan(0.4);
    for (const day of [afternoon!, noon!]) expect(day.tail).toBe(0);
  });

  it('changes smoothly all around the clock', () => {
    const numbers = (hours: number) => {
      const p = lightingFor(hours);
      return [p.sunIntensity, p.ambientIntensity, p.floodStrength, p.exposure, ...p.paint.sky, ...p.sunDirection];
    };
    for (let t = 0; t < 24; t += 0.05) {
      const [a, b] = [numbers(t), numbers(t + 0.05)];
      a.forEach((v, i) => expect(Math.abs(v - b[i]!), `${t.toFixed(2)}: ${i}`).toBeLessThan(0.4));
    }
  });
});
