import { Color, DataTexture, LinearFilter, RedFormat, RepeatWrapping, ShaderChunk, Vector3, Vector4 } from 'three';
import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { mulberry32 } from '../dirt/random.ts';
import { riseOf } from '../track/lane.ts';
import type { LightingParams, Rgb } from './time-of-day.ts';
import type { Block, Track } from './tracks/track.ts';
import { GARAGE } from '../sides.ts';

/*
 * The hour in the shaders of what is drawn without real lights: the surroundings, whose corners hold their material, their
 * lamps and the way they face (`pit/paint.ts`), the lane, the glow of the lamps, the glass, and the sky. All of them share these values, so
 * that another hour is only a few numbers: nothing is painted or compiled again.
 */

const value = <V>(v: V) => ({ value: v });

const corners = () => value([new Vector3(), new Vector3()] as const);

export const hour = {
  hourSun: value(new Vector3(0, 1, 0)),
  /** -1 where the surroundings and the ground are shown mirrored: the sun is where it is, they are not. */
  hourSide: value(1),
  hourSunlight: value(new Color(0, 0, 0)),
  hourSky: value(new Color(0, 0, 0)),
  hourBounce: value(0),
  hourLamps: value(1),
  /** Colour of the lamps beside theirs at dusk, for which their light was painted. */
  hourLamp: value(new Color(1, 1, 1)),
  hourFade: value(1),
  hourGlow: value(1),
  hourWindows: value(1),
  hourNight: value(0),
  /** Colour of what falls on the buildings at night. */
  hourMasts: value(new Color(1, 0.84, 0.58)),
  hourDay: value(0),
  hourShade: value(13.4),
  /** 1 while the sun throws the real shadows. */
  hourSunny: value(0),
  /** The light fittings over the box, mirrored in the glass. */
  hourTubes: value(1),
  /** Dirt on the glass in the light of the hour. */
  hourDust: value(1),
  /** Light that comes through cloth. */
  hourCloth: value(1),
  hourSkyGlow: value(new Color(0, 0, 0)),
  /** The large buildings of the track: two corners each. */
  sunGarages: corners(),
  sunRoof: corners(),
  sunStands: corners(),
  /** How the ground they stand on rises: where it begins, over how many metres, and how steep it is then, south and north. */
  sunRise: value(new Vector4()),
  hourClouds: value(0),
  hourCloud: value(new Color(1, 1, 1)),
};

/** Below the ground, where it is in nobody's way. */
const NOWHERE: Block = [[0, -9, 0], [0, -9, 0]];
/** The buildings of a track, which keep the sun off all that is painted. */
export function keepSunOff({ sun: { garages, roof, stands }, lane, mirrored }: Track): void {
  for (const [corner, block] of [[hour.sunGarages, garages], [hour.sunRoof, roof ?? NOWHERE], [hour.sunStands, stands]] as const) {
    const [low, high] = block;
    corner.value[0].set(Math.min(GARAGE * low[0], GARAGE * high[0]), low[1], low[2]);
    corner.value[1].set(Math.max(GARAGE * low[0], GARAGE * high[0]), high[1], high[2]);
  }
  hour.hourSide.value = mirrored ? -1 : 1;
  // Buildings go up and down with the lane: here as far as it takes to get steep, and then on.
  const rise = riseOf(lane);
  const [near, far] = [14, 50];
  hour.sunRise.value.set(near, far - near, rise ? rise.height(80) / (80 - (near + far) / 2) : 0, rise ? -rise.height(-70) / (70 - (near + far) / 2) : 0);
}

/** The sun is the light that throws the shadows if it is stronger than the lamps. */
export const isSunny = (p: LightingParams) => p.sunIntensity > p.floodStrength;

/** Lamps at dusk. */
const WARM = new Color(0xfff0d6);
const tint = new Color();
/** What the lamps of the hour do to a colour worked out for those at dusk. */
export function lampTint(p: LightingParams): Color {
  tint.set(p.floodColor);
  return tint.setRGB(tint.r / WARM.r, tint.g / WARM.g, tint.b / WARM.b);
}

/** The usual colour of the light on the buildings at night. */
const NIGHT_LAMPS: Rgb = [1, 0.84, 0.58];

export function setHour(p: LightingParams): void {
  const { paint } = p;
  hour.hourSun.value.set(...p.sunDirection);
  hour.hourSunlight.value.setRGB(...paint.sun);
  hour.hourSky.value.setRGB(...paint.sky);
  hour.hourBounce.value = paint.bounce;
  hour.hourLamps.value = paint.lamps;
  hour.hourLamp.value.copy(lampTint(p));
  hour.hourFade.value = paint.fade;
  hour.hourGlow.value = paint.glow;
  hour.hourWindows.value = paint.windows;
  hour.hourNight.value = paint.night;
  hour.hourMasts.value.setRGB(...(paint.masts ?? NIGHT_LAMPS));
  hour.hourDay.value = paint.day;
  hour.hourShade.value = paint.shade;
  hour.hourSunny.value = isSunny(p) ? 1 : 0;
  hour.hourTubes.value = Math.min(1, p.floodStrength / 1.6);
  hour.hourDust.value = p.dust;
  hour.hourCloth.value = p.cloth;
  hour.hourSkyGlow.value.set(p.skyGlow);
  hour.hourClouds.value = p.clouds;
  hour.hourCloud.value.set(p.cloudColor);
}

