import type { Matrix4 } from 'three';
import type { ClothMesh } from './hand-cloth.ts';
import { newSurface, surfaceAt } from './glass-surface.ts';
import { openness } from './hand-glove.ts';
import { num, smoothNormals } from './hand-mesh.ts';
import type { Capsule } from './hand-skeleton.ts';
import { WIPE_CENTRE } from './hand-poses.ts';

/** The hand's shade on the flat cloth: a grid of this many cells of so many mm around the palm. */
const CELLS = 48;
const CELL = 6;

/**
 * The cloth between its two shapes: held under the resting hand, and pressed flat on the windscreen, where
 * every vertex lies at its own millimetre of the unrolled glass. So the drawn outline is the wiped one, also
 * at the curved sides. Vertices are written in the space of the hands' camera (metres); no garbage per frame.
 */
export class ClothSheet {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly color: Float32Array;
  private readonly rest: Float32Array;
  private readonly restNormal: Float32Array;
  private readonly restColor: Float32Array;
  private readonly flat: Float32Array;
  private readonly flatNormal: Float32Array;
  /** The rest colours without the shade of the resting hand. */
  private readonly plain: Float32Array;
  private readonly shade = new Float32Array(CELLS * CELLS);
  private readonly surface = newSurface();

  constructor(mesh: ClothMesh, hand: readonly Capsule[]) {
    // A right hand: mirrored in x.
    const mirror = (v: ArrayLike<number>) => Float32Array.from(v, (c, i) => (i % 3 ? c : -c));
    this.rest = mirror(mesh.pos);
    this.restNormal = mirror(mesh.nor);
    this.restColor = Float32Array.from(mesh.col);
    this.flat = mirror(mesh.flat);
    this.flatNormal = mirror(smoothNormals(mesh.flat, mesh.idx));
    this.plain = Float32Array.from(mesh.plain);
    this.position = this.rest.slice();
    this.normal = this.restNormal.slice();
    this.color = this.restColor.slice();
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const x = -(i - CELLS / 2) * CELL;
        const y = (j - CELLS / 2) * CELL + WIPE_CENTRE;
        this.shade[j * CELLS + i] = num(0.3, 1, openness([x, y, -30], [0, 0, 1], hand));
      }
    }
  }

  /** Back in the hand: the vertices are the hand's own again. */
  hold(): void {
    this.position.set(this.rest);
    this.normal.set(this.restNormal);
    this.color.set(this.restColor);
  }

  /**
   * Lay the cloth with its middle at (x, y) mm on the glass, its long side turned by `turn` from straight up
   * (radians, anticlockwise), `amount` of the way from the hand (`held`: cloth to camera). `handTurn` is that
   * of the hand on it, for its shade. `view` takes the car's space to the camera's.
   */
  lay(view: Matrix4, held: Matrix4, x: number, y: number, turn: number, handTurn: number, amount: number): void {
    const v = view.elements;
    const h = held.elements;
    const scale = Math.hypot(h[0]!, h[1]!, h[2]!);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const hc = Math.cos(turn - handTurn);
    const hs = Math.sin(turn - handTurn);
    const at = this.surface;
    const { rest, restNormal, restColor, flat, flatNormal, plain, position, normal, color, shade } = this;
    for (let i = 0; i < flat.length; i += 3) {
      const a = flat[i]!;
      const b = flat[i + 1]!;
      surfaceAt(x + a * c - b * s, y + a * s + b * c, flat[i + 2]!, at);
      // Normal of the flat cloth, turned onto the glass: right = up x normal.
      const rx = at.uy * at.nz - at.uz * at.ny;
      const ry = at.uz * at.nx - at.ux * at.nz;
      const rz = at.ux * at.ny - at.uy * at.nx;
      const nr = flatNormal[i]! * c - flatNormal[i + 1]! * s;
      const nu = flatNormal[i]! * s + flatNormal[i + 1]! * c;
      const nn = flatNormal[i + 2]!;
      const nx = rx * nr + at.ux * nu + at.nx * nn;
      const ny = ry * nr + at.uy * nu + at.ny * nn;
      const nz = rz * nr + at.uz * nu + at.nz * nn;

      const gi = (a * hc - b * hs) / CELL + CELLS / 2;
      const gj = (a * hs + b * hc) / CELL + CELLS / 2;
      let light = 1;
      if (gi >= 0 && gj >= 0 && gi < CELLS - 1 && gj < CELLS - 1) {
        const i0 = Math.floor(gi);
        const j0 = Math.floor(gj);
        const g = j0 * CELLS + i0;
        const low = shade[g]! + (shade[g + 1]! - shade[g]!) * (gi - i0);
        const high = shade[g + CELLS]! + (shade[g + CELLS + 1]! - shade[g + CELLS]!) * (gi - i0);
        light = low + (high - low) * (gj - j0);
      }
      for (let k = 0; k < 3; k++) {
        const held0 = h[k]! * rest[i]! + h[4 + k]! * rest[i + 1]! + h[8 + k]! * rest[i + 2]! + h[12 + k]!;
        const laid = v[k]! * at.px + v[4 + k]! * at.py + v[8 + k]! * at.pz + v[12 + k]!;
        position[i + k] = held0 + (laid - held0) * amount;
        const n0 = (h[k]! * restNormal[i]! + h[4 + k]! * restNormal[i + 1]! + h[8 + k]! * restNormal[i + 2]!) / scale;
        const n1 = v[k]! * nx + v[4 + k]! * ny + v[8 + k]! * nz;
        normal[i + k] = n0 + (n1 - n0) * amount;
        color[i + k] = restColor[i + k]! + (plain[i + k]! * light - restColor[i + k]!) * amount;
      }
    }
  }
}
