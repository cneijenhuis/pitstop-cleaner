import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector2, Vector3 } from 'three';

const DROPS = 260;
/** Seconds drops leave the nozzle: less than the squirt, so that a puff ends before the next begins. */
export const MIST_BURST = 0.1;
/** Seconds the last drops still fly after that. */
export const MIST_FLIGHT = 0.4;

/**
 * The fine mist between nozzle and glass: one draw call of soft round points, moved in the vertex shader, no
 * textures. It leaves the nozzle in one puff per squirt and lands in the circle that gets wet.
 * `age` is the time since the squirt began. All places are in the space of the hands' camera.
 */
export function createMist() {
  const geometry = new BufferGeometry();
  // Direction and distance from the axis, start on the way and size: evenly spread by the golden ratio.
  const seed = new Float32Array(DROPS * 4);
  for (let i = 0; i < DROPS; i++) {
    const g = (i * 0.61803399) % 1;
    seed.set([g * Math.PI * 2, Math.sqrt((i + 0.5) / DROPS), (i * 0.7548777) % 1, (i * 0.5698403) % 1], i * 4);
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(DROPS * 3), 3));
  geometry.setAttribute('seed', new BufferAttribute(seed, 4));
  const uniforms = {
    nozzle: { value: new Vector3() },
    target: { value: new Vector3() },
    right: { value: new Vector3() },
    up: { value: new Vector3() },
    time: { value: 0 },
    strength: { value: 0 },
    age: { value: 0 },
    squirt: { value: MIST_BURST },
    pixels: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform vec3 nozzle, target, right, up;
      uniform float time, strength, pixels, age, squirt;
      varying float shade;
      void main() {
        // A fine droplet flies fast, a puff of haze hangs a little.
        float haze = step(0.72, seed.w);
        float speed = mix(4.6, 2.6, haze);
        float way = fract(seed.z + time * speed);
        // Only drops that left the nozzle during the puff.
        float born = age - way / speed;
        vec2 off = vec2(cos(seed.x), sin(seed.x)) * seed.y * mix(0.96, 0.7, haze);
        vec3 end = target + right * off.x + up * off.y;
        // The cone opens at the nozzle and the drops slow down on the way.
        vec3 p = mix(nozzle, end, 1.0 - (1.0 - way) * (1.0 - 0.45 * way));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float size = mix(0.0022 + 0.0022 * fract(seed.w * 7.0), 0.012 + 0.05 * way, haze);
        gl_PointSize = max(1.5, size * pixels / -mv.z);
        gl_Position = projectionMatrix * mv;
        shade = step(0.0, born) * step(born, squirt) * strength * mix(0.6, 0.12, haze) * smoothstep(0.0, 0.08, way) * (1.0 - 0.75 * way * way);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float shade;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(0.86, 0.94, 1.0), shade * smoothstep(1.0, 0.25, d));
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new Points(geometry, material);
  points.name = 'mist';
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 2;
  const size = new Vector2();
  points.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getDrawingBufferSize(size);
    // Pixels per metre at distance 1.
    uniforms.pixels.value = (size.y / 2) * (camera.projectionMatrix.elements[5] ?? 1);
  };
  return { points, uniforms };
}
