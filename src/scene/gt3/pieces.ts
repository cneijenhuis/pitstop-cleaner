import { BufferAttribute, BufferGeometry, Color } from 'three';
import type { V3 } from '../hand-mesh.ts';
import { gt3Pack } from './data.ts';
import type { PackedPart } from './pack.ts';

/* Parts of the packed mesh as geometries for the car's meshes. */

export function partOf(name: string): PackedPart {
  const part = gt3Pack().parts.get(name);
  if (!part) throw new Error(`no part ${name} in the packed mesh`);
  return part;
}

/** Its own colour at a vertex: how bright, from how much sky it sees and where it is. */
type Shade = (light: number, p: V3, n: V3) => number;

const soft: Shade = (light) => 0.25 + 0.75 * light;

/** Positions and normals without colours. */
export function shape(name: string): BufferGeometry {
  const { positions, normals, indices } = partOf(name);
  const g = new BufferGeometry();
  // Copies: whoever builds a car may move what it gets.
  g.setAttribute('position', new BufferAttribute(positions.slice(), 3));
  g.setAttribute('normal', new BufferAttribute(normals.slice(), 3));
  g.setIndex(new BufferAttribute(indices.slice(), 1));
  return g;
}

/** A part in one colour with its baked shade, indexed and without UVs, for the trim. */
export function piece(name: string, hex: number, shade: Shade = soft): BufferGeometry {
  const { positions: p, normals: n, light } = partOf(name);
  const c = new Color(hex);
  const colours = new Float32Array(p.length);
  for (let i = 0; i < light.length; i++) {
    const k = shade(light[i]!, [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!], [n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!]);
    colours.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  return shape(name).setAttribute('color', new BufferAttribute(colours, 3));
}
