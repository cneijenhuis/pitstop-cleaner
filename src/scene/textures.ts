import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';

/** Livery colours: deep teal and warm yellow on dark grey. No red anywhere. */
export const LIVERY = {
  teal: '#0c6a72',
  tealDark: '#084a52',
  yellow: '#e0a410',
  grey: '#232a2e',
  white: '#e9eef0',
  number: '27',
};

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2d canvas unavailable');
  return [c, ctx];
}

function finish(c: HTMLCanvasElement, anisotropy = 4): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.minFilter = LinearMipmapLinearFilter;
  return t;
}

/** Race number roundel of radius `r` (pixels), turned by `rot`. */
function roundel(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot = 0): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = LIVERY.grey;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = LIVERY.yellow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = LIVERY.grey;
  ctx.font = `800 ${Math.round(r * 1.15)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(LIVERY.number, 0, r * 0.06);
  ctx.restore();
}

/**
 * The livery is one atlas texture. Each lofted body part has a panel in it, addressed in surface
 * coordinates: `g` is the girth in metres from the part's top centre line (positive on its +x side,
 * or on its outer side for mirrored fender pods) and `z` runs along the car. A stripe at a constant
 * `g` therefore follows the surface, and lengths keep their proportions everywhere.
 */
export interface Panel {
  g0: number;
  g1: number;
  z0: number;
  z1: number;
  /** Top-left corner in atlas pixels. */
  x: number;
  y: number;
}

export const ATLAS_SIZE = 1024;
/** Atlas pixels per metre of surface. */
export const ATLAS_SCALE = 150;

export const PANELS = {
  tub: { g0: -1.3, g1: 1.3, z0: -2.4, z1: 0.9, x: 0, y: 0 },
  canopy: { g0: -1.2, g1: 1.2, z0: -1.15, z1: 1.25, x: 0, y: 500 },
  engine: { g0: -1.1, g1: 1.1, z0: -0.1, z1: 2.4, x: 395, y: 0 },
  rearFender: { g0: -0.85, g1: 0.85, z0: -0.3, z1: 2.42, x: 730, y: 0 },
  frontFender: { g0: -0.85, g1: 0.85, z0: -2.42, z1: -0.3, x: 730, y: 412 },
  sidepod: { g0: -0.7, g1: 0.7, z0: -0.8, z1: 2.42, x: 395, y: 380 },
  lip: { g0: -1.2, g1: 1.2, z0: -2.42, z1: -1.65, x: 0, y: 870 },
} satisfies Record<string, Panel>;
export type PanelName = keyof typeof PANELS;

/** Solid colour swatches for parts that need one colour only. */
export const SWATCHES = { teal: 0, tealDark: 1, grey: 2, yellow: 3, carbon: 4 } as const;
export type Swatch = keyof typeof SWATCHES;
const SWATCH_X = 620;
const SWATCH_Y = 960;
const SWATCH_SIZE = 40;

/** Atlas UV for a surface point of a panel (v = 1 is the top row of the canvas). */
export function panelUv(p: Panel, g: number, z: number): [number, number] {
  const gc = Math.min(p.g1, Math.max(p.g0, g));
  const zc = Math.min(p.z1, Math.max(p.z0, z));
  return [(p.x + (gc - p.g0) * ATLAS_SCALE) / ATLAS_SIZE, 1 - (p.y + (zc - p.z0) * ATLAS_SCALE) / ATLAS_SIZE];
}

/** UV of the middle of a swatch. */
export function swatchUv(s: Swatch): [number, number] {
  const k = SWATCHES[s];
  return [(SWATCH_X + (k + 0.5) * SWATCH_SIZE) / ATLAS_SIZE, 1 - (SWATCH_Y + SWATCH_SIZE / 2) / ATLAS_SIZE];
}

/**
 * Where a panel's surface crosses the livery's waterline: for each z, the girth of the crossing on
 * the +x (`pos`) and -x (`neg`) side. Below it the body is dark grey with a yellow pinstripe on top.
 */
export interface Waterline {
  z: number;
  pos: number;
  neg: number;
}

export function createLiveryTexture(waterlines: Partial<Record<PanelName, Waterline[]>>): CanvasTexture {
  const [c, ctx] = canvas(ATLAS_SIZE, ATLAS_SIZE);
  ctx.fillStyle = LIVERY.grey;
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const S = ATLAS_SCALE;
  const swatchColours = [LIVERY.teal, LIVERY.tealDark, LIVERY.grey, LIVERY.yellow, '#121516'];
  swatchColours.forEach((col, k) => {
    ctx.fillStyle = col;
    ctx.fillRect(SWATCH_X + k * SWATCH_SIZE, SWATCH_Y, SWATCH_SIZE, SWATCH_SIZE);
  });

  for (const name of Object.keys(PANELS) as PanelName[]) {
    const p: Panel = PANELS[name];
    const X = (g: number) => p.x + (g - p.g0) * S;
    const Y = (z: number) => p.y + (z - p.z0) * S;
    const w = (p.g1 - p.g0) * S;
    const h = (p.z1 - p.z0) * S;
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x, p.y, w, h);
    ctx.clip();
    ctx.fillStyle = LIVERY.teal;
    ctx.fillRect(p.x, p.y, w, h);

    // Twin yellow centre stripes on the nose, roof and engine cover; a crest stripe on the fenders.
    const stripe = (g: number, width: number, z0: number, z1: number, col = LIVERY.yellow) => {
      ctx.fillStyle = col;
      ctx.fillRect(X(g - width / 2), Y(z0), width * S, (z1 - z0) * S);
    };
    if (name === 'tub' || name === 'canopy' || name === 'engine') {
      for (const s of [-1, 1]) stripe(s * 0.075, 0.045, p.z0, p.z1);
    }
    if (name === 'frontFender') {
      // A slim yellow flash along the outer shoulder of the crest, from the nose to the cockpit.
      ctx.fillStyle = LIVERY.yellow;
      ctx.beginPath();
      ctx.moveTo(X(0.12), Y(-2.42));
      ctx.lineTo(X(0.22), Y(-2.42));
      ctx.lineTo(X(0.14), Y(-1.3));
      ctx.lineTo(X(0.1), Y(-0.3));
      ctx.lineTo(X(0.07), Y(-0.3));
      ctx.lineTo(X(0.09), Y(-1.3));
      ctx.closePath();
      ctx.fill();
    }
    if (name === 'rearFender') {
      ctx.fillStyle = LIVERY.tealDark;
      ctx.fillRect(X(-0.85), Y(1.95), 1.7 * S, (2.42 - 1.95) * S);
      ctx.fillStyle = LIVERY.yellow;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(X(s * 0.02), Y(-0.3));
        ctx.lineTo(X(s * 0.12), Y(-0.3));
        ctx.lineTo(X(s * 0.1), Y(1.9));
        ctx.lineTo(X(s * 0.06), Y(1.9));
        ctx.closePath();
        ctx.fill();
      }
    }
    if (name === 'engine') {
      ctx.fillStyle = LIVERY.tealDark;
      ctx.fillRect(p.x, Y(1.8), w, (p.z1 - 1.8) * S);
    }

    // Dark grey below the waterline, with a yellow pinstripe just above it.
    const wl = waterlines[name];
    if (wl && wl.length > 1) {
      for (const side of ['pos', 'neg'] as const) {
        const edge = side === 'pos' ? p.g1 + 0.1 : p.g0 - 0.1;
        const sign = side === 'pos' ? 1 : -1;
        const band = (offset: number, col: string) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          wl.forEach((q, i) => {
            const gx = X(q[side] - sign * offset);
            if (i === 0) ctx.moveTo(gx, Y(q.z));
            else ctx.lineTo(gx, Y(q.z));
          });
          ctx.lineTo(X(edge), Y((wl[wl.length - 1] as Waterline).z));
          ctx.lineTo(X(edge), Y((wl[0] as Waterline).z));
          ctx.closePath();
          ctx.fill();
        };
        band(0.045, LIVERY.yellow);
        band(0.02, LIVERY.grey);
      }
    }

    if (name === 'tub') {
      // Nose number, turned to read upright for someone standing in front of the car.
      roundel(ctx, X(0), Y(-1.92), 0.17 * S, Math.PI);
      // Dark interior of the cockpit opening under the windscreen.
      ctx.fillStyle = '#0b1114';
      ctx.fillRect(X(-0.45), Y(-0.98), 0.9 * S, (0.9 + 0.98) * S);
    }
    if (name === 'canopy') {
      // Side windows and the race number on both doors, upright when seen from that side.
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#0d1a1f';
        ctx.beginPath();
        ctx.moveTo(X(s * 0.62), Y(-0.66));
        ctx.lineTo(X(s * 0.64), Y(-0.08));
        ctx.lineTo(X(s * 0.7), Y(0.32));
        ctx.lineTo(X(s * 0.86), Y(0.18));
        ctx.lineTo(X(s * 0.86), Y(-0.5));
        ctx.closePath();
        ctx.fill();
      }
    }
    if (name === 'rearFender') {
      // Race number on the outer side of each rear fender (the left fender uses the -g half).
      for (const s of [-1, 1]) roundel(ctx, X(s * 0.3), Y(0.62), 0.14 * S, -s * Math.PI / 2);
    }
    ctx.restore();
  }
  return finish(c, 8);
}

/** Asphalt with the pit box markings; covers `size` metres square centred on the origin. */
export function createGroundTexture(size: number): CanvasTexture {
  const S = 1024;
  const [c, ctx] = canvas(S, S);
  const k = S / size;
  const X = (x: number) => S / 2 + x * k;
  const Z = (z: number) => S / 2 + z * k;
  ctx.fillStyle = '#2b2f33';
  ctx.fillRect(0, 0, S, S);
  // Asphalt grain and worn patches.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) {
    const v = 36 + Math.floor(rnd() * 34);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.25 + rnd() * 0.4})`;
    ctx.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  ctx.fillStyle = 'rgba(15,17,20,0.35)';
  for (const [x, z, w, h] of [[-0.5, -3, 1.2, 9], [0.9, 0, 0.9, 7], [-1.6, 1, 0.8, 6]] as const) {
    ctx.fillRect(X(x), Z(z), w * k, h * k);
  }
  // Pit lane edge (white) running along z on the pit wall side and a yellow line on the garage side.
  ctx.fillStyle = '#d7dbdc';
  ctx.fillRect(X(4.6), 0, 0.22 * k, S);
  ctx.fillStyle = LIVERY.yellow;
  ctx.fillRect(X(-5.0), 0, 0.18 * k, S);
  // The pit box: white outline with yellow corner ticks and a stop line for the nose.
  ctx.strokeStyle = '#e4e8ea';
  ctx.lineWidth = 0.12 * k;
  ctx.strokeRect(X(-2.0), Z(-4.2), 4.0 * k, 8.6 * k);
  ctx.fillStyle = LIVERY.yellow;
  for (const [x, z] of [[-2.0, -4.2], [2.0, -4.2], [-2.0, 4.4], [2.0, 4.4]] as const) {
    ctx.fillRect(X(x) - 0.35 * k, Z(z) - 0.06 * k, 0.7 * k, 0.12 * k);
    ctx.fillRect(X(x) - 0.06 * k, Z(z) - 0.35 * k, 0.12 * k, 0.7 * k);
  }
  ctx.fillStyle = '#e4e8ea';
  ctx.fillRect(X(-0.9), Z(-3.35), 1.8 * k, 0.1 * k);
  // Centre guide line and tyre marks.
  ctx.fillStyle = 'rgba(228,232,234,0.55)';
  for (let z = -4; z < 4.4; z += 0.9) ctx.fillRect(X(-0.03), Z(z), 0.06 * k, 0.45 * k);
  ctx.fillStyle = 'rgba(10,11,13,0.45)';
  for (const x of [-0.82, 0.82]) ctx.fillRect(X(x) - 0.15 * k, Z(-8), 0.3 * k, 6 * k);
  const t = finish(c, 8);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
