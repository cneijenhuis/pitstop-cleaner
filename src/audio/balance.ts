/*
 * How loud the groups are against the tools, and how they step back while a tool is used. Character and
 * balance are to be judged by ear: the constants are here.
 */

/** Gain of each group, before the master volume. */
export const GROUPS = { background: 0.085, cars: 0.155, own: 0.45 };
/** Gain of the crew's cheer for a trophy, before the master volume. */
export const CHEER = 0.32;
/** Gain of background and passing cars while a tool is used, as a share of the above. */
export const DUCK = { background: 0.65, cars: 0.6 };
/** A tool counts as in use this long after its last action (s): squirts must not make the rest pump. */
export const DUCK_HOLD = 0.8;

/** The limiter leaves everything below the knee alone and lets nothing past the ceiling. */
export const KNEE = 0.7;
export const CEILING = 0.97;

/** The limiter's curve over inputs from -1 to 1. */
export function limiterCurve(points = 4097): Float32Array<ArrayBuffer> {
  const out = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a <= KNEE ? a : KNEE + (CEILING - KNEE) * Math.tanh((a - KNEE) / (CEILING - KNEE));
    out[i] = Math.sign(x) * y;
  }
  return out;
}
