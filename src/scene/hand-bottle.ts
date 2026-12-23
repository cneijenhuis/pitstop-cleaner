import { add, append, at, clamp01, gridMesh, mix, mul, norm, num, rawMesh, rgb, ringPoints, sub } from './hand-mesh.ts';
import type { Frame, RawMesh, V3 } from './hand-mesh.ts';
import { REGION } from './hand-skin.ts';

/**
 * Trigger spray bottle in mm. Bottle frame: origin in the middle of the base, +x where the nozzle
 * points, +y up, +z to the right of the nozzle (the thumb side for a left hand).
 */

/** Horizontal section of the bottle: height, half length along x, half width along z. */
type Section = [y: number, rx: number, rz: number];

const BODY: Section[] = [
  [0, 33, 28],
  [2.5, 37, 32],
  [8, 38.5, 33.5],
  [60, 39, 34],
  [104, 38, 33],
  [122, 35, 30],
  [137, 29, 25],
  [150, 22.5, 20.5],
  [162, 18.5, 17.8],
  [180, 16.8, 16.4],
  [196, 17, 16.6],
  [206, 17.4, 17.4],
];
const BODY_N = 2.4;
const COLLAR = { y0: 205, y1: 221, r: 18.6 };
/** Head stations from the riser up: height, back and front end along x, half width, roundness. */
const HEAD: [y: number, back: number, front: number, w: number, n: number][] = [
  [220, -16, 16, 16, 2],
  [222, -17.5, 17.5, 16.6, 2.2],
  [224, -18.5, 18, 15.6, 2.4],
  [230, -20, 20, 14.6, 2.6],
  [236, -26, 25, 14.2, 2.9],
  [242, -34.5, 32.5, 14.2, 3.1],
  [247, -40.5, 37.6, 14.6, 3.2],
  [250.5, -43, 38.6, 14.6, 3.2],
  [253, -43.5, 38.8, 14.2, 3.2],
  [258.5, -39.5, 38.4, 12.6, 3],
  [262, -32, 37.4, 9.5, 2.6],
  [263.5, -24, 35.5, 5, 2.2],
];
/** The roof slopes: the front of the head is higher than the finger rest at the back. */
const headShear = (y: number) => 0.13 * clamp01((y - 236) / 12);

export const NOZZLE_TIP: V3 = [58, 257, 0];
export const LIQUID_LEVEL = 92;

/** Trigger blade: middle line from the pivot down, relative to the pivot (x, y), at rest. */
export const TRIGGER_PIVOT: V3 = [34, 243, 0];
const BLADE: [x: number, y: number, halfWidth: number, halfThick: number][] = [
  [0, 3, 6, 4.5],
  [3.5, -8, 6.8, 4.6],
  [6.5, -20, 7, 3.9],
  [11.5, -31.5, 7, 3.4],
  [20, -40.5, 6.8, 3],
  [29.5, -45.5, 6.2, 2.6],
  [38.5, -48, 5, 2],
];
/** How far the trigger turns towards the neck when fully pulled (degrees). */
export const TRIGGER_TRAVEL = 24;

function section(y: number): { rx: number; rz: number; n: number } {
  if (y >= COLLAR.y0) return y <= COLLAR.y1 ? { rx: COLLAR.r, rz: COLLAR.r, n: 2 } : { rx: 14, rz: 13.6, n: 2 };
  let i = 0;
  while (i < BODY.length - 2 && y > (BODY[i + 1] as Section)[0]) i++;
  const a = BODY[i] as Section;
  const b = BODY[i + 1] as Section;
  const t = clamp01((y - a[0]) / (b[0] - a[0]));
  return { rx: num(a[1], b[1], t), rz: num(a[2], b[2], t), n: BODY_N };
}

/** Approximate signed distance to body, neck, collar and riser (negative inside). */
export function bottleDistance(p: V3): number {
  const s = section(p[1]);
  const r = Math.hypot(p[0], p[2]);
  if (r < 1e-6) return -Math.min(s.rx, s.rz);
  const g = ((Math.abs(p[0]) / s.rx) ** s.n + (Math.abs(p[2]) / s.rz) ** s.n) ** (1 / s.n);
  const d = r - r / g;
  // Above the riser starts the head.
  return p[1] > 232 ? Math.min(d, headDistance(p)) : d;
}

