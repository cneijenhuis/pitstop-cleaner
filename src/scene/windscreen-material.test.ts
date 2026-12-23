import { DataTexture, ShaderLib } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { generate } from '../dirt/generate.ts';
import { CELL_COUNT, DirtGrid, GLASS_CELLS, GLASS_MASK, GRID_H, GRID_W } from '../dirt/grid.ts';
import { DIRT_LOOKS } from './dirt-looks.ts';
import type { DirtLook } from './dirt-looks.ts';
import { createGlassMaterial, patchGlass } from './glass.ts';
import { addDirt, createDirtTexture, createNoise, patchDirt } from './windscreen-material.ts';

const emptyGrid = () => new DirtGrid(new Float32Array(CELL_COUNT).fill(1));
const shaderOf = (look?: DirtLook) => {
  const shader = { fragmentShader: ShaderLib.physical.fragmentShader };
  patchGlass(shader);
  patchDirt(shader, look);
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
    const { texture } = createDirtTexture(grid);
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
    const { texture, update } = createDirtTexture(grid);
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
    const { texture, update } = createDirtTexture(grid);
    const first = texture.version;
    expect(first).toBeGreaterThan(0);
    for (let n = 0; n < 100; n++) update();
    expect(texture.version).toBe(first);
    grid.set('dust', 50 * GRID_W + 88, 0);
    update();
    update();
    expect(texture.version).toBe(first + 1);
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
      'glassClean = pow(',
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
    expect(shader.uniforms['dirtNoise']!.value).toBeInstanceOf(DataTexture);
    expect(shader.fragmentShader).toContain('glassTubes(');
  });

  it.each(Object.entries(DIRT_LOOKS))('look %s has valid numbers and no red', (_, look: DirtLook) => {
    expect(shaderOf(look)).not.toMatch(/NaN|undefined|Infinity/);
    for (const [r, g] of [look.dust.color, look.rubber.color, look.smear.color, look.bugs.color, look.bugs.rim, look.bugs.coreColor]) {
      expect(r).toBeLessThan(1.4 * g);
    }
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
