/*
 * The windscreen flat, as the player sees it from the hood: the pixels of the results screen's picture, from
 * the grid's cells. Pure. Drawn when the screen opens or the view is switched, never per frame.
 */
import { onShape } from '../cars/current.ts';
import { GRID_H, GRID_W } from '../dirt/grid.ts';
import { GLASS_UV_SIZE, isOnVisibleGlass } from '../scene/windscreen.ts';

export const PICTURE_W = 528;
export let PICTURE_H: number;
/** Which pixels are glass, kept from one picture to the next, but not from one car to another. */
let mask: Uint8Array | undefined;
onShape(() => {
  PICTURE_H = Math.round((PICTURE_W * GLASS_UV_SIZE.v) / GLASS_UV_SIZE.u);
  mask = undefined;
});

export interface PictureCells {
  dust: Float32Array;
  bugs: Float32Array;
  rubber: Float32Array;
  /** None before the stop. */
  smear?: Float32Array;
  strokeX?: Float32Array;
  strokeY?: Float32Array;
}

type Rgb = readonly [number, number, number];
/* The game's dirt, with the contrast raised: on a small picture every leftover has to be found. */
export const PICTURE_COLORS = {
  glass: [58, 78, 94],
  rim: [178, 192, 204],
  dust: [172, 152, 112],
  smear: [214, 230, 232],
  rubber: [6, 6, 6],
  bugs: [244, 232, 128],
} as const satisfies Record<string, Rgb>;

/** Below this a cell of bug or rubber is not worth a mark. */
const FAINT = 0.04;
/** With fewer marked cells than this the glass is nearly clean: what is left is drawn larger and stronger. */
const FEW = 150;
/** How strongly a mark reaches its neighbours, by squared distance in cells: round, not square. */
const ROUND: Record<number, number> = { 0: 1, 1: 0.8, 2: 0.45 };
const LARGE: Record<number, number> = { 0: 1, 1: 1, 2: 0.85, 4: 0.6, 5: 0.3 };

/** 1 for pixels on the visible glass, 2 for those on its rim. */
function glassMask(): Uint8Array {
  if (mask) return mask;
  const on = new Uint8Array(PICTURE_W * PICTURE_H);
  const test = (x: number, y: number) => (isOnVisibleGlass((x + 0.5) / PICTURE_W, 1 - (y + 0.5) / PICTURE_H) ? 1 : 0);
  // Blocks whose corners agree are filled whole; only those on the outline are asked pixel by pixel.
  const BLOCK = 6;
  for (let by = 0; by < PICTURE_H; by += BLOCK) {
    for (let bx = 0; bx < PICTURE_W; bx += BLOCK) {
      const x1 = Math.min(PICTURE_W, bx + BLOCK);
      const y1 = Math.min(PICTURE_H, by + BLOCK);
      const first = test(bx, by);
      const whole = test(x1 - 1, by) === first && test(bx, y1 - 1) === first && test(x1 - 1, y1 - 1) === first;
      for (let y = by; y < y1; y++) for (let x = bx; x < x1; x++) on[y * PICTURE_W + x] = whole ? first : test(x, y);
    }
  }
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < PICTURE_W && y < PICTURE_H && on[y * PICTURE_W + x] !== 0;
  for (let y = 0; y < PICTURE_H; y++) {
    for (let x = 0; x < PICTURE_W; x++) {
      if (at(x, y) && !(at(x - 2, y) && at(x + 2, y) && at(x, y - 2) && at(x, y + 2))) on[y * PICTURE_W + x] = 2;
    }
  }
  return (mask = on);
}

/** A single cell of bug or rubber grown to its neighbours, so that it can be found, and faint ones raised. */
function marks(cells: Float32Array, reach: Record<number, number>, least: number): Float32Array {
  const out = new Float32Array(cells.length);
  for (let j = 0; j < GRID_H; j++) {
    for (let i = 0; i < GRID_W; i++) {
      const value = cells[j * GRID_W + i]!;
      if (value < FAINT) continue;
      const shown = least + (1 - least) * value;
      for (let b = Math.max(0, j - 2); b <= Math.min(GRID_H - 1, j + 2); b++) {
        for (let a = Math.max(0, i - 2); a <= Math.min(GRID_W - 1, i + 2); a++) {
          const k = b * GRID_W + a;
          const v = shown * (reach[(a - i) ** 2 + (b - j) ** 2] ?? 0);
          if (v > out[k]!) out[k] = v;
        }
      }
    }
  }
  return out;
}

