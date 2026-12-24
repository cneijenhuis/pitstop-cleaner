/*
 * The cleaner's cloth seen from underneath, which the replay does from inside the car: thin yellow cloth with the light
 * behind it. Painted by the shader from the place on the cloth, so it costs no draw call and no picture: the weave, the
 * darker folds, the shadow of the hand that presses on it, and a frayed hem. Only the underside is marked.
 */
import { Float32BufferAttribute } from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';

/**
 * Marks the vertices of the underside: those of bones `first` and up that face down as built. Each gets its place
 * on the cloth, -1 to 1 across (to the right of the hand) and along (towards the wrist), and 1.
 */
export function markUnderside(geometry: BufferGeometry, first: number, half: number): void {
  const [position, normal, bone] = [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.getAttribute('skinIndex')];
  const cloth = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    if (bone.getX(i) >= first && normal.getY(i) < -0.3) cloth.set([position.getX(i) / half, position.getZ(i) / half, 1], i * 3);
  }
  geometry.setAttribute('cloth', new Float32BufferAttribute(cloth, 3));
}

/*
 * The ball of the right thumb presses through the sheet as it is built, up to 3 cm and so through the glass too. The
 * underside therefore counts as that much nearer to the lens, in depth alone: its place in the picture stays. All of
 * it, so that the film on the glass is left out evenly, where the cloth is wiping it off anyway.
 */
const OVER_THUMB = `
if (cloth.z > 0.5) {
  vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * (1.0 - 0.035 / length(mvPosition.xyz)), 1.0);
  gl_Position.z = nearer.z * gl_Position.w / nearer.w;
}
`;

const NOISE = `
varying vec3 vCloth;
float clothNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 k = vec2(127.1, 311.7);
  vec4 h = fract(sin(vec4(dot(i, k), dot(i + vec2(1, 0), k), dot(i + vec2(0, 1), k), dot(i + 1.0, k))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
// Distance to the line from a to b that is r thick.
float clothLimb(vec2 p, vec2 a, vec2 b, float r) {
  vec2 d = b - a;
  return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)) - r;
}
`;

const PAINT = `
if (vCloth.z > 0.99) {
  vec2 q = vCloth.xy;
  float grain = clothNoise(q * 34.0);
  float edge = max(abs(q.x), abs(q.y));
  // A frayed hem: threads stick out here and there.
  if (edge > 0.9 + 0.09 * clothNoise(q * 23.0)) discard;
  // Terry cloth: tufts, and rows of them.
  float weave = 0.78 + 0.3 * grain + 0.07 * sin(q.x * 70.0 + 2.0 * grain) * sin(q.y * 70.0);
  // Folds: two thicknesses let less light through.
  float wave = q.x * 3.1 + q.y * 1.7 + 1.4 * clothNoise(q * 2.2);
  float folds = 1.0 - 0.22 * smoothstep(0.55, 1.0, sin(wave * 1.9)) - 0.14 * smoothstep(0.6, 1.0, sin((q.y - 0.6 * q.x) * 4.4 + 1.0));
  // The hand on the other side: four fingers, the thumb, the palm and the wrist.
  float hand = clothLimb(q, vec2(0.0, 0.22), vec2(0.0, 0.42), 0.3);
  hand = min(hand, clothLimb(q, vec2(-0.22, 0.2), vec2(-0.34, -0.42), 0.085));
  hand = min(hand, clothLimb(q, vec2(-0.07, 0.15), vec2(-0.1, -0.58), 0.085));
  hand = min(hand, clothLimb(q, vec2(0.08, 0.15), vec2(0.12, -0.54), 0.085));
  hand = min(hand, clothLimb(q, vec2(0.22, 0.2), vec2(0.33, -0.34), 0.08));
  hand = min(hand, clothLimb(q, vec2(-0.2, 0.45), vec2(-0.55, 0.08), 0.1));
  hand = min(hand, clothLimb(q, vec2(0.0, 0.5), vec2(0.04, 1.3), 0.2));
  float shade = 1.0 - 0.66 * (1.0 - smoothstep(-0.04, 0.09, hand));
  // Thinner towards the hem, where more light comes through; the seam of the hem is a dark line.
  float thin = 1.0 + 0.45 * smoothstep(0.55, 0.92, edge) - 0.3 * (1.0 - smoothstep(0.0, 0.025, abs(edge - 0.8)));
  float light = weave * folds * shade * thin;
  diffuseColor.rgb = vec3(0.16, 0.09, 0.004) * light;
  // Warmer where it is darker.
  totalEmissiveRadiance = vec3(0.74, 0.43, 0.018) * light * mix(vec3(1.0, 0.72, 0.5), vec3(1.0), smoothstep(0.4, 1.0, light));
}
`;

/** A copy of `material` (the crew's) that paints what `markUnderside` has marked. */
export function litCloth(material: MeshStandardMaterial): MeshStandardMaterial {
  const own = material.clone();
  own.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 cloth;\nvarying vec3 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = cloth;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${OVER_THUMB}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${PAINT}`);
  };
  own.customProgramCacheKey = () => 'cleaner-cloth';
  return own;
}
