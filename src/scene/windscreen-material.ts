import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RepeatWrapping,
  UnsignedByteType,
} from 'three';
import type { MeshStandardMaterial } from 'three';
import { CELL_COUNT, GLASS_MASK, GRID_H, GRID_W } from '../dirt/grid.ts';
import type { DirtGrid } from '../dirt/grid.ts';
import { hash } from '../dirt/random.ts';
import { DIRT_LOOK } from './dirt-looks.ts';
import type { DirtLook, Rgb } from './dirt-looks.ts';
import { patch } from './glass.ts';
import type { Shader } from './glass.ts';
import { GLASS_UV_SIZE } from './windscreen.ts';

/*
 * Draws the dirt grid on the windscreen: one small texture with the amounts per cell, and a shader patch on
 * top of the clean glass (`patchGlass`) that turns them into dust, bugs and rubber film.
 */

/** Cells within `RIM` cells of the visible glass, and the nearest cell on it for each: [cell, source, …]. */
const RIM = 3;
const RIM_CELLS = (() => {
  const pairs: number[] = [];
  for (let c = 0; c < CELL_COUNT; c++) {
    if (GLASS_MASK[c]) continue;
    const [i, j] = [c % GRID_W, Math.floor(c / GRID_W)];
    let [best, source] = [Infinity, -1];
    for (let y = Math.max(0, j - RIM); y <= Math.min(GRID_H - 1, j + RIM); y++) {
      for (let x = Math.max(0, i - RIM); x <= Math.min(GRID_W - 1, i + RIM); x++) {
        const d = (x - i) ** 2 + (y - j) ** 2;
        if (d < best && GLASS_MASK[y * GRID_W + x]) [best, source] = [d, y * GRID_W + x];
      }
    }
    if (source >= 0) pairs.push(c, source);
  }
  return Uint16Array.from(pairs);
})();

/**
 * The grid as a texture: red dust, green bugs, blue rubber, alpha smear; row 0 is the base of the glass.
 * The cells next to the visible glass, which the grid keeps empty, repeat their nearest neighbour on it;
 * otherwise the dirt would fade out before it reaches the seal.
 */
