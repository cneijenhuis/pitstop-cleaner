import { onShape } from '../cars/current.ts';
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RepeatWrapping,
  UnsignedByteType,
} from 'three';
import type { MeshStandardMaterial } from 'three';
import { CELL_COUNT, GLASS_CELLS, GLASS_MASK, GRID_H, GRID_W } from '../dirt/grid.ts';
import type { DirtGrid, Field } from '../dirt/grid.ts';
import { hash, mulberry32 } from '../dirt/random.ts';
import { SOAK_NEED } from '../dirt/soaking.ts';
import { hour } from './daylight.ts';
import { patch } from './glass.ts';
import type { Shader } from './glass.ts';
import { GLASS_UV_SIZE } from './windscreen.ts';

/*
 * Draws the dirt grid on the windscreen: two small textures with the amounts per cell, and a shader patch
 * on top of the clean glass (`patchGlass`) that turns them into dust, bugs, rubber, smears and cleaning fluid.
 */

/** Cells within `RIM` cells of the visible glass, and the nearest cell on it for each: [cell, source, …]. */
const RIM = 3;
let RIM_CELLS: Uint16Array;
onShape(() => (RIM_CELLS = rimCells()));
function rimCells(): Uint16Array {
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
}

/** A texture of the grid that holds `fields` in its channels. */
function cellTexture(grid: DirtGrid, fields: readonly (Field | 'strokeX' | 'strokeY')[]) {
  const channels = fields.length;
  const data = new Uint8Array(CELL_COUNT * channels);
  const texture = new DataTexture(data, GRID_W, GRID_H, RGBAFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  // Seen from the standing pose a pixel covers several cells.
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  /** Copies the cells and marks the texture for upload if one of its values changed. */
  const copy = (): void => {
    const cells = GLASS_CELLS;
    let changed = false;
    for (let channel = 0; channel < channels; channel++) {
      const amounts = grid[fields[channel]!];
      for (let n = 0; n < cells.length; n++) {
        const c = cells[n]!;
        const k = c * channels + channel;
        const value = (amounts[c]! * 255 + 0.5) | 0;
        if (data[k] === value) continue;
        data[k] = value;
        changed = true;
      }
    }
    if (!changed) return;
    for (let n = 0; n < RIM_CELLS.length; n += 2) {
      const [to, from] = [RIM_CELLS[n]! * channels, RIM_CELLS[n + 1]! * channels];
      for (let channel = 0; channel < channels; channel++) data[to + channel] = data[from + channel]!;
    }
    texture.needsUpdate = true;
  };
  /** Empties it, for another glass: the cells beside the new one must not keep what lay on the old. */
  const clear = (): void => {
    data.fill(0);
    texture.needsUpdate = true;
  };
  return { texture, copy, clear };
}

/**
 * The grid as two textures: `dirt` has red dust, green bugs, blue rubber, alpha smear; `wet` has red fluid,
 * green soak, blue and alpha the direction of the smear. Row 0 is the base of the glass. They are apart because soaking changes the second one in
 * every frame, mostly without the first.
 * The cells next to the visible glass, which the grid keeps empty, repeat their nearest neighbour on it;
 * otherwise the dirt would fade out before it reaches the seal.
 */
export function createDirtTextures(grid: DirtGrid) {
  const dirt = cellTexture(grid, ['dust', 'bugs', 'rubber', 'smear']);
  const wet = cellTexture(grid, ['fluid', 'soak', 'strokeX', 'strokeY']);
  let shown = -1;
  /** Call once per frame: sends what changed since the last call to the graphics chip. */
  const update = (): void => {
    if (grid.version === shown) return;
    shown = grid.version;
    dirt.copy();
    wet.copy();
  };
  update();
  const clear = (): void => {
    dirt.clear();
    wet.clear();
    shown = -1;
  };
  return { dirt: dirt.texture, wet: wet.texture, update, clear };
}

const NOISE_SIZE = 256;
/** Width of a noise tile on the glass in millimetres. */
const NOISE_MM = 130;

/** Tiling noise from code. Red and green: two fields of 5 mm bumps; blue: specks of 1 to 2 mm; alpha: broad patches. */
export function createNoise(): Uint8Array {
  const n = NOISE_SIZE;
  const out = new Uint8Array(n * n * 4);
  const channels: [seed: number, octaves: [period: number, share: number][]][] = [
    [1, [[24, 0.75], [52, 0.25]]],
    [2, [[24, 0.75], [52, 0.25]]],
    [3, [[96, 1]]],
    [4, [[5, 0.55], [11, 0.3], [23, 0.15]]],
  ];
  channels.forEach(([seed, octaves], channel) => {
    const sum = new Float32Array(n * n);
    for (const [period, share] of octaves) {
      const lattice = Float32Array.from({ length: period * period }, (_, k) => hash(seed * 100 + period, k % period, Math.floor(k / period)));
      // Per column, once for all rows: this runs while the page loads.
      const left = Uint16Array.from({ length: n }, (_, x) => Math.floor((x * period) / n));
      const blend = Float32Array.from({ length: n }, (_, x) => {
        const fx = ((x * period) / n) % 1;
        return fx * fx * (3 - 2 * fx);
      });
      for (let y = 0; y < n; y++) {
        const py = (y * period) / n;
        const [y0, fy] = [Math.floor(py), py % 1];
        const [a, b] = [y0 * period, ((y0 + 1) % period) * period];
        const sy = fy * fy * (3 - 2 * fy);
        for (let x = 0; x < n; x++) {
          const x0 = left[x]!;
          const x1 = x0 + 1 === period ? 0 : x0 + 1;
          const sx = blend[x]!;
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

const DROPS_SIZE = 256;
/** Width of a tile of droplets on the glass in millimetres. */
const DROPS_MM = 170;

/**
 * Tiling droplets. Red: height of the dome, 0 at its edge (0.25 is stored for that, lower is outside);
 * green and blue: slope to the right and up the glass (0.5 is flat); alpha: amount of fluid at which the
 * droplet appears.
 */
export function createDroplets(): Uint8Array {
  const n = DROPS_SIZE;
  const mm = DROPS_MM / n;
  const out = new Uint8Array(n * n * 4);
  for (let k = 0; k < out.length; k += 4) out.set([0, 128, 128, 255], k);
  const r = mulberry32(5);
  // Many fine ones from the first mist, fewer big ones that come together later.
  const sizes: [count: number, from: number, to: number, early: number, late: number][] = [
    [34, 4.6, 6.6, 0.3, 0.75],
    [130, 2.7, 4.2, 0.12, 0.6],
    [420, 1.2, 2.4, 0.02, 0.5],
  ];
  for (const [count, from, to, early, late] of sizes) {
    for (let k = 0; k < count; k++) {
      const [x, y] = [r() * n, r() * n];
      const radius = (from + (to - from) * r()) / mm;
      const appears = Math.round((early + (late - early) * r()) * 255);
      // Not quite round.
      const [a, b, c] = [0.3 * (r() - 0.5), 0.3 * (r() - 0.5), 0.35 * (r() - 0.5)];
      const reach = Math.ceil(radius * 1.6);
      for (let j = -reach; j <= reach; j++) {
        for (let i = -reach; i <= reach; i++) {
          const px = Math.floor(x) + i;
          const py = Math.floor(y) + j;
          const [dx, dy] = [(px + 0.5 - x) / radius, (py + 0.5 - y) / radius];
          const q = dx * dx * (1 + a) + dy * dy * (1 - a) + b * dx * dy + c * dx * dx * dy;
          const height = 0.25 + 0.75 * (1 - q);
          const at = ((((py % n) + n) % n) * n + (((px % n) + n) % n)) * 4;
          if (height * 255 <= out[at]!) continue;
          const limit = (v: number) => Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, v)));
          out[at] = height * 255;
          out[at + 1] = limit(dx);
          out[at + 2] = limit(dy);
          out[at + 3] = appears;
        }
      }
    }
  }
  return out;
}

function tile(data: Uint8Array, size: number): DataTexture {
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

type Rgb = [r: number, g: number, b: number];

/** Linear colours of the dirt. */
export const DIRT_COLORS: Record<'dust' | 'bugs' | 'rubber' | 'smear', Rgb> = {
  dust: [0.064, 0.061, 0.053],
  bugs: [0.17, 0.163, 0.13],
  rubber: [0.006, 0.0056, 0.005],
  smear: [0.085, 0.09, 0.085],
};

const f = (v: number) => v.toFixed(4);
const rgb = (c: Rgb) => `vec3( ${c.map(f).join(', ')} )`;
/** Size of the unrolled glass as the shader has it: it goes into the code, so that each glass has a program of its own. */
const sizeMm = () => `vec2( ${f(GLASS_UV_SIZE.u * 1000)}, ${f(GLASS_UV_SIZE.v * 1000)} )`;

const FUNCTIONS = `
uniform float hourDust;
uniform sampler2D dirtCells;
uniform sampler2D dirtNoise;
uniform sampler2D dirtWet;
uniform sampler2D dirtDrops;
// Slope of the film of water on the glass, to the right and up; bends the mirrored lights.
vec2 wetSlope = vec2( 0.0 );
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
// Bands and lines a cloth leaves in direction number k; they waver a little. Without the sign, so that
// numbers -8 and 8, both straight up, are the same picture.
vec2 streaks( vec2 mm, float k, float waver ) {
	float a = k * ${f(Math.PI / 16)};
	vec2 p = vec2( cos( a ) * mm.x + sin( a ) * mm.y, cos( a ) * mm.y - sin( a ) * mm.x );
	return texture2D( dirtNoise, ( abs( p ) + vec2( 0.0, 8.0 * waver ) ) / vec2( 3000.0, 190.0 ) ).gb - 0.5;
}
// One layer of dirt over what is there; rgb is weighted by alpha.
void dirtOver( inout vec4 glass, vec3 color, float alpha ) {
	glass = vec4( color * alpha, alpha ) + glass * ( 1.0 - alpha );
}
`;

/** The dirt's colour, opacity and dulling of the reflections, from the bottom layer to the top one. */
const code = () => `
	{
		vec2 mm = vUv * ${sizeMm()};
		// Turned, so that the lattice of the noise does not look like woven cloth.
		vec2 turned = mat2( 0.82, 0.57, -0.57, 0.82 ) * mm;
		vec4 n = texture2D( dirtNoise, turned / ${f(NOISE_MM)} );
		float patches = texture2D( dirtNoise, turned / 610.0 ).a - 0.5;
		// Long thin runs up the glass, along the airflow.
		float runs = texture2D( dirtNoise, mm / vec2( 95.0, 1300.0 ) ).r - 0.5;
		// Lines as thin as a hair, 2 to 3 cm long, along the airflow.
		float hairs = texture2D( dirtNoise, ( mm + vec2( 30.0 * patches + 0.8 * n.r, 0.0 ) ) / vec2( 120.0, 2600.0 ) + 0.37 ).b;
		vec4 cells = dirtAt( vUv + ( n.rg - 0.5 ) * 6.0 / ${sizeMm()} );

		// Fluid and soaking change softly, so one sample is enough.
		vec4 wet = texture2D( dirtWet, vUv + ( n.rg - 0.5 ) * 8.0 / ${sizeMm()} );
		// Streaks along the stroke that smeared. Turning the pattern by an angle that changes from place to
		// place would shear it, so it is drawn in 16 fixed directions and the two nearest ones are mixed: one
		// with an even number, one with an odd, each of them changing only where it does not show.
		vec2 stroke = wet.ba * 2.0 - 1.0;
		float turns = 0.5 * atan( stroke.y, stroke.x + 1e-5 ) / ${f(Math.PI / 16)};
		float even = 2.0 * floor( 0.5 * turns + 0.5 );
		float odd = 2.0 * floor( 0.5 * turns ) + 1.0;
		vec2 share = 1.0 - abs( turns - vec2( even, odd ) );
		vec2 wipes = ( share.x * streaks( mm, even, patches ) + share.y * streaks( mm, odd, patches ) ) / length( share );
		// Where crossing strokes cancel out there is no direction.
		wipes *= smoothstep( 0.35, 0.85, length( stroke ) );
		// Droplets grow from their middle and run together into a film where there is much fluid.
		vec4 drop = texture2D( dirtDrops, ( turned + 1.2 * n.rg ) / ${f(DROPS_MM)} );
		float grown = clamp( ( wet.r - 0.75 * drop.a ) * 4.0, 0.0, 1.0 );
		float bead = smoothstep( 0.0, 0.12, drop.r - 0.25 - 0.75 * ( 1.0 - grown ) ) * step( 0.01, wet.r );
		float film = smoothstep( 0.5, 0.95, wet.r + 0.5 * ( n.a - 0.5 ) );
		// Only the bigger ones still stand out of the film.
		bead *= mix( 1.0, smoothstep( 0.36, 0.5, drop.a ), film );
		float water = max( bead, film );
		// The dust between the droplets is damp as well.
		float damp = max( water, 0.85 * smoothstep( 0.05, 0.35, wet.r ) );
		vec2 dome = ( drop.gb * 2.0 - 1.0 ) * bead;
		wetSlope = vec2( 0.16 * patches + 0.02 * ( n.a - 0.5 ), 0.05 * ( n.a - 0.5 ) ) * film;
		// How far each type is loosened.
		float softDust = min( 1.0, wet.g / ${f(SOAK_NEED.dust)} );
		float softRubber = min( 1.0, wet.g / ${f(SOAK_NEED.rubber)} );
		float softBugs = min( 1.0, wet.g / ${f(SOAK_NEED.bugs)} );

		// A heavy uneven haze, never as fine as picture noise.
		float d = cells.r * max( 0.3, 1.0 + 0.5 * runs + 1.4 * patches + 0.5 * ( n.a - 0.5 ) + 0.25 * ( n.g - 0.5 ) );
		// Wet dust turns darker and lets more through.
		float dustA = 0.82 * ( 1.0 - exp( - 2.0 * d ) ) * ( 1.0 - 0.42 * damp ) * ( 1.0 - 0.15 * softDust * damp );
		// Rubber: small ragged flecks where there is much of it, a faint smudge around. No cloud of dots: that looks like mould.
		float r = cells.b;
		float flecks = smoothstep( 0.33, 0.45, r + 0.35 * ( 0.5 - n.b ) * smoothstep( 0.0, 0.2, r ) );
		float rubberA = max( 0.75 * flecks, 0.25 * smoothstep( 0.08, 0.4, r ) );
		// Dissolved, it is only a faint cloud.
		rubberA = mix( rubberA, 0.22 * smoothstep( 0.0, 0.7, r ), softRubber );
		// Bugs: a spray of specks around a tiny pale middle, thrown out in rays, and hair-thin lines above it.
		// The amount falls off from the middle, so its slope points there and tells the angle around it.
		float b = cells.g;
		// Turned from the screen onto the glass, so that the rays stay put when the camera moves.
		vec2 mx = dFdx( mm );
		vec2 my = dFdy( mm );
		vec2 slope = vec2( my.y * dFdx( b ) - mx.y * dFdy( b ), mx.x * dFdy( b ) - my.x * dFdx( b ) ) * sign( mx.x * my.y - mx.y * my.x );
		float angle = atan( slope.y, slope.x + 1e-6 );
		float rays = sin( angle * 5.0 + 40.0 * patches ) * 0.5 + sin( angle * 9.0 + 90.0 * patches ) * 0.5;
		float thick = b * ( 0.95 + 0.7 * rays );
		float spray = smoothstep( 0.9 - 0.5 * thick, 1.1 - 0.5 * thick, n.b );
		float lines = smoothstep( 0.78 - 0.3 * b, 0.9 - 0.3 * b, hairs );
		float bugA = smoothstep( 0.02, 0.12, b ) * max( max( 0.6 * spray, 0.65 * lines ), max( 0.22 * smoothstep( 0.05, 0.8, thick ), 0.8 * smoothstep( 1.0, 1.25, b + 0.5 * n.b ) ) );
		bugA = mix( bugA, 0.17 * smoothstep( 0.0, 0.8, b ), softBugs );
		// Smears: bands and fine lines side by side, as the edge of a cloth leaves them.
		float s = clamp( cells.a * ( 0.35 + 2.2 * wipes.x + 1.1 * wipes.y ), 0.0, 1.0 ) * ( 1.0 - 0.7 * softDust * damp );

		vec4 layers = vec4( diffuseColor.rgb * diffuseColor.a, diffuseColor.a );
		dirtOver( layers, hourDust * ${rgb(DIRT_COLORS.dust)} * ( 1.0 + 0.3 * patches ) * ( 1.0 - 0.4 * damp ), dustA );
		dirtOver( layers, hourDust * ${rgb(DIRT_COLORS.smear)}, 0.6 * s );
		dirtOver( layers, ${rgb(DIRT_COLORS.rubber)}, rubberA );
		dirtOver( layers, hourDust * ${rgb(DIRT_COLORS.bugs)}, bugA );
		// The far side of a droplet is dark.
		dirtOver( layers, vec3( 0.004 ), 0.4 * bead * smoothstep( 0.35, 1.0, length( dome ) ) );
		// Even a thin film takes the shine off the glass.
		float dirt = 1.0 - ( 1.0 - min( 1.0, 4.5 * dustA ) ) * ( 1.0 - rubberA ) * ( 1.0 - bugA ) * ( 1.0 - 0.5 * s );
		diffuseColor = vec4( layers.rgb / layers.a, layers.a );
		// A film shines over any dirt. Droplets hide the mirrored lights: bent in them, these would flicker.
		glassClean = max( pow( 1.0 - dirt, 3.0 ), 0.75 * film ) * ( 1.0 - 0.8 * bead );
		// The pit lights in each droplet: a small point towards them and their light gathered at the far edge.
		vec2 lit = mat2( 0.82, -0.57, 0.57, 0.82 ) * dome;
		totalEmissiveRadiance += vec3( 0.85, 0.93, 1.0 ) * bead * ( 0.3 * ( 1.0 - smoothstep( 0.05, 0.4, distance( lit, vec2( -0.3, 0.42 ) ) ) )
			+ 0.05 * smoothstep( 0.5, 0.9, dot( lit, vec2( 0.55, -0.83 ) ) ) );
	}`;

/** Tilts the normal by the slope of the water, so that the mirrored lights waver in it. */
const normal = () => `
	{
		vec2 mm = vUv * ${sizeMm()};
		vec2 mx = dFdx( mm );
		vec2 my = dFdy( mm );
		vec3 px = dFdx( - vViewPosition );
		vec3 py = dFdy( - vViewPosition );
		float turn = mx.x * my.y - mx.y * my.x;
		vec3 tilt = ( px * my.y - py * mx.y ) * wetSlope.x + ( py * mx.x - px * my.x ) * wetSlope.y;
		// Millimetres on the glass against metres in the scene. Seen edge-on, "turn" goes to 0.
		if ( abs( turn ) > 1e-6 ) normal = normalize( normal + tilt * 1000.0 / turn );
	}`;

/** Shader patch of the dirt; the glass has to be patched before (`patchGlass`). */
export function patchDirt(shader: Shader): void {
  patch(shader, 'void main() {', `${FUNCTIONS}\nvoid main() {`);
  patch(shader, '#include <color_fragment>', `#include <color_fragment>\n${code()}`);
  patch(shader, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal()}`);
}

/** Shows the grid on the glass, in the same draw call. `update` has to run before every frame. */
export interface DrawnDirt {
  update(): void;
  /** The same dirt on the glass of another car, of another shape perhaps; the former glass is left to its owner. */
  onto(glass: MeshStandardMaterial): void;
}

export function addDirt(first: MeshStandardMaterial, grid: DirtGrid): DrawnDirt {
  let textures = createDirtTextures(grid);
  const noise = tile(createNoise(), NOISE_SIZE);
  const drops = tile(createDroplets(), DROPS_SIZE);
  const patchOn = (glass: MeshStandardMaterial): void => {
    const clean = glass.onBeforeCompile;
    // Asks three.js for `vUv`, which it otherwise only passes on for its own textures.
    glass.defines = { ...glass.defines, USE_UV: '' };
    glass.onBeforeCompile = (shader, renderer) => {
      clean.call(glass, shader, renderer);
      shader.uniforms['dirtCells'] = { value: textures.dirt };
      shader.uniforms['dirtWet'] = { value: textures.wet };
      shader.uniforms['dirtDrops'] = { value: drops };
      shader.uniforms['hourDust'] = hour.hourDust;
      shader.uniforms['dirtNoise'] = { value: noise };
      patchDirt(shader);
    };
    // Three.js tells programs apart by the text of this function, which is the same for every glass.
    const key = `dirt ${sizeMm()}`;
    glass.customProgramCacheKey = () => key;
    glass.needsUpdate = true;
  };
  patchOn(first);
  return {
    update: () => textures.update(),
    onto(glass) {
      // A glass with another number of cells needs textures of its own.
      if (textures.dirt.image.width !== GRID_W || textures.dirt.image.height !== GRID_H) {
        textures.dirt.dispose();
        textures.wet.dispose();
        grid.clear();
        textures = createDirtTextures(grid);
      } else textures.clear();
      patchOn(glass);
      textures.update();
    },
  };
}
