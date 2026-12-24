import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { createGlassMaterial, patchGlass } from './glass.ts';

const patched = () => {
  const shader = { fragmentShader: ShaderLib.physical.fragmentShader };
  patchGlass(shader);
  return shader;
};

describe('glass shader', () => {
  it('replaces the highlight of the lamps by mirrored light tubes', () => {
    const { fragmentShader: f } = patched();
    const lights = f.indexOf('#include <lights_fragment_end>');
    const dropped = f.indexOf('reflectedLight.directSpecular = vec3( 0.0 );');
    const tubes = f.indexOf('reflectedLight.indirectSpecular += ');
    const sum = f.indexOf('vec3 totalSpecular = ');
    expect(lights).toBeGreaterThan(0);
    expect(dropped).toBeGreaterThan(lights);
    expect(tubes).toBeGreaterThan(dropped);
    expect(sum).toBeGreaterThan(tubes);
    // Declared once, before its use.
    expect(f.split('float glassTubes(')).toHaveLength(2);
    expect(f.indexOf('float glassTubes(')).toBeLessThan(f.indexOf('void main() {'));
  });

  it('writes only GLSL floats into the tube code', () => {
    const { fragmentShader: f } = patched();
    const code = f.slice(f.indexOf('float glassBand('), f.indexOf('void main() {'));
    expect(code.replace(/\/\/.*/g, '').replace(/vec\d/g, '')).not.toMatch(/(?<![\w.])\d+(?![\w.])|NaN|undefined/);
  });

  it('lets a second patch add dirt that dims the reflections and covers the cockpit', () => {
    const material = createGlassMaterial();
    const clean = material.onBeforeCompile;
    const dirt = 'float dirt = 0.5; diffuseColor.a = mix( diffuseColor.a, 1.0, dirt ); glassClean = 1.0 - dirt;';
    material.onBeforeCompile = (shader, renderer) => {
      clean.call(material, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${dirt}`);
    };
    const shader = { uniforms: {}, fragmentShader: ShaderLib.physical.fragmentShader };
    material.onBeforeCompile(shader as never, undefined as never);
    const f = shader.fragmentShader;
    expect(f).toContain(dirt);
    expect(f.indexOf('float glassClean = 1.0;')).toBeLessThan(f.indexOf(dirt));
    const out = f.indexOf('totalDiffuse * diffuseColor.a + totalSpecular * glassClean');
    expect(out).toBeGreaterThan(f.indexOf(dirt));
  });

  it('fails loudly when three.js no longer has the code it hangs on', () => {
    expect(() => patchGlass({ fragmentShader: 'void main() {}' })).toThrow(/not found/);
  });
});
