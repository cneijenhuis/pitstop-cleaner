import { DataTexture, ShaderLib } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { generate } from '../dirt/generate.ts';
import { CELL_COUNT, DirtGrid, GLASS_CELLS, GLASS_MASK, GRID_H, GRID_W } from '../dirt/grid.ts';
import { SOAK_NEED } from '../dirt/soaking.ts';
import { createGlassMaterial, patchGlass } from './glass.ts';
import { DIRT_COLORS, addDirt, createDirtTextures, createDroplets, createNoise, patchDirt } from './windscreen-material.ts';

const emptyGrid = () => new DirtGrid(new Float32Array(CELL_COUNT).fill(1));
const shaderOf = () => {
  const shader = { fragmentShader: ShaderLib.physical.fragmentShader };
  patchGlass(shader);
  patchDirt(shader);
  return shader.fragmentShader;
};

describe('dirt texture', () => {
  it('holds every cell at its place, row 0 at the base, each type in its channel', () => {
    const grid = emptyGrid();
    const [i, j] = [45, 30];
    grid.set('dust', j * GRID_W + i, 0.2);
    grid.set('bugs', j * GRID_W + i, 1);
    grid.set('rubber', j * GRID_W + i, 0.4);
    grid.set('smear', j * GRID_W + i, 0.6);
    const { dirt: texture } = createDirtTextures(grid);
    const data = texture.image.data as Uint8Array;
    expect([texture.image.width, texture.image.height]).toEqual([GRID_W, GRID_H]);
    expect(texture.flipY).toBe(false);
    const k = (j * GRID_W + i) * 4;
    expect(Array.from(data.slice(k, k + 4))).toEqual([51, 255, 102, 153]);
    expect(data.reduce((sum, v) => sum + v, 0)).toBe(51 + 255 + 102 + 153);
  });

  it('carries the dirt on under the seal, so that it does not fade out before the visible edge', () => {
    const grid = emptyGrid();
    for (const c of GLASS_CELLS) grid.set('dust', c, 1);
    const { dirt: texture, update } = createDirtTextures(grid);
    const data = texture.image.data as Uint8Array;
    const beside = (c: number) => [-2, -1, 1, 2].flatMap((d) => [c + d, c + d * GRID_W]).filter((n) => n >= 0 && n < CELL_COUNT && !GLASS_MASK[n]);
    const rim = Array.from(GLASS_CELLS).filter((c) => c % GRID_W > 1 && c % GRID_W < GRID_W - 2).flatMap(beside);
    expect(rim.length).toBeGreaterThan(400);
    expect(rim.every((c) => data[c * 4] === 255)).toBe(true);
    expect(rim.every((c) => grid.dust[c] === 0)).toBe(true);
    // Wiped glass is clean up to the edge as well.
    for (const c of GLASS_CELLS) grid.set('dust', c, 0);
    update();
    expect(data.every((v) => v === 0)).toBe(true);
  });

  it('is sent to the graphics chip only when the grid changed', () => {
    const grid = generate(7, 0.6);
    const { dirt: texture, update } = createDirtTextures(grid);
    const first = texture.version;
    expect(first).toBeGreaterThan(0);
    for (let n = 0; n < 100; n++) update();
    expect(texture.version).toBe(first);
    grid.set('dust', 50 * GRID_W + 88, 0);
    update();
    update();
    expect(texture.version).toBe(first + 1);
  });

  it('keeps fluid and soak in a texture of their own, and sends only the one that changed', () => {
    const grid = generate(7, 0.6);
    const { dirt, wet, update } = createDirtTextures(grid);
    const [dirtFirst, wetFirst] = [dirt.version, wet.version];
    const c = 50 * GRID_W + 88;
    grid.set('fluid', c, 1);
    grid.set('soak', c, 0.4);
    update();
    const data = wet.image.data as Uint8Array;
    expect(Array.from(data.slice(c * 4, c * 4 + 2))).toEqual([255, 102]);
    expect(data.reduce((sum, v, k) => sum + (k % 4 < 2 ? v : 0), 0)).toBe(255 + 102);
    expect([dirt.version, wet.version]).toEqual([dirtFirst, wetFirst + 1]);
    grid.set('dust', c, 0);
    update();
    expect([dirt.version, wet.version]).toEqual([dirtFirst + 1, wetFirst + 1]);
  });
});

