import { Float32BufferAttribute } from 'three';
import type { BufferGeometry } from 'three';
import { join, paint, sheet, tube } from './cockpit-mesh.ts';
import type { Shade } from './cockpit-mesh.ts';
import { splitBy } from './cut.ts';
import type { Field } from './cut.ts';
import { limb } from './geo.ts';
import { add, norm, step } from './hand-mesh.ts';
import type { V3 } from './hand-mesh.ts';

/*
 * An original closed helmet around the driver's eyes. All positions are relative to the point `eye`
 * given in the head's coordinates; the driver looks along -z.
 */

const WHITE = 0xf6f3ea;
const TEAL = 0x0fa3a8;
const YELLOW = 0xf7bd28;
const DARK = 0x1a1f22;
const VISOR = 0x24414c;

/** Half width, height above and below the middle, length to the front and to the back. */
const SIZE = { w: 0.124, up: 0.136, down: 0.13, front: 0.15, back: 0.166 };
/** From the eyes to the middle of the shell: the visor lies 2 cm in front of the eyes. */
const MIDDLE: V3 = [0, 0, SIZE.front - 0.02];
const BOTTOM = -0.112;

/** The driver has the chin up and looks at the player on the hood: turns a finished part about the eyes. */
const nod = (g: BufferGeometry, [x, y, z]: V3): BufferGeometry => g.translate(-x, -y, -z).rotateX(0.2).translate(x, y, z);

/** Shell point relative to its middle: `a` around it (0 front, positive to the driver's right), `e` up. */
function shell(a: number, e: number, lift = 0): V3 {
  const [dx, dy, dz] = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
  const n = 2.3;
  const k = (Math.abs(dx) ** n + Math.abs(dy) ** n + Math.abs(dz) ** n) ** (-1 / n) + lift / 0.14;
  let x = SIZE.w * dx * k;
  let y = (dy > 0 ? SIZE.up : SIZE.down) * dy * k;
  let z = (dz < 0 ? SIZE.front : SIZE.back) * dz * k;
  const low = step(-0.01, -0.12, y);
  x *= 1 - 0.13 * low; // the jaw is narrower than the crown
  if (z < 0) z -= 0.012 * step(-0.015, -0.05, y) * (1 - step(-0.075, -0.13, y)) * (1 - step(0, 0.09, Math.abs(x)));
  else z *= 1 - 0.2 * low;
  y = Math.max(BOTTOM, y);
  return [x, y, z];
}

/** Brighter on top, darker under the chin and towards the back. */
const shade = (eye: V3): Shade => (p, n) => 1.15 + 0.6 * step(-0.12, 0.02, p[1] - eye[1]) + 0.15 * n[1];

/** Rounded patch over the eye opening; `grow` enlarges it, `lift` raises it off the shell. */
function eyePatch(eye: V3, grow: number, lift: number, cols: number, rows: number, band: [number, number] = [-1, 1]): BufferGeometry {
  const normals: number[] = [];
  const at = (u: number, v: number): V3 => {
    // A square grid pulled into a rounded rectangle, narrower towards the sides.
    const m = Math.max(Math.abs(u), Math.abs(v));
    const k = m ? m / (Math.abs(u) ** 5 + Math.abs(v) ** 5) ** (1 / 5) : 1;
    const a = u * k * (1.32 + grow * 0.5);
    const e = 0.02 + v * k * (0.335 + grow) * (1 - 0.32 * (u * k) ** 2);
    const p = shell(a, e, lift);
    // Normals of a plain ellipsoid: the shell is flatter in front, which would break up the reflections.
    normals.push(...norm([p[0] / SIZE.w ** 2, p[1] / SIZE.up ** 2, p[2] / SIZE.front ** 2]));
    return add(add(eye, MIDDLE), p);
  };
  const grid = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: cols + 1 }, (_, i) => at((2 * i) / cols - 1, band[0] + ((band[1] - band[0]) * j) / rows)),
  );
  const g = sheet(grid, false, true);
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  return g;
}

/** Helmet without its visor: shell with its paint, visor seal, vents, neck and chin strap. */
export function headGeometry(eye: V3): BufferGeometry {
  const [cols, rows] = [28, 14];
  const middle = add(eye, MIDDLE);
  const grid = Array.from({ length: rows + 1 }, (_, j) => {
    const e = -1.2 + (j / rows) * (1.2 + Math.PI / 2); // open at the bottom, around the neck
    return Array.from({ length: cols }, (_, i) => add(middle, shell((i / cols) * Math.PI * 2, e)));
  });
  let rest: BufferGeometry = sheet(grid, true, true).toNonIndexed();
  const light = shade(eye);
  const parts: BufferGeometry[] = [];
  /** Paints everything where the field is positive and carries on with the remainder. */
  const mark = (hex: number, f: Field) => {
    const { inside, outside } = splitBy(rest, (x, y, z) => f(x - middle[0], y - middle[1], z - middle[2]));
    if (inside.getAttribute('position').count) parts.push(paint(inside, hex, light));
    rest = outside;
  };
  /** The lower paint line: rises from the chin to the back of the head. */
  const line = (z: number) => -0.04 + 0.42 * z;
  mark(TEAL, (_, y, z) => line(z) - y);
  mark(YELLOW, (_, y, z) => line(z) + 0.011 - y);
  mark(TEAL, (x) => 0.02 - Math.abs(x));
  mark(YELLOW, (x) => 0.028 - Math.abs(x));
  parts.push(paint(rest, WHITE, light));

  parts.push(paint(eyePatch(eye, 0.06, 0.002, 14, 6), DARK, () => 1));
  // Vents in the chin, and the visor's pivots.
  const dent = (a: number, e: number, w: number) => {
    const [p, q] = [shell(a - w, e, 0.001), shell(a + w, e, 0.001)].map((v) => add(middle, v)) as [V3, V3];
    return paint(tube([p, q], 0.0065, 6, [0, 1, 0]), DARK, () => 1);
  };
  parts.push(dent(-0.2, -0.56, 0.11), dent(0.2, -0.56, 0.11));
  for (const s of [-1, 1]) {
    const [p, q] = [shell(s * 1.42, 0.03, 0.001), shell(s * 1.42, 0.03, 0.01)].map((v) => add(middle, v)) as [V3, V3];
    parts.push(paint(limb(p, q, 0.017, 10), DARK, () => 1));
  }
  // The dark balaclava between helmet and collar.
  parts.push(paint(limb(add(middle, [0, BOTTOM - 0.03, 0.01]), add(middle, [0, BOTTOM + 0.004, 0.01]), 0.056, 14), DARK, () => 0.3));
  return nod(join(parts), eye);
}

/** The visor: dark and glossy, with a coloured sun strip along its top. */
export function visorGeometry(eye: V3): BufferGeometry {
  return nod(join([
    // A lighter band across the middle: the sky in the visor. It keeps the visor from melting into the dark cockpit.
    paint(eyePatch(eye, 0, 0.006, 18, 8, [-1, 0.7]), VISOR, (p) => { const h = (p[1] - eye[1] - 0.012) / 0.02; return 1 + 7 * Math.exp(-h * h); }),
    paint(eyePatch(eye, 0, 0.006, 18, 1, [0.7, 1]), TEAL, () => 1.5),
  ]), eye);
}
