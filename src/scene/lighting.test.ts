import { MeshBasicMaterial, Scene } from 'three';
import type { WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { GARAGE } from '../sides.ts';
import { hour } from './daylight.ts';
import { applyLighting, createLightRig } from './lighting.ts';
import { DUSK, lightingFor } from './time-of-day.ts';

describe('the lights of an hour', () => {
  const scene = new Scene();
  const rig = createLightRig(scene, new MeshBasicMaterial());
  const renderer = { toneMappingExposure: 0 } as WebGLRenderer;
  const at = (h: number) => {
    const p = lightingFor(h);
    applyLighting(p, rig, scene, renderer);
    return p;
  };
  const lamp = () => [rig.spot.position.toArray(), rig.spot.shadow.focus, rig.spot.shadow.camera.far, rig.spot.shadow.camera.projectionMatrix.toArray(), rig.spot.intensity];

  it('lets the sun throw the shadows by day, and gives the lamp its place back at dusk', () => {
    at(DUSK);
    const dusk = structuredClone(lamp());
    const noon = at(12.5);
    expect(rig.sun.intensity).toBe(0);
    expect(rig.spot.position.length()).toBeGreaterThan(300);
    expect(rig.spot.position.z / rig.spot.position.x).toBeCloseTo(noon.sunDirection[2] / noon.sunDirection[0]);
    expect(rig.spot.shadow.focus).toBeLessThan(0.1);
    expect(hour.hourSunny.value).toBe(1);
    expect(hour.hourDust.value).toBe(noon.dust);
    expect(hour.hourTubes.value).toBeLessThan(0.1);
    at(DUSK);
    expect(lamp()).toEqual(dusk);
    expect(rig.sun.intensity).toBeGreaterThan(0);
  });

  it('moves the lamps to the other side with the box, and not the sun', () => {
    const p = lightingFor(1.5);
    applyLighting(p, rig, scene, renderer);
    const lamps = () => [rig.spot.position.x, rig.warm.position.x, rig.cool.position.x, rig.sun.position.x];
    const usual = lamps();
    applyLighting(p, rig, scene, renderer, -1);
    expect(lamps()).toEqual(usual.map((x) => -x));
    applyLighting(lightingFor(12.5), rig, scene, renderer, 1);
    const sun = rig.spot.position.toArray();
    applyLighting(lightingFor(12.5), rig, scene, renderer, -1);
    expect(rig.spot.position.toArray()).toEqual(sun);
    at(DUSK);
  });

  it('takes nothing from a sun below the horizon', () => {
    at(1.5);
    expect(rig.sun.position.x).toBeCloseTo(GARAGE * 34);
    expect(rig.sun.position.y).toBeGreaterThan(0);
  });

  it('gives out values of its own, with a sun direction of length 1 between the hours', () => {
    lightingFor(DUSK).sunDirection[0] = 7;
    expect(lightingFor(DUSK).sunDirection[0]).toBeLessThan(0);
    expect(Math.hypot(...lightingFor(15).sunDirection)).toBeCloseTo(1);
  });
});
