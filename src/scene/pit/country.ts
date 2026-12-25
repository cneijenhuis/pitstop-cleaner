import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { mulberry32 } from '../../dirt/random.ts';
import { around } from '../../round/bends.ts';
import type { Lane } from '../../track/lane.ts';
import type { Paint } from './paint.ts';

/*
 * The country around a pit lane, in the world and not along the lane: ground on a grid, and trees of a few faces each that
 * are turned towards our box.
 */

/** The place along the lane that is nearest to (x, z), and how far to the side of `middle`, positive towards the garages. */
export function sideOf({ entry, exit }: Lane, middle: number, from: number, to: number): (x: number, z: number) => { way: number; off: number } {
  const line: { x: number; z: number; way: number; dx: number; dz: number }[] = [];
  const at = (way: number) => around(way < 0 ? exit : entry, middle, way);
  for (let way = from; way <= to; way += 4) {
    const [x, z] = at(way);
    const [x1, z1] = at(way + 0.5);
    const long = Math.hypot(x1 - x, z1 - z);
    line.push({ x, z, way, dx: (x1 - x) / long, dz: (z1 - z) / long });
  }
  return (x, z) => {
    let best = Infinity;
    let found = line[0]!;
    for (const p of line) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < best) [best, found] = [d, p];
    }
    const ahead = (x - found.x) * found.dx + (z - found.z) * found.dz;
    const across = (x - found.x) * found.dz - (z - found.z) * found.dx;
    return { way: found.way + Math.max(-4, Math.min(4, ahead)), off: Math.sign(across) * Math.sqrt(best) };
  };
}

/** Open ground as far as `reach` from our box, of cells `cell` wide. `ground` gives its height and where the woods are (above -4). */
export function land(paint: Paint, reach: number, cell: number, ground: (x: number, z: number) => { y: number; wood: number }, [meadow, earth, floor]: readonly [Color, Color, Color]): void {
  const n = Math.ceil(reach / cell) * 2;
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const random = mulberry32(3);
  const c = new Color();
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const [x, z] = [(i - n / 2) * cell, (j - n / 2) * cell];
      const { y, wood } = ground(x, z);
      position.push(x, y, z);
      c.copy(wood > -4 ? floor : random() < 0.18 ? earth : meadow).multiplyScalar(0.85 + 0.3 * random());
      colour.push(c.r, c.g, c.b);
      if (!i || !j || Math.hypot(x - cell / 2, z - cell / 2) > reach + cell) continue;
      const a = j * (n + 1) + i;
      index.push(a - n - 2, a - 1, a - n - 1, a - n - 1, a - 1, a);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  paint.solid(g, 0xffffff);
  g.setAttribute('color', new Float32BufferAttribute(colour, 3));
}

const CONIFER = [new Color(0x1d2e1c), new Color(0x263a22), new Color(0x1a2a20)];
const LEAVES = [new Color(0x3a5427), new Color(0x46602b), new Color(0x31492a), new Color(0x556a30)];

/** Collects trees, which become one piece. */
export class Grove {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly random: () => number) {}

  private corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color, light: number): number {
    const l = Math.hypot(nx, ny, nz);
    this.position.push(x, y, z);
    this.normal.push(nx / l, ny / l, nz / l);
    this.colour.push(c.r * light, c.g * light, c.b * light);
    return this.position.length / 3 - 1;
  }

  /** A tree `size` metres high, whose foot is in the ground at `y`. */
  tree(x: number, y: number, z: number, size: number, conifer: boolean): void {
    const { random, index } = this;
    const far = Math.hypot(x, z);
    // Towards our box, and to the side.
    const [fx, fz] = [-x / far, -z / far];
    const [sx, sz] = [fz, -fx];
    if (conifer) {
      const c = CONIFER[Math.floor(random() * 3)]!;
      const w = size * (0.17 + 0.05 * random());
      const top = this.corner(x, y + size, z, fx, 0.7, fz, c, 1.5);
      const mid = this.corner(x + fx * w, y, z + fz * w, fx, 0.3, fz, c, 0.6);
      const a = this.corner(x - sx * w, y, z - sz * w, -sx + 0.4 * fx, 0.3, -sz + 0.4 * fz, c, 0.75);
      const b = this.corner(x + sx * w, y, z + sz * w, sx + 0.4 * fx, 0.3, sz + 0.4 * fz, c, 0.75);
      index.push(a, mid, top, mid, b, top);
      return;
    }
    const c = LEAVES[Math.floor(random() * 4)]!;
    const w = size * (0.42 + 0.12 * random());
    // Far away without the bulge in its middle.
    const flat = far > 120;
    const centre = flat ? -1 : this.corner(x + fx * w * 0.7, y + size * 0.62, z + fz * w * 0.7, fx, 0.6, fz, c, 1.15);
    const ring: number[] = [];
    for (const [side, up, light] of [[-0.75, 0, 0.45], [0.75, 0, 0.45], [1, 0.5, 0.85], [0.55, 0.92, 1.25], [-0.45, 1, 1.3], [-1, 0.55, 0.9]] as const) {
      const r = 0.88 + 0.24 * random();
      ring.push(this.corner(x + sx * w * side * r, y + size * up * r, z + sz * w * side * r, side * sx + 0.5 * fx, up, side * sz + 0.5 * fz, c, light));
    }
    if (flat) for (let k = 2; k < 6; k++) index.push(ring[0]!, ring[k - 1]!, ring[k]!);
    else for (let k = 0; k < 6; k++) index.push(centre, ring[k]!, ring[(k + 1) % 6]!);
  }

  plant(paint: Paint): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    g.setIndex(this.index);
    paint.solid(g, 0xffffff);
    g.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
  }
}
