import { AddEquation, CustomBlending, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor } from 'three';
import type { Texture, WebGLProgramParametersWithUniforms } from 'three';

/**
 * Shader patch: drops the lamps' own highlight, a white hole on the driver's chest even at 0.4% strength.
 * The reflection map, which shows the light strips, stays.
 */
export function dropHighlight(shader: Pick<WebGLProgramParametersWithUniforms, 'fragmentShader'>): void {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_end>',
    '#include <lights_fragment_end>\n\treflectedLight.directSpecular = vec3( 0.0 );',
  );
}

/**
 * Clean glass: a light tint over the cockpit, with the reflections of the pit lights added at full
 * strength on top (ordinary blending would fade them together with the tint).
 */
export function createGlassMaterial(): MeshStandardMaterial {
  const glass = new MeshStandardMaterial({
    color: 0x020506,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: 0.12,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthWrite: false,
    envMapIntensity: 0.5,
  });
  glass.onBeforeCompile = dropHighlight;
  return glass;
}

/**
 * Gives the glass its own copy of the reflections, turned so that the light strips fall on the empty side
 * of the cockpit instead of the helmet. Without an `envMap` of its own a material takes the scene's
 * environment, and `envMapIntensity` has no effect.
 */
export function aimReflections(glass: MeshStandardMaterial, env: Texture | null): void {
  glass.envMap = env;
  glass.envMapRotation.set(0, -1.4, 0);
  glass.needsUpdate = true;
}
