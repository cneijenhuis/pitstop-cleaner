import type { Paint, V3 } from '../../pit/paint.ts';

/** Three rows of lamps on a dark frame, one above the other: its corners from the lower left on, as one looks at it. */
export function lampBank(paint: Paint, lamps: Paint, corners: readonly [V3, V3, V3, V3]): void {
  paint.sign('lampBank', corners);
  const [a, b, c, d] = corners;
  // A little before it, towards whoever looks.
  const [ux, uz] = [b[0] - a[0], b[2] - a[2]];
  const long = Math.hypot(ux, uz);
  const at = (across: number, up: number): V3 => {
    const mix = (i: 0 | 1 | 2) => (a[i] + (b[i] - a[i]) * across) * (1 - up) + (d[i] + (c[i] - d[i]) * across) * up;
    return [mix(0) - (uz / long) * 0.12, mix(1), mix(2) + (ux / long) * 0.12];
  };
  for (let k = 0; k < 3; k++) {
    const [low, high] = [(k + 0.2) / 3, (k + 0.8) / 3];
    lamps.sign('plain', [at(0.04, low), at(0.96, low), at(0.96, high), at(0.04, high)], 1);
  }
}