type Shader = WebGLProgramParametersWithUniforms;

function patch(shader: Shader, part: 'vertexShader' | 'fragmentShader', find: string, code: string): void {
  // A renamed piece of three.js would otherwise silently bring the plain material back.
  if (!shader[part].includes(find)) throw new Error(`daylight: "${find}" not found`);
  shader[part] = shader[part].replace(find, () => code);
}

/** Gives a material the hour and changes to its shader, on top of those it has. */
function withHour(material: Material, change: (shader: Shader) => void): void {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, hour);
    change(shader);
  };
  // What `change` does tells materials apart that would otherwise share a program.
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + change.toString();
}

/** Whether the sun reaches a place past the large buildings: the garages with their roof, and the grandstands beyond the track. */
const SUNLIGHT = `
uniform vec3 hourSun;
uniform float hourSide;
uniform float hourShade;
uniform vec3 sunGarages[ 2 ], sunRoof[ 2 ], sunStands[ 2 ];
uniform vec4 sunRise;
varying vec3 vPlace;
float past( vec3 p, vec3 low, vec3 high ) {
	vec3 sun = hourSun * vec3( hourSide, 1.0, 1.0 );
	vec3 a = ( low - p ) / sun;
	vec3 b = ( high - p ) / sun;
	vec3 near = min( a, b );
	vec3 far = max( a, b );
	float out_ = min( far.x, min( far.y, far.z ) );
	return 1.0 - step( max( near.x, max( near.y, near.z ) ), out_ ) * step( 0.05, out_ );
}
float sunlight( vec3 p ) {
	float along = max( 0.0, abs( p.z ) - sunRise.x );
	p.y -= ( p.z > 0.0 ? sunRise.z : - sunRise.w ) * ( along < sunRise.y ? along * along / ( 2.0 * sunRise.y ) : along - 0.5 * sunRise.y );
	return past( p, sunGarages[ 0 ], vec3( sunGarages[ 1 ].x, min( hourShade, sunGarages[ 1 ].y ), sunGarages[ 1 ].z ) )
		* ( hourShade > 9.0 ? past( p, sunRoof[ 0 ], sunRoof[ 1 ] ) : 1.0 )
		* past( p, sunStands[ 0 ], sunStands[ 1 ] );
}
`;

/**
 * The surroundings. Per corner: `color` the material; `face` the way it faces; `lit` light of the lamps, light of its own,
 * how much daylight counts for it, and light at night only. Faces of windows and rooms take less than all of the daylight.
 */
export function lightSurroundings(material: Material): void {
  withHour(material, (shader) => {
    patch(shader, 'vertexShader', '#include <common>', `#include <common>
attribute vec4 lit;
attribute vec3 face;
uniform vec3 hourSun, hourSunlight, hourSky, hourLamp, hourMasts;
uniform float hourBounce, hourLamps, hourGlow, hourWindows, hourNight, hourDay, hourSide;
varying vec3 vSunlight, vPlace;
varying float vGrey;`);
    patch(shader, 'vertexShader', '#include <color_vertex>', `#include <color_vertex>
	float window = step( lit.z, 0.99 );
	float day = lit.z * mix( 1.0, hourDay, step( 1e-4, lit.y ) );
	vec3 sky = day * ( hourSky * ( 0.55 + 0.45 * face.y ) + hourBounce * hourSunlight * 0.5 * ( 1.0 - face.y ) );
	// By day everything shines a little, dark asphalt most of all for what it is.
	float shine = 0.045 * hourDay;
	vColor.rgb = color * ( sky + vec3( ${LAMP.join(', ')} ) * hourLamp * lit.x * hourLamps + lit.y * mix( hourGlow, hourWindows, window ) + hourMasts * lit.w * hourNight ) + shine * sky;
	vSunlight = ( color + shine ) * hourSunlight * day * max( 0.0, dot( face, hourSun * vec3( hourSide, 1.0, 1.0 ) ) );
	vPlace = position;
	// White that is washed in coloured light at night keeps nothing of the colour.
	vGrey = mix( 0.8, 1.0, step( 0.9, lit.z ) ) * window * hourDay;`);
    patch(shader, 'fragmentShader', '#include <common>', `#include <common>
${SUNLIGHT}
uniform float hourDay;
varying vec3 vSunlight;
varying float vGrey;`);
    patch(shader, 'fragmentShader', '#include <color_fragment>', `
	vec3 light = vColor.rgb;
	if ( vSunlight.r > 0.0 ) light += vSunlight * sunlight( vPlace );
	// Rooms that shine warm at night are grey by day.
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), vGrey ) * light;
	diffuseColor.rgb = mix( diffuseColor.rgb, 1.0 - exp( - 1.15 * diffuseColor.rgb ), hourDay );`);
  });
}