export function createDirtTexture(grid: DirtGrid) {
  const data = new Uint8Array(CELL_COUNT * 4);
  const texture = new DataTexture(data, GRID_W, GRID_H, RGBAFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  // Seen from the standing pose a pixel covers several cells.
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  let shown = -1;
  /** Call once per frame: sends the grid to the graphics chip if it changed since the last call. */
  const update = (): void => {
    if (grid.version === shown) return;
    shown = grid.version;
    const { dust, bugs, rubber, smear } = grid;
    for (let c = 0, k = 0; c < CELL_COUNT; c++, k += 4) {
      data[k] = dust[c]! * 255 + 0.5;
      data[k + 1] = bugs[c]! * 255 + 0.5;
      data[k + 2] = rubber[c]! * 255 + 0.5;
      data[k + 3] = smear[c]! * 255 + 0.5;
    }
    for (let n = 0; n < RIM_CELLS.length; n += 2) {
      const [to, from] = [RIM_CELLS[n]! * 4, RIM_CELLS[n + 1]! * 4];
      for (let channel = 0; channel < 4; channel++) data[to + channel] = data[from + channel]!;
    }
    texture.needsUpdate = true;
  };
  update();
  return { texture, update };
}

const NOISE_SIZE = 128;
/** Width of a noise tile on the glass in millimetres. */
const NOISE_MM = 130;

/** Tiling noise from code. Red and green: two fields of 5 mm bumps; blue: fine grain; alpha: broad patches. */
export function createNoise(): Uint8Array {
  const n = NOISE_SIZE;
  const out = new Uint8Array(n * n * 4);
  const channels: [seed: number, octaves: [period: number, share: number][]][] = [
    [1, [[24, 0.75], [52, 0.25]]],
    [2, [[24, 0.75], [52, 0.25]]],
    [3, [[64, 0.6], [40, 0.4]]],
    [4, [[5, 0.55], [11, 0.3], [23, 0.15]]],
  ];
  channels.forEach(([seed, octaves], channel) => {
    const sum = new Float32Array(n * n);
    for (const [period, share] of octaves) {
      const lattice = Float32Array.from({ length: period * period }, (_, k) => hash(seed * 100 + period, k % period, Math.floor(k / period)));
      for (let y = 0; y < n; y++) {
        const py = (y * period) / n;
        const [y0, fy] = [Math.floor(py), py % 1];
        const [a, b] = [y0 * period, ((y0 + 1) % period) * period];
        const sy = fy * fy * (3 - 2 * fy);
        for (let x = 0; x < n; x++) {
          const px = (x * period) / n;
          const [x0, fx] = [Math.floor(px), px % 1];
          const x1 = (x0 + 1) % period;
          const sx = fx * fx * (3 - 2 * fx);
          const low = lattice[a + x0]! * (1 - sx) + lattice[a + x1]! * sx;
          const high = lattice[b + x0]! * (1 - sx) + lattice[b + x1]! * sx;
          sum[y * n + x]! += share * (low * (1 - sy) + high * sy);
        }
      }
    }
    for (let k = 0; k < sum.length; k++) out[k * 4 + channel] = sum[k]! * 255 + 0.5;
  });
  return out;
}

function createNoiseTexture(): DataTexture {
  const texture = new DataTexture(createNoise(), NOISE_SIZE, NOISE_SIZE, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const f = (v: number) => v.toFixed(4);
const rgb = (c: Rgb) => `vec3( ${c.map(f).join(', ')} )`;
const SIZE_MM = `vec2( ${f(GLASS_UV_SIZE.u * 1000)}, ${f(GLASS_UV_SIZE.v * 1000)} )`;

const FUNCTIONS = `
uniform sampler2D dirtCells;
uniform sampler2D dirtNoise;
// The grid without its cells: a cubic B-spline over 4 x 4 of them, read as four filtered samples.
vec4 dirtAt( vec2 uv ) {
	const vec2 size = vec2( ${f(GRID_W)}, ${f(GRID_H)} );
	vec2 p = uv * size - 0.5;
	vec2 t = fract( p );
	p -= t;
	vec2 t2 = t * t;
	vec2 t3 = t2 * t;
	vec2 w0 = ( 1.0 - t ) * ( 1.0 - t ) * ( 1.0 - t ) / 6.0;
	vec2 w1 = ( 4.0 - 6.0 * t2 + 3.0 * t3 ) / 6.0;
	vec2 w3 = t3 / 6.0;
	vec2 high = 1.0 - w0 - w1;
	vec2 a = ( p - 0.5 + w1 / ( w0 + w1 ) ) / size;
	vec2 b = ( p + 1.5 + w3 / high ) / size;
	return mix(
		mix( texture2D( dirtCells, a ), texture2D( dirtCells, vec2( b.x, a.y ) ), high.x ),
		mix( texture2D( dirtCells, vec2( a.x, b.y ) ), texture2D( dirtCells, b ), high.x ),
		high.y
	);
}
// One layer of dirt over what is there; rgb is weighted by alpha.
void dirtOver( inout vec4 glass, vec3 color, float alpha ) {
	glass = vec4( color * alpha, alpha ) + glass * ( 1.0 - alpha );
}
`;

/** The dirt's colour, opacity and dulling of the reflections, from the bottom layer to the top one. */
const code = ({ warp, dust, rubber, bugs, smear }: DirtLook) => `
	{
		vec2 mm = vUv * ${SIZE_MM};
		// Turned, so that the lattice of the noise does not look like woven cloth.
		vec2 turned = mat2( 0.82, 0.57, -0.57, 0.82 ) * mm;
		vec4 n = texture2D( dirtNoise, turned / ${f(NOISE_MM)} );
		float patches = texture2D( dirtNoise, turned / 610.0 ).a - 0.5;
		// Long thin runs up the glass, along the airflow.
		float runs = texture2D( dirtNoise, mm / vec2( 95.0, 1300.0 ) ).r - 0.5;
		float threads = texture2D( dirtNoise, mm / vec2( 60.0, 900.0 ) + 0.37 ).g - 0.5;
		vec4 cells = dirtAt( vUv + ( n.rg - 0.5 ) * ${f(warp * 2)} / ${SIZE_MM} );
		float grain = n.b - 0.5;

		float d = cells.r * max( 0.3, 1.0 + ${f(dust.grain)} * grain + ${f(dust.runs)} * runs + ${f(dust.clots)} * ( n.a - 0.5 ) + ${f(dust.patches)} * patches );
		float dustA = ${f(dust.opacity)} * ( 1.0 - exp( - ${f(dust.gain)} * d ) );
		float r = cells.b * max( 0.0, 1.0 + ${f(rubber.threads)} * threads );
		float rubberA = ${f(rubber.opacity)} * smoothstep( ${f(rubber.from)}, ${f(rubber.to)}, r + ${f(rubber.grain)} * grain * r );
		float b = cells.g + ${f(bugs.grain)} * grain * smoothstep( 0.0, 0.1, cells.g );
		float bugA = ${f(bugs.opacity)} * smoothstep( ${f(bugs.from)}, ${f(bugs.to)}, b );
		float core = smoothstep( ${f(bugs.core[0])}, ${f(bugs.core[1])}, cells.g + 0.5 * ( n.r - 0.5 ) );
		float rim = 1.0 - smoothstep( ${f(bugs.to)}, ${f(bugs.to + 0.25)}, b );
		vec3 bugColor = mix( mix( ${rgb(bugs.color)}, ${rgb(bugs.rim)}, rim ), ${rgb(bugs.coreColor)}, core );
		// Streaks across the glass, as a cloth leaves them.
		float wipes = texture2D( dirtNoise, vec2( 0.97 * mm.x + 0.26 * mm.y, 0.97 * mm.y - 0.26 * mm.x ) / vec2( 1500.0, 110.0 ) ).g - 0.5;
		float s = cells.a * ( 0.6 + 1.5 * wipes );

		vec4 layers = vec4( diffuseColor.rgb * diffuseColor.a, diffuseColor.a );
		dirtOver( layers, ${rgb(dust.color)} * ( 1.0 + ${f(dust.mottle)} * ( grain + patches ) ), dustA );
		dirtOver( layers, ${rgb(smear.color)}, ${f(smear.opacity)} * clamp( s, 0.0, 1.0 ) );
		dirtOver( layers, ${rgb(rubber.color)}, rubberA );
		dirtOver( layers, bugColor, bugA );
		// Even a thin film takes the shine off the glass.
		float dirt = 1.0 - ( 1.0 - min( 1.0, 4.5 * dustA ) ) * ( 1.0 - rubberA ) * ( 1.0 - bugA ) * ( 1.0 - 0.5 * clamp( s, 0.0, 1.0 ) );
		diffuseColor = vec4( layers.rgb / layers.a, layers.a );
		glassClean = pow( 1.0 - dirt, 3.0 );
	}`;

/** Shader patch of the dirt; the glass has to be patched before (`patchGlass`). */
export function patchDirt(shader: Shader, look: DirtLook = DIRT_LOOK): void {
  patch(shader, 'void main() {', `${FUNCTIONS}\nvoid main() {`);
  patch(shader, '#include <color_fragment>', `#include <color_fragment>\n${code(look)}`);
}

/** Shows the grid on the glass, in the same draw call. `update` has to run before every frame. */
export function addDirt(glass: MeshStandardMaterial, grid: DirtGrid): { update(): void } {
  const { texture, update } = createDirtTexture(grid);
  const noise = createNoiseTexture();
  const clean = glass.onBeforeCompile;
  // Asks three.js for `vUv`, which it otherwise only passes on for its own textures.
  glass.defines = { ...glass.defines, USE_UV: '' };
  glass.onBeforeCompile = (shader, renderer) => {
    clean.call(glass, shader, renderer);
    shader.uniforms['dirtCells'] = { value: texture };
    shader.uniforms['dirtNoise'] = { value: noise };
    patchDirt(shader);
  };
  glass.needsUpdate = true;
  return { update };
}
