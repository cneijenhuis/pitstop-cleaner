import { MeshBasicMaterial, MeshStandardMaterial, ShaderLib } from 'three';
import type { Material, WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { hour, keepSunOff, lightGlow, lightGround, lightSky, lightSurroundings, setHour } from './daylight.ts';
import { DUSK, lightingFor } from './time-of-day.ts';
import { trackOf } from './tracks/index.ts';

const compiled = (material: Material, lib: { vertexShader: string; fragmentShader: string }) => {
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  material.onBeforeCompile(shader as WebGLProgramParametersWithUniforms, {} as WebGLRenderer);
  return shader as { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string };
};

describe('the hour in the shaders', () => {
  it('finds every place it changes in this version of Three.js, and shares one set of values', () => {
    const [basic, standard] = [ShaderLib.basic, ShaderLib.standard];
    const keys = new Set<string>();
    for (const [change, lib] of [[lightSurroundings, basic], [lightGlow, basic], [lightSky, basic], [lightGround, standard]] as const) {
      const material = lib === basic ? new MeshBasicMaterial() : new MeshStandardMaterial();
      change(material);
      const shader = compiled(material, lib);
      expect(shader.uniforms['hourSun']).toBe(hour.hourSun);
      keys.add(material.customProgramCacheKey());
      // Whatever a shader uses of the hour it has declared.
      for (const code of [shader.vertexShader, shader.fragmentShader]) {
        for (const name of new Set(code.match(/\bhour[A-Z]\w+/g))) expect(code, name).toMatch(new RegExp(`uniform [^;]*\\b${name}\\b`));
      }
    }
    expect(keys.size).toBe(4);
  });

  it('keeps the painted light at dusk as it was painted: lamps and glow whole, no sun, nothing of the night', () => {
    setHour(lightingFor(12.5));
    expect([hour.hourSunny.value, hour.hourDay.value]).toEqual([1, 1]);
    setHour(lightingFor(DUSK));
    const { hourLamps, hourGlow, hourWindows, hourDust, hourTubes, hourCloth, hourNight, hourDay, hourSunny, hourClouds } = hour;
    expect([hourLamps, hourGlow, hourWindows, hourDust, hourTubes, hourCloth].map((u) => u.value)).toEqual([1, 1, 1, 1, 1, 1]);
    expect([hourNight, hourDay, hourSunny, hourClouds].map((u) => u.value)).toEqual([0, 0, 0, 0]);
    expect(hour.hourSunlight.value.toArray()).toEqual([0, 0, 0]);
    // In the colour and with the falloff it was painted for.
    expect(hour.hourLamp.value.toArray()).toEqual([1, 1, 1]);
    expect(hour.hourFade.value).toBe(1);
  });
});

describe('the sun on a mirrored track', () => {
  it('is mirrored by the shaders of what stands around and of the ground', () => {
    for (const [light, material, lib] of [[lightSurroundings, new MeshBasicMaterial(), ShaderLib.basic], [lightGround, new MeshStandardMaterial(), ShaderLib.physical]] as const) {
      light(material as never);
      const shader = compiled(material, lib);
      expect(shader.uniforms['hourSide']).toBe(hour.hourSide);
      const code = shader.vertexShader + shader.fragmentShader;
      expect(code).toContain('hourSun * vec3( hourSide, 1.0, 1.0 )');
      // Nowhere is the sun aimed at without the side.
      expect(code).not.toMatch(/\/ hourSun\b|dot\( *face, *hourSun *\)/);
    }
  });

  it('is mirrored into the plan, where the buildings are', () => {
    keepSunOff({ ...trackOf('lons'), mirrored: true });
    expect(hour.hourSide.value).toBe(-1);
    const planned = hour.sunGarages.value.map((v) => v.x);
    keepSunOff(trackOf('lons'));
    expect(hour.hourSide.value).toBe(1);
    expect(hour.sunGarages.value.map((v) => v.x)).toEqual(planned);
  });
});
