import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';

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

/** Race number roundel of radius `r` (pixels), turned by `rot`; `flip` mirrors it. */
function roundel(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot = 0, flip = false): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  ctx.fillStyle = LIVERY.grey;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = LIVERY.yellow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = LIVERY.grey;
  ctx.font = `800 ${Math.round(r * 1.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(LIVERY.number, 0, r * 0.06);
  ctx.restore();
}

/**
 * The livery is one atlas texture. Each lofted body part has a panel in it, addressed in surface
 * coordinates: `g` is the girth in metres from the part's top centre line (positive on its +x side,
 * or on its outer side for mirrored fenders) and `z` runs along the car. A stripe at a constant `g`
 * therefore follows the surface, and lengths keep their proportions everywhere.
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

export const ATLAS_SIZE = 2048;
/** Atlas pixels per metre of surface. */
export const ATLAS_SCALE = 300;

export const PANELS = {
  canopy: { g0: -1.0, g1: 1.0, z0: -1.2, z1: 2.25, x: 0, y: 0 },
  deck: { g0: -1.4, g1: 1.4, z0: -1.02, z1: 2.32, x: 604, y: 0 },
  rearFender: { g0: -0.95, g1: 0.95, z0: 0.08, z1: 2.36, x: 1448, y: 0 },
  frontPod: { g0: -0.95, g1: 0.95, z0: -2.28, z1: -0.58, x: 1448, y: 652 },
  hood: { g0: -0.7, g1: 0.7, z0: -2.4, z1: -0.7, x: 0, y: 1040 },
  shoulder: { g0: -0.7, g1: 0.7, z0: -2.4, z1: -0.82, x: 424, y: 1040 },
  fin: { g0: -0.62, g1: 0.62, z0: -0.3, z1: 2.2, x: 848, y: 1130 },
} satisfies Record<string, Panel>;
export type PanelName = keyof typeof PANELS;

/** Solid colour swatches for parts that need one colour only. */
export const SWATCHES = { teal: 0, tealDark: 1, grey: 2, yellow: 3, carbon: 4 } as const;
export type Swatch = keyof typeof SWATCHES;
const SWATCH_X = 40;
const SWATCH_Y = 1960;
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

/** Girth of a part's surface at height `y` on its side, at `z`: places side details by height. */
export type SideGirth = (z: number, y: number, inner?: boolean) => number;

/** Side window outline (z, y), clockwise from its lower front corner. */
const SIDE_WINDOW: [number, number][] = [
  [-0.56, 0.66], [-0.51, 0.8], [-0.44, 0.885], [-0.35, 0.915], [-0.05, 0.915], [0.04, 0.885], [0.06, 0.8], [0.01, 0.69], [-0.05, 0.66],
];

/** End of the carbon lip on the shoulder (z). */
const LIP_END = -2.15;

/** Roughness over the livery atlas: gloss paint, a satin nose (it faces the lamps) and matt carbon. */
export function createRoughnessTexture(): CanvasTexture {
  const size = 512;
  const k = size / ATLAS_SIZE;
  const [c, ctx] = canvas(size, size);
  const grey = (roughness: number) => `rgb(${Array(3).fill(Math.round(roughness * 255)).join()})`;
  ctx.fillStyle = grey(0.3);
  ctx.fillRect(0, 0, size, size);
  for (const [p, lipEnd] of [[PANELS.hood, PANELS.hood.z0], [PANELS.shoulder, LIP_END]] as [Panel, number][]) {
    const Y = (z: number) => (p.y + (z - p.z0) * ATLAS_SCALE) * k;
    const width = (p.g1 - p.g0) * ATLAS_SCALE * k;
    const satin = ctx.createLinearGradient(0, Y(-1.8), 0, Y(-1.0));
    satin.addColorStop(0, grey(0.62));
    satin.addColorStop(1, grey(0.3));
    ctx.fillStyle = satin;
    ctx.fillRect(p.x * k, Y(p.z0), width, Y(p.z1) - Y(p.z0));
    ctx.fillStyle = grey(0.85);
    ctx.fillRect(p.x * k, Y(p.z0), width, Y(lipEnd) - Y(p.z0));
  }
  const t = finish(c, 1);
  t.colorSpace = NoColorSpace;
  return t;
}

export function createLiveryTexture(sides: Partial<Record<PanelName, SideGirth>>): CanvasTexture {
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
    const side = sides[name] ?? ((_z: number, y: number) => y);
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x, p.y, w, h);
    ctx.clip();
    ctx.fillStyle = LIVERY.teal;
    ctx.fillRect(p.x, p.y, w, h);

    /** Fill a polygon given as (g, z) points. */
    const poly = (pts: [number, number][], col: string) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      pts.forEach(([g, z], i) => (i ? ctx.lineTo(X(g), Y(z)) : ctx.moveTo(X(g), Y(z))));
      ctx.closePath();
      ctx.fill();
    };
    /** Fill both sides of a part below a line given as (z, y) keys. */
    const below = (line: [number, number][], col: string, drop = 0) => {
      const dense: [number, number][] = [];
      for (let i = 0; i < line.length - 1; i++) {
        const [a, b] = [line[i] as [number, number], line[i + 1] as [number, number]];
        for (let k = 0; k < 12; k++) dense.push([a[0] + ((b[0] - a[0]) * k) / 12, a[1] + ((b[1] - a[1]) * k) / 12]);
      }
      dense.push(line[line.length - 1] as [number, number]);
      for (const s of [-1, 1]) {
        poly([...dense.map(([z, y]): [number, number] => [s * side(z, y - drop), z]), [s * 2, p.z1], [s * 2, p.z0]], col);
      }
    };
    const band = (line: [number, number][], pin = 0.018) => {
      below(line, LIVERY.yellow);
      below(line, LIVERY.grey, pin);
    };
    /** Dark inside of the wheel arch at `z0` (half length `r`): all past the outer lip and the inner wall's foot. */
    const lining = (z0: number, r: number) => {
      const [a, b] = [z0 - r - 0.004, z0 + r + 0.004];
      for (const s of [-1, 1]) {
        const line: [number, number][] = [];
        for (let z = a; z <= b; z += 0.004) {
          const lip = Math.min(...[-0.006, 0, 0.006].map((d) => side(z + d, -1, s < 0)));
          line.push([s * (lip + 0.004), z]);
        }
        poly([...line, [s * 2, b], [s * 2, a]], '#0e1113');
      }
    };
    const stripes = (z0: number, z1: number) => {
      ctx.fillStyle = LIVERY.yellow;
      for (const s of [-1, 1]) ctx.fillRect(X(s * 0.065 - 0.02), Y(z0), 0.04 * S, (z1 - z0) * S);
    };

    if (name === 'hood') {
      roundel(ctx, X(0), Y(-1.42), 0.135 * S, Math.PI); // upright for someone standing in front of the car
    }
    if (name === 'shoulder') {
      ctx.fillStyle = LIVERY.grey;
      // Carbon lip behind the splitter edge, with a shut line where the bodywork starts.
      ctx.fillRect(p.x, p.y, w, (LIP_END - p.z0) * S);
      ctx.fillStyle = LIVERY.tealDark;
      ctx.fillRect(p.x, Y(LIP_END + 0.012), w, 0.007 * S);
    }
    if (name === 'canopy') {
      stripes(-0.62, p.z1);
      ctx.fillStyle = LIVERY.tealDark;
      ctx.fillRect(p.x, Y(1.6), w, (p.z1 - 1.6) * S);
      ctx.fillStyle = LIVERY.tealDark;
      for (const s of [-1, 1]) {
        const [a, b] = [side(0.17, 0.93), side(0.17, 0.4)];
        ctx.fillRect(X(s > 0 ? a : -b), Y(0.17), (b - a) * S, 0.01 * S);
      }
      for (const s of [-1, 1]) {
        // Dark door window with a slim frame line around it.
        const pts = SIDE_WINDOW.map(([z, y]): [number, number] => [s * side(z, y), z]);
        poly(pts, '#0b161a');
        ctx.strokeStyle = LIVERY.grey;
        ctx.lineWidth = 0.014 * S;
        ctx.stroke();
      }
    }
    if (name === 'deck') {
      band([[-1.02, 0.12], [-0.25, 0.12], [0.0, 0.17], [0.4, 0.3], [0.9, 0.42], [2.32, 0.42]]);
      ctx.fillStyle = LIVERY.grey;
      ctx.fillRect(p.x, Y(1.45), w, (p.z1 - 1.45) * S);
      // Door shut line, carried up over the canopy.
      ctx.fillStyle = LIVERY.tealDark;
      for (const s of [-1, 1]) {
        const g = side(0.17, 0.24);
        ctx.fillRect(X(s > 0 ? 0 : -g), Y(0.17), g * S, 0.01 * S);
      }
      for (const s of [-1, 1]) roundel(ctx, X(s * side(-0.6, 0.31)), Y(-0.57), 0.155 * S, (-s * Math.PI) / 2);
    }
    if (name === 'frontPod') {
      lining(-1.375, 0.385);
      // The foot shares the carbon lip of the apron.
      ctx.fillStyle = LIVERY.grey;
      ctx.fillRect(p.x, p.y, w, (-2.1 - p.z0) * S);
      // A slim yellow flash along the outer edge of the crest, behind the headlight.
      poly([[0.155, -1.84], [0.16, -1.6], [0.155, -1.1], [0.128, -0.68], [0.125, -1.1], [0.132, -1.6]], LIVERY.yellow);
    }
    if (name === 'rearFender') {
      band([[0.08, 0.28], [0.7, 0.36], [1.25, 0.44], [2.0, 0.44], [2.2, 0.47], [2.36, 0.5]]);
      // Towards the valley the fender is bare carbon below its rounded top.
      const inner: [number, number][] = [];
      for (let z = 0.95; z <= p.z1; z += 0.05) inner.push([-side(z, 0.6 - 0.09 * Math.max(0, z - 1.85) / 0.5, true), z]);
      poly([...inner, [-2, p.z1], [-2, 1.25]], LIVERY.grey);
      lining(1.63, 0.375);
      poly([[0.135, 0.42], [0.155, 0.8], [0.16, 1.7], [0.14, 2.26], [0.125, 1.7], [0.125, 0.8]], LIVERY.yellow);
      // Diagonal flash across the outer side.
      poly([[side(0.75, 0.66), 0.75], [side(0.95, 0.66), 0.95], [side(0.75, 0.38), 0.72], [side(0.55, 0.38), 0.52]], LIVERY.yellow);
      poly([[side(1.0, 0.66), 1.0], [side(1.06, 0.66), 1.06], [side(0.83, 0.38), 0.83], [side(0.77, 0.38), 0.77]], LIVERY.yellow);
    }
    if (name === 'fin') {
      // g is the height above 0.5 m, positive on the +x side.
      ctx.fillStyle = LIVERY.tealDark;
      ctx.fillRect(p.x, p.y, w, h);
      for (const s of [-1, 1]) {
        poly([[s * 0.62, p.z0], [s * 0.62, 1.95], [s * 0.565, 1.95], [s * 0.565, p.z0]], LIVERY.yellow);
        roundel(ctx, X(s * 0.36), Y(1.45), 0.15 * S, (s * Math.PI) / 2, true);
      }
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
