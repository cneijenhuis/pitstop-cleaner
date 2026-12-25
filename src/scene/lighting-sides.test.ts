import { Box3, Mesh, Vector3 } from 'three';
import type { Scene, WebGLRenderer } from 'three';
import { expect, it, vi } from 'vitest';
import { createEnvironment } from './lighting.ts';
import { lightingFor } from './time-of-day.ts';

/** Where the lamps of each environment that was made stood, from left to right. */
const made = vi.hoisted(() => [] as number[][]);
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  PMREMGenerator: class {
    fromScene(env: Scene) {
      // All but the sky around them, which comes first.
      made.push(env.children.slice(1).map((panel) => new Box3().setFromObject(panel as Mesh).getCenter(new Vector3()).x));
      return { texture: {} };
    }
  },
}));

it('has the lamps of the reflections on the other side with the box', () => {
  const renderer = {} as WebGLRenderer;
  createEnvironment(renderer, lightingFor(1.5));
  createEnvironment(renderer, lightingFor(1.5), -1);
  const [usual, left] = made;
  expect(usual!.filter((x) => x !== 0).length).toBe(3);
  left!.forEach((x, i) => expect(x).toBeCloseTo(-usual![i]!));
});