/** Sky at dusk, and the lamps, as they colour what they fall on (linear). */
export const LAMP = [1.62, 1.42, 1.06] as const;

/** The map of the lamps' light in the colour of the hour, and with its falloff. */
const LAMP_MAP = ShaderChunk.lights_fragment_maps.replace('lightMapTexel.rgb * lightMapIntensity', () => {
  return 'pow( lightMapTexel.rgb, vec3( hourFade ) ) * hourLamp * lightMapIntensity';
});

/** The lane: the light of its lamps is a map; the shadow of the large buildings lies on it. */
export function lightGround(material: Material): void {
  withHour(material, (shader) => {
    patch(shader, 'vertexShader', '#include <common>', '#include <common>\nvarying vec3 vPlace;');
    patch(shader, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n\tvPlace = position;');
    patch(shader, 'fragmentShader', '#include <common>', `#include <common>\n${SUNLIGHT}\nuniform float hourSunny, hourFade;\nuniform vec3 hourLamp;`);
    patch(shader, 'fragmentShader', '#include <lights_fragment_maps>', LAMP_MAP);
    patch(shader, 'fragmentShader', '#include <lights_fragment_end>', `#include <lights_fragment_end>
	if ( hourSunny > 0.0 ) {
		float reached = sunlight( vPlace );
		reflectedLight.directDiffuse *= reached;
		reflectedLight.directSpecular *= reached;
	}`);
  });
}

/** The glow around the lamps, and sparks of light that are there at night only (`night` 1). */
export function lightGlow(material: Material): void {
  withHour(material, (shader) => {
    patch(shader, 'vertexShader', '#include <common>', '#include <common>\nattribute float night;\nuniform float hourLamps, hourNight;\nuniform vec3 hourLamp;');
    patch(shader, 'vertexShader', '#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb *= mix( hourLamps * hourLamp, vec3( hourNight ), night );');
  });
}

/** A tile of soft noise for the clouds. */
function noise(): DataTexture {
  const n = 128;
  const sum = new Float32Array(n * n);
  const random = mulberry32(77);
  for (const [period, share] of [[4, 0.5], [9, 0.27], [21, 0.15], [43, 0.08]] as const) {
    const lattice = Float32Array.from({ length: period * period }, random);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [px, py] = [(x * period) / n, (y * period) / n];
      const [x0, y0] = [Math.floor(px), Math.floor(py)];
      const [u, v] = [px - x0, py - y0].map((f) => f * f * (3 - 2 * f)) as [number, number];
      const at = (i: number, j: number) => lattice[((y0 + j) % period) * period + ((x0 + i) % period)]!;
      sum[y * n + x]! += share * ((at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v);
    }
  }
  const t = new DataTexture(Uint8Array.from(sum, (v) => Math.round(v * 255)), n, n, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Clouds, and light above the horizon where the sun is, on top of the colours of the sky's corners. */
export function lightSky(material: Material): void {
  const tile = { value: noise() };
  withHour(material, (shader) => {
    shader.uniforms['cloudNoise'] = tile;
    patch(shader, 'vertexShader', '#include <common>', '#include <common>\nvarying vec3 vPlace;');
    patch(shader, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n\tvPlace = position;');
    patch(shader, 'fragmentShader', '#include <common>', `#include <common>
varying vec3 vPlace;
uniform sampler2D cloudNoise;
uniform vec3 hourSun, hourSkyGlow, hourCloud;
uniform float hourClouds;`);
    patch(shader, 'fragmentShader', '#include <color_fragment>', `#include <color_fragment>
	vec3 d = normalize( vPlace );
	float side = 0.5 + 0.5 * dot( normalize( d.xz + 1e-5 ), normalize( hourSun.xz ) );
	diffuseColor.rgb += hourSkyGlow * side * side * side * exp( - 7.0 * max( 0.0, d.y ) );
	if ( hourClouds > 0.0 && d.y > 0.0 ) {
		vec2 q = d.xz / ( d.y + 0.16 );
		float n = 0.72 * texture2D( cloudNoise, q * 0.085 ).r + 0.28 * texture2D( cloudNoise, q * 0.31 + 0.4 ).r;
		n = clamp( 2.0 * n - 0.5, 0.0, 1.0 );
		float cloud = smoothstep( 0.66 - 0.34 * hourClouds, 0.76 - 0.3 * hourClouds, n ) * smoothstep( 0.02, 0.16, d.y );
		diffuseColor.rgb = mix( diffuseColor.rgb, hourCloud * ( 1.06 - 0.35 * n ), 0.85 * cloud );
	}`);
  });
}
