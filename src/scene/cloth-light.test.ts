import { BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, ShaderLib, Uint16BufferAttribute } from 'three';
import type { WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { litCloth, markUnderside } from './cloth-light.ts';

describe('the light through the cloth', () => {
  it('marks only what faces down on the cloth, with its place on it', () => {
    const g = new BufferGeometry();
    // Body facing down, cloth facing up, cloth facing down.
    g.setAttribute('position', new Float32BufferAttribute([1, 1, 1, 0.05, 0, -0.1, 0.05, 0, -0.1], 3));
    g.setAttribute('normal', new Float32BufferAttribute([0, -1, 0, 0, 1, 0, 0, -1, 0], 3));
    g.setAttribute('skinIndex', new Uint16BufferAttribute([3, 0, 0, 0, 32, 0, 0, 0, 32, 0, 0, 0], 4));
    markUnderside(g, 32, 0.1);
    expect([...g.getAttribute('cloth').array].map((v) => Math.round(v * 100) / 100)).toEqual([0, 0, 0, 0, 0, 0, 0.5, -1, 1]);
  });

  it('paints it with a copy of the material, leaving the original alone', () => {
    const material = new MeshStandardMaterial({ vertexColors: true });
    const own = litCloth(material);
    expect(own).not.toBe(material);
    expect(own.customProgramCacheKey()).not.toBe(material.customProgramCacheKey());
    const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    own.onBeforeCompile(shader as WebGLProgramParametersWithUniforms, {} as WebGLRenderer);
    // Every place it hooks into is still there in this version of Three.js.
    expect(shader.vertexShader).toContain('vCloth = cloth;');
    expect(shader.vertexShader).toContain('gl_Position.z = nearer.z');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance = vec3(0.74');
  });
});
