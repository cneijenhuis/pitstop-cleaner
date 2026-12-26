import { Vector3 } from 'three';
import type { Matrix4 } from 'three';
import { CLOTH } from './hand-cloth.ts';
import type { ClothMesh } from './hand-cloth.ts';
import { newSurface, surfaceAt } from './glass-surface.ts';
import { openness } from './hand-glove.ts';
import { num, smoothNormals } from './hand-mesh.ts';
import type { Capsule } from './hand-skeleton.ts';
import { WIPE_CENTRE } from './hand-poses.ts';

/** The hand's shade on the flat cloth: a grid of this many cells of so many mm around the palm. */
const CELLS = 48;
const CELL = 6;

/** How the cloth lies on the glass. */
export interface Laid {
  /** Its middle (mm on the unrolled glass) and the turn of its long side from straight up (radians, anticlockwise). */
  x: number;
  y: number;
  turn: number;
  /** Turn of the hand on it, for the shade. */
  handTurn: number;
  /** The way of the hand from the corner (0) to the glass (1). */
  way: number;
  /** How far the cloth is spread: 0 bunched in the fist, 1 flat. */
  spread: number;
  /** Its size as drawn, over that of what is wiped. */
  scale: number;
}

/**
 * The cloth between its two shapes: bunched in the fist, and spread under the flat hand. On the windscreen
 * every vertex lies at its own millimetre of the unrolled glass, so the drawn outline is the wiped one, also
 * at the curved sides. No garbage per frame.
 */
export class ClothSheet {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly color: Float32Array;
  private readonly rest: Float32Array;
  private readonly restNormal: Float32Array;
  private readonly restColor: Float32Array;
  private readonly loose: Float32Array;
  private readonly flat: Float32Array;
  private readonly flatNormal: Float32Array;
  private readonly plain: Float32Array;
  private readonly shade = new Float32Array(CELLS * CELLS);
  private readonly surface = newSurface();
  private readonly aside = new Vector3();

  /** `hand` is the flat hand, which shades the spread cloth. */
  constructor(mesh: ClothMesh, hand: readonly Capsule[]) {
    // A right hand: mirrored in x.
    const mirror = (v: ArrayLike<number>) => Float32Array.from(v, (c, i) => (i % 3 ? c : -c));
    this.rest = mirror(mesh.pos);
    this.restNormal = mirror(mesh.nor);
    this.restColor = Float32Array.from(mesh.col);
    this.loose = Float32Array.from(mesh.loose);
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

  /** Back in the fist: normals and colours are the resting ones again. */
  settle(): void {
    this.normal.set(this.restNormal);
    this.color.set(this.restColor);
  }

  /** Swing the loose ends aside, in the hand's millimetres. */
  swing(to: Vector3): void {
    this.aside.copy(to);
  }

  /** The bunched cloth, in the hand's own millimetres. */
  hang(): void {
    const { rest, loose, position, aside } = this;
    for (let i = 0, v = 0; i < rest.length; i += 3, v++) {
      const w = loose[v]!;
      position[i] = rest[i]! + aside.x * w;
      position[i + 1] = rest[i + 1]! + aside.y * w;
      position[i + 2] = rest[i + 2]! + aside.z * w;
    }
  }

  /**
   * The cloth at work, in the space of the hands' camera (metres): `view` takes the car's space there, `held`
   * the hand's millimetres and `corner` those of the hand in its corner, from where the spread cloth travels to
   * the glass side by side with the hand.
   */
  lay(view: Matrix4, held: Matrix4, corner: Matrix4, laid: Laid): void {
    const v = view.elements;
    const h = held.elements;
    const g = corner.elements;
    const { way, spread } = laid;
    const scale = Math.hypot(h[0]!, h[1]!, h[2]!);
    const c = Math.cos(laid.turn);
    const s = Math.sin(laid.turn);
    const hc = Math.cos(laid.turn - laid.handTurn);
    const hs = Math.sin(laid.turn - laid.handTurn);
    const at = this.surface;
    const { rest, restNormal, restColor, flat, flatNormal, plain, position, normal, color, shade, loose, aside } = this;
    for (let i = 0; i < flat.length; i += 3) {
      const a = flat[i]!;
      const b = flat[i + 1]!;
      surfaceAt(laid.x + (a * c - b * s) * laid.scale, laid.y + (a * s + b * c) * laid.scale, flat[i + 2]! * laid.scale, at);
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

      // The same place under the hand, in its millimetres.
      const ha = a * hc - b * hs;
      const hb = a * hs + b * hc + WIPE_CENTRE;
      const hz = CLOTH.glass + CLOTH.slope * hb + flat[i + 2]!;
      const gi = ha / CELL + CELLS / 2;
      const gj = (hb - WIPE_CENTRE) / CELL + CELLS / 2;
      let light = 1;
      if (gi >= 0 && gj >= 0 && gi < CELLS - 1 && gj < CELLS - 1) {
        const i0 = Math.floor(gi);
        const j0 = Math.floor(gj);
        const n = j0 * CELLS + i0;
        const low = shade[n]! + (shade[n + 1]! - shade[n]!) * (gi - i0);
        const high = shade[n + CELLS]! + (shade[n + CELLS + 1]! - shade[n + CELLS]!) * (gi - i0);
        light = low + (high - low) * (gj - j0);
      }
      const w = loose[i / 3]!;
      const px = rest[i]! + aside.x * w;
      const py = rest[i + 1]! + aside.y * w;
      const pz = rest[i + 2]! + aside.z * w;
      let length = 0;
      for (let k = 0; k < 3; k++) {
        const bunched = h[k]! * px + h[4 + k]! * py + h[8 + k]! * pz + h[12 + k]!;
        const start = g[k]! * ha + g[4 + k]! * hb + g[8 + k]! * hz + g[12 + k]!;
        const glass = v[k]! * at.px + v[4 + k]! * at.py + v[8 + k]! * at.pz + v[12 + k]!;
        const flatNow = start + (glass - start) * way;
        position[i + k] = bunched + (flatNow - bunched) * spread;
        const n0 = (h[k]! * restNormal[i]! + h[4 + k]! * restNormal[i + 1]! + h[8 + k]! * restNormal[i + 2]!) / scale;
        const n1 = v[k]! * nx + v[4 + k]! * ny + v[8 + k]! * nz;
        const n = n0 + (n1 - n0) * spread;
        normal[i + k] = n;
        length += n * n;
        color[i + k] = restColor[i + k]! + (plain[i + k]! * light - restColor[i + k]!) * spread;
      }
      if (length < 0.01) normal[i + 2] = 1;
    }
  }
}