export function headDistance(p: V3): number {
  const y = p[1] - headShear(p[1]) * p[0];
  const first = HEAD[2] as (typeof HEAD)[number];
  const last = HEAD[HEAD.length - 1] as (typeof HEAD)[number];
  let i = 2;
  while (i < HEAD.length - 2 && y > (HEAD[i + 1] as (typeof HEAD)[number])[0]) i++;
  const a = HEAD[i] as (typeof HEAD)[number];
  const b = HEAD[i + 1] as (typeof HEAD)[number];
  const t = clamp01((y - a[0]) / (b[0] - a[0]));
  const back = num(a[1], b[1], t);
  const front = num(a[2], b[2], t);
  const dx = Math.max(back - p[0], p[0] - front);
  const dz = Math.abs(p[2]) - num(a[3], b[3], t);
  const dy = Math.max(first[0] - y, y - last[0]);
  const d = Math.max(dx, dz, dy);
  return d > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) : d;
}

/** Turn of the trigger about its pivot (radians about the bottle's z) for a pull of 0..1; negative is towards the neck. */
export const triggerTurn = (pull: number): number => (-pull * TRIGGER_TRAVEL * Math.PI) / 180;

/** Bottle point to the resting trigger's coordinates, for a pull of 0..1. */
function unpull(p: V3, pull: number): V3 {
  const a = -triggerTurn(pull);
  const x = p[0] - TRIGGER_PIVOT[0];
  const y = p[1] - TRIGGER_PIVOT[1];
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), p[2]];
}

/** Signed distance to the trigger blade at a pull of 0..1. */
export function triggerDistance(p: V3, pull: number): number {
  const q = unpull(p, pull);
  let best = Infinity;
  for (let i = 0; i < BLADE.length - 1; i++) {
    const a = BLADE[i] as (typeof BLADE)[number];
    const b = BLADE[i + 1] as (typeof BLADE)[number];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy);
    const along = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l;
    const across = ((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l;
    const t = clamp01(along / l);
    const ex = Math.max(0, -along, along - l);
    const ey = Math.abs(across) - num(a[3], b[3], t);
    const ez = Math.abs(q[2]) - num(a[2], b[2], t);
    const inside = Math.max(ey, ez);
    best = Math.min(best, ex === 0 && inside < 0 ? inside : Math.hypot(ex, Math.max(0, ey), Math.max(0, ez)));
  }
  return best;
}

const WHITE = rgb(0xe9edec);
const GREY = rgb(0xb9c2c4);
const ACCENT = rgb(0xf4b81c);
const ACCENT_DARK = rgb(0xc98f10);
const DARK = rgb(0x20262a);
const PLAIN: [number, number] = [(REGION.cloth[0] + REGION.cloth[2]) / 2, (REGION.cloth[1] + REGION.cloth[3]) / 2];
const plain = (): [number, number] => PLAIN;

const level = (y: number, x = 0): Frame => ({ o: [x, y, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] });

/** Close a ring with a fan (the ring's first point is repeated at its end). */
function capRing(m: RawMesh, ring: V3[], centre: V3, color: V3, down = false): void {
  const c = m.pos.length / 3;
  for (const p of [centre, ...ring]) {
    m.pos.push(...p);
    m.uv.push(...PLAIN);
    m.col.push(...color);
  }
  for (let k = 1; k < ring.length; k++) m.idx.push(...(down ? [c, c + k, c + k + 1] : [c, c + k + 1, c + k]));
}

/** The clear shell: neck, shoulder and body. */
export function bottleShell(seg = 20): RawMesh {
  const rings = BODY.map(([y, rx, rz]) => ringPoints(level(y), rx, rz, seg, BODY_N));
  const m = gridMesh(rings, plain, () => [1, 1, 1]);
  capRing(m, rings[0] as V3[], [0, 0, 0], [1, 1, 1], true);
  return m;
}

/** Opaque parts inside and on the bottle: liquid with its surface, dip tube, collar and head. */
export function bottleSolid(): RawMesh {
  const m = rawMesh();
  const LIQUID = rgb(0x2f86c9);
  const LIQUID_TOP = rgb(0x7cc4ea);
  const wall = 1.6;
  const ys = [1.5, 8, 60, LIQUID_LEVEL];
  const rings = ys.map((y) => {
    const s = section(y);
    return ringPoints(level(y), s.rx - wall, s.rz - wall, 16, BODY_N);
  });
  append(m, gridMesh(rings, plain, () => LIQUID));
  capRing(m, rings[rings.length - 1] as V3[], [0, LIQUID_LEVEL, 0], LIQUID_TOP);

  // Dip tube from the head to the front bottom corner, slightly bowed; only the part above the liquid shows.
  const tube: V3[][] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    tube.push(ringPoints({ ...level(num(86, 206, t)), o: [num(15, 1, t ** 0.8), num(86, 206, t), num(5, 0, t)] }, 3, 3, 6));
  }
  append(m, gridMesh(tube, plain, () => GREY));

  // Ribbed collar.
  const teeth = 28;
  const collar = [
    [COLLAR.y0, 0.93], [COLLAR.y0 + 1.5, 1], [COLLAR.y1 - 5, 1], [COLLAR.y1 - 3.5, 0.94], [COLLAR.y1, 0.93],
  ].map(([y, s], i) => ringPoints(level(y as number), COLLAR.r * (s as number), COLLAR.r * (s as number), teeth, 2, (a) => (i > 0 && i < 3 && Math.round((a / Math.PI / 2) * teeth) % 2 ? -0.05 : 0)));
  append(m, gridMesh(collar, plain, (i, k) => (i > 0 && i < 3 && k % 2 ? ACCENT_DARK : ACCENT)));

  // Head: riser flaring into a wedge with a finger rest at the back.
  const headRings = HEAD.map(([y, back, front, w, n]) =>
    ringPoints(level(y, (back + front) / 2), (front - back) / 2, w, 18, n).map((p): V3 => [p[0], p[1] + headShear(y) * p[0], p[2]]),
  );
  append(m, gridMesh(headRings, plain, () => WHITE));
  const top = HEAD[HEAD.length - 1] as (typeof HEAD)[number];
  const cx = (top[1] + top[2]) / 2;
  capRing(m, headRings[headRings.length - 1] as V3[], [cx, 263.8 + 0.13 * cx, 0], WHITE);

  // Nozzle cap: ribbed, with a dark outlet.
  const along = (x: number): Frame => ({ o: [x, NOZZLE_TIP[1], 0], x: [0, 0, 1], y: [1, 0, 0], z: [0, 1, 0] });
  const cap: [number, number][] = [[35, 7], [39, 7.2], [39.5, 8.6], [53, 8.1], [56, 6.6]];
  const capRings = cap.map(([x, r], i) => ringPoints(along(x), r, r, 16, 2.6, (a) => (i > 1 && i < 4 && Math.round((a / Math.PI / 2) * 16) % 2 ? -0.06 : 0)));
  append(m, gridMesh(capRings, plain, (i, k) => (i > 1 && i < 4 && k % 2 ? ACCENT_DARK : ACCENT)));
  const tip = ringPoints(along(56), 2.6, 2.6, 8);
  capRing(m, capRings[4] as V3[], [56, NOZZLE_TIP[1], 0], ACCENT);
  append(m, gridMesh([tip, tip.map((p) => add(p, [2, 0, 0]))], plain, () => DARK));
  capRing(m, tip.map((p) => add(p, [2, 0, 0])), NOZZLE_TIP, DARK);
  return m;
}

