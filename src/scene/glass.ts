import { AddEquation, CustomBlending, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor } from 'three';

/**
 * Clean glass: a light tint over the cockpit, with the reflections of the pit lights added at full
 * strength on top (ordinary blending would fade them together with the tint).
 */
export function createGlassMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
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
    envMapIntensity: 0.28,
  });
}
