import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';

const SEG = 20;
/** Rings of a soft spot: share of the radius, brightness. */
const RINGS = [[0.12, 1], [0.3, 0.38], [0.6, 0.1], [1, 0]] as const;

/** The glare of both headlights and their light on the road, so that one sees the car come. One additive mesh. */
export function createHeadlights() {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  /** A spot around (x, y, z), spanned by `rx` along x and by either `ry` along y or `rz` along z. */
  const spot = (x: number, y: number, z: number, rx: number, ry: number, rz: number, strength: number) => {
    const first = position.length / 3;
    const add = (r: number, a: number, light: number) => {
      position.push(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r, z + Math.sin(a) * rz * r);
      color.push(light * strength, light * strength * 0.9, light * strength * 0.72);
    };
    add(0, 0, 1);
    for (const [r, light] of RINGS) for (let k = 0; k < SEG; k++) add(r, (k / SEG) * Math.PI * 2, light);
    for (let k = 0; k < SEG; k++) {
      const next = (k + 1) % SEG;
      index.push(first, first + 1 + k, first + 1 + next);
      for (let ring = 1; ring < RINGS.length; ring++) {
        const a = first + 1 + (ring - 1) * SEG;
        const b = a + SEG;
        index.push(a + k, b + k, b + next, a + k, b + next, a + next);
      }
    }
  };
  for (const x of [-0.72, 0.72]) {
    spot(x, 0.5, -2.4, 0.75, 0.75, 0, 1.6);
    spot(x * 1.1, 0.014, -6.2, 1.3, 0, 3.6, 0.16);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, side: DoubleSide, forceSinglePass: true });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'headlights';
  mesh.visible = false;
  return {
    mesh,
    /** 0 off, 1 full. Off costs no draw call. */
    shine(strength: number): void {
      mesh.visible = strength > 0;
      material.color.setScalar(strength);
    },
  };
}