/** The trigger at rest, relative to its pivot. */
export function triggerMesh(): RawMesh {
  const rows = BLADE.map(([x, y, w, th], i) => {
    const a = BLADE[Math.max(0, i - 1)] as (typeof BLADE)[number];
    const b = BLADE[Math.min(BLADE.length - 1, i + 1)] as (typeof BLADE)[number];
    const down = norm(sub([b[0], b[1], 0], [a[0], a[1], 0]));
    // Frame: x along +z of the bottle, y up the blade, z out of the front face.
    const f: Frame = { o: [x, y, 0], x: [0, 0, 1], y: mul(down, -1), z: [-down[1], down[0], 0] };
    const pts: V3[] = (
      [[-1, -0.6], [-0.8, -1], [0.8, -1], [1, -0.6], [1, 0.75], [0.72, 1], [0, 0.72], [-0.72, 1], [-1, 0.75], [-1, -0.6]] as const
    ).map(([u, v]) => at(f, u * w, 0, v * th));
    return pts;
  }).reverse();
  const m = gridMesh(rows, plain, (_, k) => (k === 6 ? ACCENT_DARK : ACCENT), true);
  const n = rows.length - 1;
  const mid = (r: V3[]) => mix(r[1] as V3, r[5] as V3, 0.5);
  capRing(m, rows[0] as V3[], mid(rows[0] as V3[]), ACCENT, false);
  capRing(m, rows[n] as V3[], mid(rows[n] as V3[]), ACCENT, true);
  return m;
}
