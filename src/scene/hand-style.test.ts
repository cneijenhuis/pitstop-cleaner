import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mesh, MeshStandardMaterial } from 'three';
import { parseHands } from './hand-style.ts';

// The canvas textures need a DOM.
vi.mock('./hand-textures.ts', () => ({ clothTextures: () => ({}), gloveTextures: () => ({}) }));

const IDLE = { aim: null, direction: { x: 1, y: 0 }, speed: 0, action: 'none' } as never;
const at = (action: string) => ({ aim: { x: 0, y: 0 }, direction: { x: 1, y: 0 }, speed: 0, action }) as never;

/** The hands as the address asks for them. */
async function handsOf(search: string) {
  vi.resetModules();
  vi.stubGlobal('location', { search });
  const { createHands } = await import('./hands.ts');
  const { CLOSED } = await import('./hand-glove.ts');
  const hands = createHands(null);
  const gloves = new Map<string, Mesh>();
  for (const side of ['left', 'right'] as const) {
    hands[side].traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh && (mesh.geometry.index?.count ?? 0) > 9000) gloves.set(side, mesh);
    });
  }
  /** How much of its arm the hand has lost, from the value the shader gets. */
  const gone = (side: string) => {
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: '', fragmentShader: '' };
    (gloves.get(side)!.material as MeshStandardMaterial).onBeforeCompile(shader as never, null as never);
    return shader.uniforms.gone!;
  };
  return { hands, gloves, gone, CLOSED };
}

afterEach(() => vi.unstubAllGlobals());

describe('the hands the address asks for', () => {
  it('reads only the two it knows', () => {
    expect(['', '?hands', '?hands=c', '?hands=A'].map(parseHands)).toEqual(['arm', 'arm', 'arm', 'arm']);
    expect(['?hands=a', '?debug&hands=b&seed=3'].map(parseHands)).toEqual(['a', 'b']);
  });

  it('leaves the usual gloves as they are', async () => {
    const { gloves } = await handsOf('');
    for (const mesh of gloves.values()) {
      expect(mesh.geometry.getAttribute('along')).toBeUndefined();
      expect((mesh.material as MeshStandardMaterial).transparent).toBe(false);
      expect(mesh.renderOrder).toBe(0);
    }
    expect(gloves.size).toBe(2);
  });

  it('closes the cuff of `a` only, and draws the arm before the hand', async () => {
    for (const [search, closes] of [['?hands=a', true], ['?hands=b', false]] as const) {
      const { gloves, CLOSED } = await handsOf(search);
      expect(gloves.size).toBe(2);
      for (const mesh of gloves.values()) {
        const along = mesh.geometry.getAttribute('along').array as Float32Array;
        expect(along.includes(CLOSED)).toBe(closes);
        const index = mesh.geometry.index!.array;
        expect(Math.max(along[index[0]!]!, along[index[1]!]!, along[index[2]!]!)).toBeGreaterThan(300);
      }
    }
  });

  it('takes the arm away within the fade and has it back at rest', async () => {
    const { hands, gone } = await handsOf('?hands=a');
    const { Matrix4 } = await import('three');
    const view = new Matrix4().makeTranslation(0, -1.2, 0.5);
    const [left, right] = [gone('left'), gone('right')];
    const step = (n: number, tool: 'cloth' | 'spray', tools: never) => {
      for (let i = 0; i < n; i++) {
        hands.use(1 / 60, tool, tools);
        hands.apply(1, view);
      }
    };
    step(5, 'cloth', IDLE);
    expect([left.value, right.value]).toEqual([0, 0]);
    step(5, 'cloth', at('wipe'));
    expect(right.value).toBeGreaterThan(0.5);
    step(5, 'cloth', at('wipe'));
    expect([left.value, right.value]).toEqual([0, 1]);
    step(60, 'cloth', IDLE);
    expect(right.value).toBe(0);
    step(10, 'spray', at('spray'));
    expect([left.value, right.value]).toEqual([1, 0]);
  });
});