/** The value between the four cells around (x, y), in cells from the lower left corner. */
function sample(cells: Float32Array, x: number, y: number): number {
  const cx = Math.min(GRID_W - 1, Math.max(0, x - 0.5));
  const cy = Math.min(GRID_H - 1, Math.max(0, y - 0.5));
  const i = Math.min(GRID_W - 2, Math.floor(cx));
  const j = Math.min(GRID_H - 2, Math.floor(cy));
  const u = cx - i;
  const v = cy - j;
  const k = j * GRID_W + i;
  return (cells[k]! * (1 - u) + cells[k + 1]! * u) * (1 - v) + (cells[k + GRID_W]! * (1 - u) + cells[k + GRID_W + 1]! * u) * v;
}

/** RGBA of `PICTURE_W` x `PICTURE_H`, clear beside the glass. */
export function glassPixels(cells: PictureCells): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(PICTURE_W * PICTURE_H * 4);
  const on = glassMask();
  let marked = 0;
  for (let c = 0; c < cells.bugs.length; c++) if (cells.bugs[c]! >= FAINT || cells.rubber[c]! >= FAINT) marked++;
  const [reach, least] = marked < FEW ? [LARGE, 0.75] : [ROUND, 0.45];
  const bugs = marks(cells.bugs, reach, least);
  const rubber = marks(cells.rubber, reach, least);
  const color = [0, 0, 0];
  const over = (rgb: Rgb, alpha: number) => {
    for (let c = 0; c < 3; c++) color[c] = color[c]! + (rgb[c]! - color[c]!) * alpha;
  };
  for (let py = 0; py < PICTURE_H; py++) {
    // Row 0 of the grid is the base of the glass, at the bottom of the picture.
    const y = (1 - (py + 0.5) / PICTURE_H) * GRID_H;
    for (let px = 0; px < PICTURE_W; px++) {
      const p = py * PICTURE_W + px;
      if (!on[p]) continue;
      const x = ((px + 0.5) / PICTURE_W) * GRID_W;
      for (let c = 0; c < 3; c++) color[c] = PICTURE_COLORS.glass[c]!;
      const dust = sample(cells.dust, x, y);
      if (dust > 0.005) over(PICTURE_COLORS.dust, Math.min(0.85, 0.8 * dust ** 0.45));
      const smear = cells.smear ? sample(cells.smear, x, y) : 0;
      if (smear > 0.01) {
        // Fine lines along the stroke that left them.
        const k = Math.min(GRID_H - 1, Math.floor(y)) * GRID_W + Math.min(GRID_W - 1, Math.floor(x));
        const angle = 0.5 * Math.atan2((cells.strokeY?.[k] ?? 0.5) * 2 - 1, (cells.strokeX?.[k] ?? 1) * 2 - 1);
        const across = py * Math.cos(angle) + px * Math.sin(angle);
        over(PICTURE_COLORS.smear, Math.min(1, smear ** 0.6) * (0.3 + 0.35 * Math.max(0, Math.sin(across * 0.8))));
      }
      const r = sample(rubber, x, y);
      if (r > 0.01) over(PICTURE_COLORS.rubber, Math.min(1, 1.2 * r));
      const b = sample(bugs, x, y);
      if (b > 0.01) over(PICTURE_COLORS.bugs, Math.min(1, 1.2 * b));
      if (on[p] === 2) over(PICTURE_COLORS.rim, 1);
      out[p * 4] = color[0]!;
      out[p * 4 + 1] = color[1]!;
      out[p * 4 + 2] = color[2]!;
      out[p * 4 + 3] = 255;
    }
  }
  return out;
}
