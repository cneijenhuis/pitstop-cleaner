import { AddEquation, CustomBlending, DoubleSide, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor } from 'three';
import { hour } from './daylight.ts';
import type { Texture, WebGLProgramParametersWithUniforms } from 'three';

/**
 * Light fittings above the pit box, mirrored in the glass: parallel tubes at height `ROOF`, slightly turned
 * against the car, in sections with small gaps. +x is the empty side of the cockpit (screen left). From the
 * hood the glass mirrors z = -3.7 to 0.5, from the standing position z = 0 and further back.
 */
const ROOF = 4;
const TURN = -0.25;
const TUBES: { x: number; half: number; from: number; to: number; strength: number }[] = [
  { x: 3.1, half: 0.24, from: -9, to: 6, strength: 0.34 },
  { x: 3.9, half: 0.09, from: -9, to: 6, strength: 0.2 },
  // Beside the driver's helmet: a wiped area in front of him gets some shine, too.
  { x: -7.4, half: 0.5, from: -9, to: 6, strength: 0.1 },
  // Further back: only seen when standing in front of the car.
  { x: 1.4, half: 0.09, from: 0.1, to: 6, strength: 0.3 },
];

const num = (v: number) => v.toFixed(3);

/** Light of the fittings at the point where the mirrored line of sight from `p` along `r` meets the roof. */
const FUNCTIONS = `
uniform float hourTubes;
float glassBand( float d, float halfWidth, float blur ) {
	return 1.0 - smoothstep( halfWidth - blur, halfWidth + blur, abs( d ) );
}
float glassTubes( vec3 p, vec3 r ) {
	vec2 q = p.xz + r.xz * ( ${num(ROOF)} - p.y ) / max( r.y, 0.02 );
	q.x -= ${num(TURN)} * q.y;
	vec2 blur = max( fwidth( q ), vec2( 0.01 ) );
	float light = 0.0;
${TUBES.map((t) => `	light += ${num(t.strength)} * glassBand( q.x - ${num(t.x)}, ${num(t.half)}, blur.x ) * glassBand( q.y - ${num((t.from + t.to) / 2)}, ${num((t.to - t.from) / 2)}, blur.y );`).join('\n')}
	// Sections of 1.5 m; the light fades out with distance, long before the horizon.
	light *= glassBand( fract( q.y / 1.5 ) - 0.5, 0.465, blur.y / 1.5 );
	return hourTubes * light * smoothstep( 0.05, 0.25, r.y );
}
`;

export type Shader = Pick<WebGLProgramParametersWithUniforms, 'fragmentShader'>;

/** Replaces a piece of a three.js shader. */
export function patch(shader: Shader, find: string, replace: string): void {
  // A renamed piece of three.js would otherwise silently bring the plain material back.
  if (!shader.fragmentShader.includes(find)) throw new Error(`glass shader: "${find}" not found`);
  shader.fragmentShader = shader.fragmentShader.replace(find, () => replace);
}

/**
 * Shader patch of the windscreen.
 * - The lamps' own highlight is dropped (a white hole on the driver's chest even at 0.4% strength); instead the
 *   glass mirrors crisp light tubes, which the blurred reflection map cannot show.
 * - The colour comes out weighted for `createGlassMaterial`'s blending: diffuse by alpha, reflections by
 *   `glassClean` (1 = clean, 0 = no reflection).
 *
 * A further patch (the dirt) is chained by calling this one first and then adding code after
 * `#include <color_fragment>` that sets `diffuseColor.rgb`, `diffuseColor.a` and `glassClean`
 * (see windscreen-material.ts).
 */
export function patchGlass(shader: Shader): void {
  patch(shader, 'void main() {', `${FUNCTIONS}\nvoid main() {\n\tfloat glassClean = 1.0;`);
  patch(
    shader,
    '#include <lights_fragment_end>',
    `#include <lights_fragment_end>
	reflectedLight.directSpecular = vec3( 0.0 );
	reflectedLight.indirectSpecular += vec3( 0.85, 0.93, 1.0 ) * glassTubes(
		cameraPosition - length( vViewPosition ) * inverseTransformDirection( geometryViewDir, viewMatrix ),
		inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix )
	);`,
  );
  patch(
    shader,
    'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
    'vec3 outgoingLight = totalDiffuse * diffuseColor.a + totalSpecular * glassClean + totalEmissiveRadiance;',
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
    side: DoubleSide,
    forceSinglePass: true,
    opacity: 0.12,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthWrite: false,
    envMapIntensity: 0.2,
  });
  glass.onBeforeCompile = (shader) => {
    patchGlass(shader);
    shader.uniforms['hourTubes'] = hour.hourTubes;
  };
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
