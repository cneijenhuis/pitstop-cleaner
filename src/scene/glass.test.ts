import { ShaderLib } from 'three';
import { expect, it } from 'vitest';
import { dropHighlight } from './glass.ts';

it('drops the highlight of the lamps on the glass in the shader three.js really uses', () => {
  const shader = { fragmentShader: ShaderLib.physical.fragmentShader };
  dropHighlight(shader);
  // The patch hangs on an include of three.js: a renamed one would silently bring the white spot back.
  expect(shader.fragmentShader).toContain('reflectedLight.directSpecular = vec3( 0.0 )');
});