describe('dirt shader', () => {
  it('finds the pieces of three.js and of the glass it hangs on, in this order', () => {
    const f = shaderOf();
    const order = [
      'vec4 dirtAt(',
      'void main() {',
      'float glassClean = 1.0;',
      '#include <color_fragment>',
      'diffuseColor = vec4( layers.rgb',
      'glassClean = max(',
      '#include <normal_fragment_maps>',
      'normal = normalize( normal + tilt',
      'totalSpecular * glassClean',
    ].map((piece) => f.indexOf(piece));
    expect(order[0]).toBeGreaterThan(0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('gets its textures, and vUv, which three.js only declares on request', () => {
    const glass = createGlassMaterial();
    addDirt(glass, generate(7, 0.6));
    expect(glass.defines).toMatchObject({ STANDARD: '', USE_UV: '' });
    const shader = { uniforms: {}, fragmentShader: ShaderLib.physical.fragmentShader } as WebGLProgramParametersWithUniforms;
    glass.onBeforeCompile(shader, undefined as never);
    expect(shader.uniforms['dirtCells']!.value).toBeInstanceOf(DataTexture);
    for (const name of ['dirtNoise', 'dirtWet', 'dirtDrops']) expect(shader.uniforms[name]!.value).toBeInstanceOf(DataTexture);
    expect(shader.fragmentShader).toContain('glassTubes(');
  });

  it('has valid numbers and no red', () => {
    expect(shaderOf()).not.toMatch(/NaN|undefined|Infinity/);
    for (const [r, g] of Object.values(DIRT_COLORS)) expect(r).toBeLessThan(1.4 * g);
  });

  it('reads no more textures than needed: twelve per pixel', () => {
    expect(shaderOf().match(/texture2D\( dirtCells/g)).toHaveLength(4);
    // One of these is in streaks(), which is called twice: six noise reads per pixel.
    expect(shaderOf().match(/texture2D\( dirtNoise/g)).toHaveLength(5);
    expect(shaderOf().match(/(?<!vec2 )streaks\( mm/g)).toHaveLength(2);
    expect(shaderOf().match(/texture2D\( dirtWet/g)).toHaveLength(1);
    expect(shaderOf().match(/texture2D\( dirtDrops/g)).toHaveLength(1);
  });
});

describe('noise', () => {
  it('varies in every channel and joins at the edges of the tile', () => {
    const data = createNoise();
    const n = Math.sqrt(data.length / 4);
    const at = (x: number, y: number, c: number) => data[(((y + n) % n) * n + ((x + n) % n)) * 4 + c]!;
    for (let c = 0; c < 4; c++) {
      let [inside, seam, lo, hi] = [0, 0, 255, 0];
      for (let y = 0; y < n; y++) {
        for (let x = 1; x < n; x++) inside = Math.max(inside, Math.abs(at(x, y, c) - at(x - 1, y, c)));
        seam = Math.max(seam, Math.abs(at(0, y, c) - at(-1, y, c)));
        for (let x = 0; x < n; x++) [lo, hi] = [Math.min(lo, at(x, y, c)), Math.max(hi, at(x, y, c))];
      }
      expect(hi - lo).toBeGreaterThan(80);
      expect(seam).toBeLessThanOrEqual(inside);
    }
  });
});

describe('droplets', () => {
  it('come in different sizes, first few and then more with the fluid', () => {
    const data = createDroplets();
    const count = data.length / 4;
    /** Share of the glass under droplets that have appeared at this amount of fluid. */
    const covered = (fluid: number) => {
      let sum = 0;
      for (let k = 0; k < data.length; k += 4) if (data[k]! > 64 && data[k + 3]! <= fluid * 255) sum++;
      return sum / count;
    };
    expect(covered(0)).toBe(0);
    expect(covered(0.3)).toBeGreaterThan(0.03);
    expect(covered(1)).toBeGreaterThan(1.5 * covered(0.3));
    expect(covered(1)).toBeLessThan(0.6);
  });
});

describe('soaking', () => {
  it('loosens dust first and bugs last', () => {
    expect(SOAK_NEED.dust).toBeLessThan(SOAK_NEED.rubber);
    expect(SOAK_NEED.rubber).toBeLessThan(SOAK_NEED.bugs);
    expect(SOAK_NEED.bugs).toBe(1);
  });
});
