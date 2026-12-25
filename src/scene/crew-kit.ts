import { CanvasTexture, NoColorSpace } from 'three';
import { mulberry32 } from '../dirt/random.ts';
import { canvas, finish } from './textures.ts';

/*
 * What the crew wears, as one sheet of pictures: overalls of the team, those of the car controller and of the man
 * with the extinguisher, shirts of the people at the garage; gloves, shoes, helmets. Seams, folds and what is worn
 * are drawn, with a second sheet for how the cloth rises and one for how rough things are. All badges are invented.
 */

export const SHEET_W = 2048;
export const SHEET_H = 1024;
export type Area = readonly [x: number, y: number, w: number, h: number];
/** Whose clothes: team, car controller, extinguisher, garage. */
export type Kit = 0 | 1 | 2 | 3;

/** Places in the sheet. Torso, leg and arm are there once for each kit, side by side. */
export const AREA = {
  kitWidth: 512,
  torso: [0, 0, 512, 304],
  leg: [0, 308, 288, 448],
  arm: [292, 308, 216, 288],
  glove: [292, 600, 216, 156],
  shoe: [804, 600, 216, 156],
  plain: [1320, 604, 60, 60],
  black: [1400, 604, 60, 60],
  cape: [1320, 672, 208, 84],
  board: [1828, 600, 216, 156],
  shell0: [0, 764, 508, 256],
  shell1: [512, 764, 508, 256],
  shell2: [1024, 764, 508, 256],
  hood: [1536, 764, 508, 256],
} as const satisfies Record<string, number | Area>;
/** Heights on the body between which the pictures reach (m). */
export const TORSO_Y = [1.57, 0.8] as const;
export const LIMB_Y = { leg: [1.0, 0.09], arm: [1.49, 0.895] } as const;
export const CAPE_Y = [1.51, 1.27] as const;
export const HEAD_Y = [1.834, 1.545] as const;

interface Colours {
  main: string;
  yoke: string;
  legs: string;
  shin: string;
  stripe: string;
  edge: string;
  band: string;
  ink: string;
}
const KITS: readonly Colours[] = [
  { main: '#153c43', yoke: '#0f2023', legs: '#132c31', shin: '#10191c', stripe: '#1fa6a8', edge: '#f0b020', band: '#2f9a4a', ink: '#e6e4da' },
  { main: '#5f777b', yoke: '#1b2a2f', legs: '#4d6267', shin: '#33434a', stripe: '#1b2a2f', edge: '#f0b020', band: '#e59a22', ink: '#e6e4da' },
  { main: '#968449', yoke: '#23292c', legs: '#887843', shin: '#72653c', stripe: '#e6e4da', edge: '#e6e4da', band: '#2f9a4a', ink: '#22282b' },
  { main: '#1d7177', yoke: '#122529', legs: '#4f5a5e', shin: '#4a5458', stripe: '#f0b020', edge: '#f0b020', band: '#1d7177', ink: '#e6e4da' },
];
const BLACK = '#0f1416';
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const TAU = Math.PI * 2;

type Ctx = CanvasRenderingContext2D;

/** Soft line: several strokes on top of each other. */
function soft(ctx: Ctx, colour: string, alpha: number, width: number, draw: () => void): void {
  ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    ctx.strokeStyle = `rgba(${colour},${alpha / 3})`;
    ctx.lineWidth = width * (1 - k * 0.24);
    ctx.beginPath();
    draw();
    ctx.stroke();
  }
}

/** Folds of one garment piece, in shares of its place: from, a point it bends around, to, and how deep. */
type Fold = readonly [x0: number, y0: number, xm: number, ym: number, x1: number, y1: number, depth: number, width?: number];

function folds(seed: number, make: (random: () => number, add: (f: Fold) => void) => void): Fold[] {
  const list: Fold[] = [];
  make(mulberry32(seed), (f) => list.push(f));
  return list;
}

const TORSO_FOLDS = folds(3, (r, add) => {
  // Hanging over the belt, all the way round.
  for (let k = 0; k < 15; k++) {
    const x = (k + 1.4 * r()) / 15;
    add([x, 0.595, x + 0.03 * (r() - 0.5), 0.55, x + 0.07 * (r() - 0.5), 0.5 - 0.12 * r(), 0.25 + 0.6 * r(), 10 + 10 * r()]);
  }
  for (let k = 0; k < 6; k++) add([(k + r()) / 6, 0.55 + 0.03 * r(), (k + 0.6) / 6, 0.6, (k + 0.7 + 0.6 * r()) / 6, 0.555 + 0.03 * r(), 0.6, 13]);
  // Pulled from the armpits to the middle of the back and of the chest, and down from the shoulders.
  for (const arm of [0.25, 0.75]) for (const way of [-1, 1]) for (let k = 0; k < 3; k++) add([arm + way * (0.03 + 0.02 * r()), 0.28 + 0.07 * k, arm + way * 0.09, 0.31 + 0.09 * k, arm + way * (0.11 + 0.08 * r()), 0.27 + 0.1 * k + 0.09 * r(), 0.75 - 0.2 * k, 16]);
  for (let k = 0; k < 5; k++) add([0.36 + 0.07 * (k + r()), 0.22, 0.38 + 0.06 * k, 0.32, 0.4 + 0.05 * (k + r()), 0.36 + 0.1 * r(), 0.3, 22]);
  // Around the seat and in the groins.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) add([0.5 + side * 0.03, 0.96 - 0.07 * k, 0.5 + side * (0.08 + 0.02 * r()), 0.9 - 0.08 * k, 0.5 + side * (0.15 + 0.06 * r()), 0.86 - 0.1 * k, 0.55, 17]);
    for (let k = 0; k < 2; k++) add([side > 0 ? 0.03 : 0.97, 0.95 - 0.08 * k, side > 0 ? 0.09 : 0.91, 0.85 - 0.06 * k, side > 0 ? 0.17 : 0.83, 0.79 - 0.07 * k + 0.03 * r(), 0.65, 14]);
  }
});
const LEG_FOLDS = folds(8, (r, add) => {
  // Behind the knee, bunches over the cuff, long pulls down the thigh.
  for (let k = 0; k < 4; k++) add([0.27 + 0.12 * r(), 0.45 + 0.045 * k + 0.02 * r(), 0.5, 0.465 + 0.045 * k, 0.6 + 0.14 * r(), 0.45 + 0.045 * k + 0.03 * r(), 0.45 + 0.4 * r(), 13]);
  for (let k = 0; k < 9; k++) add([(k + r()) / 9, 0.85 + 0.05 * r(), (k + 0.7) / 9, 0.89 + 0.03 * r(), (k + 1.1 + r()) / 9, 0.84 + 0.06 * r(), 0.5 + 0.5 * r(), 11]);
  for (let k = 0; k < 5; k++) add([(k + r()) / 5, 0.72 + 0.08 * r(), (k + 0.5) / 5, 0.8, (k + 0.6 + 0.8 * r()) / 5, 0.74 + 0.08 * r(), 0.55, 16]);
  for (let k = 0; k < 6; k++) add([(k + r()) / 6, 0.08 + 0.1 * r(), (k + 0.5) / 6, 0.2, (k + r()) / 6, 0.28 + 0.14 * r(), 0.4, 20]);
  for (const side of [0.02, 0.98]) for (let k = 0; k < 3; k++) add([side, 0.03 + 0.055 * k, Math.abs(side - 0.1), 0.07 + 0.06 * k, Math.abs(side - 0.2 - 0.06 * r()), 0.05 + 0.05 * k, 0.6, 14]);
  for (let k = 0; k < 4; k++) add([(k + r()) / 4, 0.6 + 0.08 * r(), (k + 0.4) / 4, 0.7, (k + r()) / 4, 0.77, 0.35, 18]);
});
const ARM_FOLDS = folds(5, (r, add) => {
  // The crook of the elbow is in front.
  for (let k = 0; k < 4; k++) for (const [x0, x1] of [[0, 0.26], [1, 0.74]] as const) add([x0, 0.5 + 0.05 * k, (x0 + x1) / 2, 0.52 + 0.05 * k, x1 + 0.1 * (r() - 0.5), 0.49 + 0.055 * k + 0.03 * r(), 0.5 + 0.35 * r(), 12]);
  for (let k = 0; k < 6; k++) add([(k + r()) / 6, 0.9 + 0.05 * r(), (k + 0.6) / 6, 0.93, (k + 1.3) / 6, 0.88 + 0.06 * r(), 0.65, 10]);
  for (let k = 0; k < 5; k++) add([(k + r()) / 5, 0.1 + 0.1 * r(), (k + 0.8) / 5, 0.24, (k + 1.2 * r()) / 5 + 0.1, 0.36 + 0.1 * r(), 0.5, 16]);
  for (let k = 0; k < 4; k++) add([(k + r()) / 4, 0.72 + 0.04 * r(), (k + 0.5) / 4, 0.8, (k + r() + 0.4) / 4, 0.86, 0.5, 12]);
});

function drawFolds(ctx: Ctx, [x, y, w, h]: Area, list: readonly Fold[], scale: number, dark: number, light: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (const [x0, y0, xm, ym, x1, y1, depth, width = 12] of list) {
    for (const turn of [-1, 0, 1]) {
      if (Math.max(x0, x1, xm) + turn < 0 || Math.min(x0, x1, xm) + turn > 1) continue;
      const path = (off: number) => () => {
        ctx.moveTo(x + (x0 + turn) * w, y + y0 * h + off);
        ctx.quadraticCurveTo(x + (xm + turn) * w, y + ym * h + off, x + (x1 + turn) * w, y + y1 * h + off);
      };
      const wide = width * scale;
      soft(ctx, '255,255,255', light * depth, wide, path(-wide * 0.55));
      soft(ctx, '0,0,0', dark * depth, wide * 0.85, path(wide * 0.2));
    }
  }
  ctx.restore();
}

/** `mirrored`: the crew will be seen in a mirror, so words are painted backwards. */
function paintKit(ctx: Ctx, left: number, c: Colours, kit: Kit, mirrored: boolean): void {
  const piece = (name: 'torso' | 'leg' | 'arm', [y0, y1]: readonly [number, number], draw: (rect: (colour: string, u0: number, u1: number, from: number, to: number) => void, X: (u: number) => number, Y: (y: number) => number) => void) => {
    const [x, y, w, h] = AREA[name];
    const X = (u: number) => left + x + u * w;
    const Y = (v: number) => y + ((y0 - v) / (y0 - y1)) * h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left + x - 2, y - 2, w + 4, h + 4);
    ctx.clip();
    draw((colour, u0, u1, from, to) => {
      ctx.fillStyle = colour;
      ctx.fillRect(X(u0), Y(from), (u1 - u0) * w, Y(to) - Y(from));
    }, X, Y);
    ctx.restore();
  };
  const shape = (colour: string, points: readonly (readonly [number, number])[]) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  };
  const seam = (points: readonly (readonly [number, number])[], colour = 'rgba(0,0,0,0.45)', width = 1.6) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  const text = (words: string, x: number, y: number, h: number, colour: string) => {
    ctx.font = `800 ${h / 0.72}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.save();
    ctx.translate(x, y + h / 2);
    if (mirrored) ctx.scale(-1, 1);
    ctx.fillText(words, 0, 0);
    ctx.restore();
  };

  piece('torso', TORSO_Y, (rect, X, Y) => {
    rect(c.main, -0.1, 1.1, 1.6, 1.0);
    rect(c.legs, -0.1, 1.1, 1.06, 0.7);
    // Dark flanks, narrower towards the belt.
    for (const u of [0.25, 0.75]) shape(c.yoke, [[X(u - 0.075), Y(1.42)], [X(u + 0.075), Y(1.42)], [X(u + 0.035), Y(1.1)], [X(u - 0.035), Y(1.1)]]);
    if (kit !== 3) {
      // Slanted stripes over the lower back and the ribs.
      for (const s of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const u = 0.5 + s * (0.03 + 0.042 * k);
          const top = 1.345 - 0.018 * k;
          shape(c.stripe, [[X(u + s * 0.026), Y(top)], [X(u + s * 0.044), Y(top)], [X(u + s * 0.018), Y(1.15)], [X(u), Y(1.15)]]);
        }
        for (let k = 0; k < 2; k++) {
          const u = s > 0 ? 0.075 + 0.04 * k : 0.925 - 0.04 * k;
          shape(c.stripe, [[X(u + s * 0.02), Y(1.26 + 0.02 * k)], [X(u + s * 0.034), Y(1.26 + 0.02 * k)], [X(u + s * 0.014), Y(1.13)], [X(u), Y(1.13)]]);
        }
      }
    }
    // Yoke over shoulders and upper back, coming to a point behind, with a bright edge.
    const lower: [number, number][] = [[-0.01, 1.43], [0.1, 1.405], [0.25, 1.4], [0.36, 1.39], [0.5, 1.352], [0.64, 1.39], [0.75, 1.4], [0.9, 1.405], [1.01, 1.43]];
    shape(c.yoke, [...lower.map(([u, y]) => [X(u), Y(y)] as const), [X(1.02), Y(1.6)], [X(-0.02), Y(1.6)]]);
    seam(lower.map(([u, y]) => [X(u), Y(y)] as const), c.edge, 3);
    rect(c.edge, -0.1, 1.1, 1.51, 1.503);
    // Badge on the back: a shield with two waves; a small one on the chest.
    const badge = (u: number, y: number, r: number) => {
      const [x, m] = [X(u), Y(y)];
      shape(c.ink, [[x - r, m - r], [x + r, m - r], [x + r, m + r * 0.35], [x, m + r * 1.25], [x - r, m + r * 0.35]]);
      shape(c.yoke, [[x - r * 0.82, m - r * 0.82], [x + r * 0.82, m - r * 0.82], [x + r * 0.82, m + r * 0.28], [x, m + r], [x - r * 0.82, m + r * 0.28]]);
      for (const k of [-0.35, 0.15]) {
        ctx.strokeStyle = k < 0 ? c.edge : '#1fa6a8';
        ctx.lineWidth = r * 0.24;
        ctx.beginPath();
        ctx.moveTo(x - r * 0.6, m + r * k);
        ctx.bezierCurveTo(x - r * 0.2, m + r * (k - 0.5), x + r * 0.2, m + r * (k + 0.5), x + r * 0.6, m + r * k);
        ctx.stroke();
      }
    };
    badge(0.5, 1.425, 15);
    badge(0.1, 1.36, 7);
    text('TIDEWAY', X(0.89), Y(1.365), 7, c.ink);
    text('27', X(0.5), Y(1.215), 15, c.ink);
    // Zip in front.
    for (const u of [0, 1]) seam([[X(u), Y(1.55)], [X(u), Y(0.95)]], '#0a0d0e', 5);
    // Belt, with a buckle and the name behind.
    rect(BLACK, -0.1, 1.1, 1.104, 1.036);
    rect('rgba(255,255,255,0.12)', -0.1, 1.1, 1.104, 1.1);
    for (const u of [0, 1]) rect('#8d9599', u - 0.022, u + 0.022, 1.09, 1.05);
    for (const u of [0.5, 0.2, 0.8]) text('TIDEWAY', X(u), Y(1.07), 10, c.ink);
    // Seams of the trousers and pockets.
    seam([[X(0.5), Y(1.03)], [X(0.5), Y(0.78)]]);
    for (const u of [0.25, 0.75]) seam([[X(u), Y(1.4)], [X(u), Y(0.78)]]);
    for (const u of [0.38, 0.62]) seam([[X(u - 0.045), Y(0.985)], [X(u + 0.045), Y(0.985)], [X(u + 0.045), Y(0.91)], [X(u), Y(0.895)], [X(u - 0.045), Y(0.91)], [X(u - 0.045), Y(0.985)]], 'rgba(0,0,0,0.4)');
  });

  piece('leg', LIMB_Y.leg, (rect, X, Y) => {
    rect(c.legs, -0.1, 1.1, 1.1, 0.4);
    rect(c.shin, -0.1, 1.1, 0.445, 0);
    seam([[X(-0.1), Y(0.445)], [X(1.1), Y(0.445)]]);
    // Outer side: a band with slanted marks. The picture is turned over for the right leg.
    if (kit !== 3) {
      rect(c.yoke, 0.18, 0.32, 1.1, 0.445);
      seam([[X(0.18), Y(1)], [X(0.18), Y(0.445)]], c.stripe, 3);
      for (let k = 0; k < 3; k++) shape(c.edge, [[X(0.2), Y(0.68 - 0.03 * k)], [X(0.3), Y(0.71 - 0.03 * k)], [X(0.3), Y(0.698 - 0.03 * k)], [X(0.2), Y(0.668 - 0.03 * k)]]);
    } else seam([[X(0.25), Y(1)], [X(0.25), Y(0.1)]]);
    seam([[X(0.75), Y(1)], [X(0.75), Y(0.1)]]);
    if (kit !== 3) {
      // Soft pad on the knee, with its strap below.
      for (const u of [0, 1]) {
        ctx.fillStyle = '#0b0e0f';
        ctx.beginPath();
        ctx.ellipse(X(u), Y(0.508), 0.15 * AREA.leg[2], 47, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,165,170,0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
        for (const y of [0.535, 0.49]) seam([[X(u - 0.12), Y(y)], [X(u + 0.12), Y(y)]], 'rgba(150,165,170,0.22)', 2);
      }
      rect('#0d1112', -0.1, 1.1, 0.452, 0.436);
    }
    // Cuff, and the sock below it.
    rect(BLACK, -0.1, 1.1, 0.162, 0);
  });

  piece('arm', LIMB_Y.arm, (rect, X, Y) => {
    rect(c.main, -0.1, 1.1, 1.6, 0.8);
    rect(c.yoke, -0.1, 1.1, 1.6, 1.385);
    rect(c.edge, -0.1, 1.1, 1.391, 1.383);
    // Dark along the inner side.
    rect(c.yoke, 0.62, 0.88, 1.383, 0.9);
    seam([[X(0.62), Y(1.38)], [X(0.62), Y(0.9)]]);
    seam([[X(0.88), Y(1.38)], [X(0.88), Y(0.9)]]);
    // The armband of those who may work on the car.
    if (kit !== 3) {
      rect(c.band, -0.1, 1.1, 1.325, 1.258);
      rect('rgba(255,255,255,0.85)', 0.19, 0.31, 1.302, 1.281);
    }
    for (let k = 0; k < 3; k++) shape(c.stripe, [[X(0.17), Y(1.1 - 0.028 * k)], [X(0.33), Y(1.13 - 0.028 * k)], [X(0.33), Y(1.118 - 0.028 * k)], [X(0.17), Y(1.088 - 0.028 * k)]]);
    ctx.fillStyle = c.ink;
    ctx.beginPath();
    ctx.ellipse(X(0.25), Y(1.225), 11, 8, 0, 0, TAU);
    ctx.fill();
    rect(BLACK, -0.1, 1.1, 0.908, 0.8);
  });
}

function paintRest(ctx: Ctx, mirrored: boolean): void {
  const into = (area: Area, draw: (w: number, h: number) => void) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(area[0] - 2, area[1] - 2, area[2] + 4, area[3] + 4);
    ctx.clip();
    ctx.translate(area[0], area[1]);
    draw(area[2], area[3]);
    ctx.restore();
  };
  const rect = (colour: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  into(AREA.plain, () => rect('#ffffff', -9, -9, 99, 99));
  into(AREA.black, () => rect('#14181a', -9, -9, 99, 99));
  into(AREA.cape, (w, h) => {
    // Light cloth with a few folds, a seam over the shoulder, and a band in the colours of the team at its hem.
    rect('#dfe0d6', -9, -9, w + 18, h + 18);
    const at = (y: number) => ((CAPE_Y[0] - y) / (CAPE_Y[0] - CAPE_Y[1])) * h;
    for (const [y, tall] of [[1.36, 0.022], [1.298, 0.022]] as const) rect('#1fa6a8', -9, at(y), w + 18, (tall / 0.24) * h);
    rect('#f0b020', -9, at(1.336), w + 18, 1.5);
    for (let k = 0; k < 9; k++) soft(ctx, '30,40,42', 0.16, 7, () => {
      const x = w * (0.04 + 0.115 * k);
      ctx.moveTo(x, h * (0.08 + 0.1 * (k % 3)));
      ctx.quadraticCurveTo(x + 9 * (k % 2 ? 1 : -1), h * 0.4, x + 5, h * (0.55 + 0.1 * (k % 2)));
    });
    for (const u of [0.25, 0.75]) rect('rgba(20,28,30,0.35)', w * u, -9, 1.4, h + 18);
  });
  into(AREA.board, (w, h) => {
    // All of it, so that the board in the mirror is the board as it is.
    if (mirrored) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    // The board of the car controller: the name in one corner, and the number as large as it goes.
    rect('#0b0d0e', -4, -4, w + 8, h + 8);
    const words = (what: string, right: number, y: number, tall: number, wide: number, colour: string) => {
      ctx.save();
      ctx.font = `800 ${tall / 0.72}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = colour;
      ctx.translate(w * right, h * y);
      ctx.scale((w * wide) / ctx.measureText(what).width, 1);
      ctx.translate(-ctx.measureText(what).width, 0);
      ctx.fillText(what, 0, 0);
      ctx.restore();
    };
    words('TIDEWAY', 0.76, 0.225, h * 0.125, 0.5, '#f2f3f1');
    words('RACING', 0.76, 0.34, h * 0.07, 0.24, '#d3d8dc');
    rect('#1fa6a8', w * 0.26, h * 0.27, w * 0.13, h * 0.03);
    rect('#f0b020', w * 0.4, h * 0.27, w * 0.09, h * 0.03);
    words('27', 0.86, 0.93, h * 0.52, 0.7, '#b9c1d0');
  });
  into(AREA.glove, (w, h) => {
    // 0.27 m from top to bottom, across from the thumb over the back of the hand to the little finger and the palm.
    rect('#13181a', -9, -9, w + 18, h + 18);
    rect('#0b0f10', -9, 0, w + 18, h * 0.17);
    rect('#f0b020', -9, h * 0.165, w + 18, h * 0.022);
    // Strap, padded back, knuckles, and the joints of the fingers.
    rect('#05080a', -9, h * 0.27, w + 18, h * 0.055);
    rect('#1fa6a8', w * 0.19, h * 0.275, w * 0.12, h * 0.045);
    for (let k = 0; k < 4; k++) {
      const x = w * (0.105 + 0.075 * k);
      rect('#262e31', x, h * 0.38, w * 0.055, h * 0.15);
      rect('#05080a', x + w * 0.055, h * 0.36, w * 0.02, h * 0.2);
      rect('#157c80', x, h * 0.57, w * 0.055, h * 0.055);
    }
    for (const y of [0.63, 0.79, 0.86]) rect('#05080a', -9, h * y, w + 18, h * 0.018);
    rect('#20282b', w * 0.1, h * 0.68, w * 0.3, h * 0.09);
    rect('#1b1f20', w * 0.62, h * 0.33, w * 0.27, h * 0.67);
  });
  into(AREA.shoe, (w, h) => {
    // Across: over the top and around the sole. Down: from heel to toe.
    rect('#15191b', -9, -9, w + 18, h + 18);
    for (const u of [0.29, 0.655]) rect('#d8d8d4', w * u, -9, w * 0.055, h + 18);
    rect('#090b0c', w * 0.345, -9, w * 0.31, h + 18);
    for (const s of [-1, 1]) {
      ctx.strokeStyle = '#1fa6a8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(w * (0.5 + s * 0.24), h * 0.22);
      ctx.lineTo(w * (0.5 + s * 0.36), h * 0.5);
      ctx.stroke();
    }
    for (let k = 0; k < 5; k++) for (const x of [-0.06, 0.94]) rect('#4b5558', w * x, h * (0.36 + 0.055 * k), w * 0.12, 3);
    rect('#24292c', -9, h * 0.8, w * 0.28 + 9, 3);
    rect('#24292c', w * 0.72, h * 0.8, w * 0.28 + 9, 3);
    rect('#1b2022', -9, h * 0.982, w + 18, h);
  });
  /** Heights in the picture of a head, from the height on the body. */
  const at = (h: number, y: number) => ((HEAD_Y[0] - y) / (HEAD_Y[0] - HEAD_Y[1])) * h;
  const SHELLS = [
    { shell: '#161d20', streak: '#1fa6a8', second: '#f0b020', visor: '#0c1a20' },
    { shell: '#11474d', streak: '#e6e4da', second: '#101618', visor: '#0a1013' },
    { shell: '#dcdad0', streak: '#11474d', second: '#f0b020', visor: '#10181b' },
  ];
  SHELLS.forEach(({ shell, streak, second, visor }, i) =>
    into(AREA[`shell${i as 0 | 1 | 2}`], (w, h) => {
      const X = (u: number) => (((u % 1) + 1) % 1) * w;
      rect(shell, -9, -9, w + 18, h + 18);
      // A jagged streak along either side, and a line over the crown.
      for (const s of [-1, 1]) {
        const P = (u: number, y: number) => [w / 2 + s * u * w, at(h, y)] as const;
        for (const [colour, points] of [
          [streak, [P(0.3, 1.764), P(0.18, 1.796), P(0.2, 1.759), P(0.06, 1.764), P(0.1, 1.731), P(0.22, 1.731), P(0.2, 1.713), P(0.3, 1.727)]],
          [second, [P(0.27, 1.703), P(0.13, 1.69), P(0.16, 1.676), P(0.05, 1.657), P(0.18, 1.654), P(0.17, 1.671), P(0.27, 1.685)]],
        ] as const) {
          ctx.fillStyle = colour;
          ctx.beginPath();
          points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.fill();
        }
      }
      if (i === 1) {
        // Open, with a dark hood behind goggles, whose strap goes around the shell.
        rect('#101416', -9, at(h, 1.717), w + 18, at(h, 1.69) - at(h, 1.717));
        for (const side of [0, 1]) {
          const band = (colour: string, u: number, y0: number, y1: number, r: number) => {
            ctx.fillStyle = colour;
            ctx.beginPath();
            ctx.roundRect(side ? w - u * w : -40, at(h, y0), u * w + 40, at(h, y1) - at(h, y0), r);
            ctx.fill();
          };
          band('#04070a', 0.2, 1.752, 1.618, 20);
          band('#c9cbc4', 0.175, 1.745, 1.662, 16);
          band('#0b1216', 0.155, 1.738, 1.669, 14);
          band('rgba(120,160,175,0.35)', 0.13, 1.735, 1.716, 8);
          for (let k = 0; k < 4; k++) rect('#04070a', side ? w - (0.015 + 0.028 * (k + 1)) * w : (0.015 + 0.028 * k) * w, at(h, 1.6), 0.018 * w, at(h, 1.57) - at(h, 1.6));
        }
        rect('#0a0d0f', -9, at(h, 1.553), w + 18, 40);
        return;
      }
      // The visor: a rubber edge, dark glass, and the light of the lamps on it.
      for (const side of [0, 1]) {
        const band = (colour: string, u: number, y0: number, y1: number, r: number) => {
          ctx.fillStyle = colour;
          ctx.beginPath();
          ctx.roundRect(side ? w - u * w : -40, at(h, y0), u * w + 40, at(h, y1) - at(h, y0), r);
          ctx.fill();
        };
        band('#05080a', 0.225, 1.761, 1.617, 22);
        band(visor, 0.212, 1.753, 1.626, 18);
        const g = ctx.createLinearGradient(0, at(h, 1.753), 0, at(h, 1.626));
        g.addColorStop(0, 'rgba(120,160,175,0.5)');
        g.addColorStop(0.35, 'rgba(70,105,118,0.25)');
        g.addColorStop(0.55, 'rgba(20,30,35,0)');
        g.addColorStop(1, 'rgba(150,120,80,0.22)');
        ctx.fillStyle = g;
        ctx.fillRect(side ? w - 0.2 * w : 0, at(h, 1.75), 0.2 * w, at(h, 1.629) - at(h, 1.75));
        // Vents in the chin bar.
        for (let k = 0; k < 3; k++) rect('#05080a', side ? w - (0.02 + 0.035 * (k + 1)) * w : (0.02 + 0.035 * k) * w, at(h, 1.598), 0.024 * w, at(h, 1.578) - at(h, 1.598));
        // Hinge of the visor.
        ctx.fillStyle = '#39444a';
        ctx.beginPath();
        ctx.arc(X(side ? -0.235 : 0.235), at(h, 1.691), 9, 0, TAU);
        ctx.fill();
      }
      rect('#0a0d0f', -9, at(h, 1.557), w + 18, 40);
    }),
  );
  into(AREA.hood, (w, h) => {
    // Cap, hair behind, face with sunglasses.
    rect('#94745f', -9, -9, w + 18, h + 18);
    rect('#2c211b', w * 0.24, -9, w * 0.52, at(h, 1.64) + 9);
    rect('#1b6167', -9, -9, w + 18, at(h, 1.762) + 9);
    rect('#0f2023', -9, at(h, 1.772), w + 18, at(h, 1.76) - at(h, 1.772));
    for (const side of [0, 1]) {
      const from = (u: number, wide: number) => (side ? (1 - u - wide) * w : u * w);
      // Shade under the cap, glasses, a short beard.
      rect('rgba(40,20,10,0.35)', from(0, 0.24), at(h, 1.76), w * 0.24, at(h, 1.742) - at(h, 1.76));
      rect('#0a0e10', from(0.012, 0.1), at(h, 1.742), w * 0.1, at(h, 1.708) - at(h, 1.742));
      rect('#0a0e10', from(0, 0.24), at(h, 1.738), w * 0.24, 5);
      rect('rgba(50,34,26,0.55)', from(0, 0.24), at(h, 1.664), w * 0.24, at(h, 1.612) - at(h, 1.664));
      rect('#7c4d3f', from(0, 0.045), at(h, 1.655), w * 0.045, 6);
    }
    rect('#7d6353', -9, at(h, 1.608), w + 18, h);
  });
}

export interface CrewSheet {
  map: CanvasTexture;
  normalMap: CanvasTexture;
  roughnessMap: CanvasTexture;
  /** Paints the words for a crew that is seen as it is, or in a mirror. */
  turn(mirrored: boolean): void;
}

/** Draws all clothes, how they rise, and how rough they are. */
export function createCrewSheet(): CrewSheet {
  const [c, ctx] = canvas(SHEET_W, SHEET_H);
  const paint = (mirrored: boolean) => {
    ctx.fillStyle = '#14181a';
    ctx.fillRect(0, 0, SHEET_W, SHEET_H);
    KITS.forEach((colours, k) => {
      paintKit(ctx, k * AREA.kitWidth, colours, k as Kit, mirrored);
      const over = ([x, y, w, h]: Area): Area => [x + k * AREA.kitWidth, y, w, h];
      for (const [area, list] of [[AREA.torso, TORSO_FOLDS], [AREA.leg, LEG_FOLDS], [AREA.arm, ARM_FOLDS]] as const) drawFolds(ctx, over(area), list, 1, 0.34, 0.09);
    });
    paintRest(ctx, mirrored);
  };
  paint(false);

  // Half as fine: heights of one kit, turned into slopes, and used for all four.
  const [W, H] = [AREA.kitWidth / 2, 380];
  const [hc, height] = canvas(W, H);
  height.fillStyle = '#808080';
  height.fillRect(0, 0, W, H);
  const half = (a: Area) => a.map((v) => v / 2) as unknown as Area;
  drawFolds(height, half(AREA.torso), TORSO_FOLDS, 0.6, 0.6, 0.45);
  drawFolds(height, half(AREA.leg), LEG_FOLDS, 0.6, 0.6, 0.45);
  drawFolds(height, half(AREA.arm), ARM_FOLDS, 0.6, 0.6, 0.45);
  const from = height.getImageData(0, 0, W, H).data;
  const slope = height.createImageData(W, H);
  const at = (x: number, y: number) => from[(Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4]!;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) / 90;
      const dy = (at(x, y + 1) - at(x, y - 1)) / 90;
      const l = 127.5 / Math.hypot(dx, dy, 1);
      const i = (y * W + x) * 4;
      slope.data[i] = 127.5 + dx * l;
      slope.data[i + 1] = 127.5 + dy * l;
      slope.data[i + 2] = 127.5 + l;
      slope.data[i + 3] = 255;
    }
  }
  height.putImageData(slope, 0, 0);
  const [nc, nx] = canvas(SHEET_W / 2, SHEET_H / 2);
  nx.fillStyle = '#8080ff';
  nx.fillRect(0, 0, SHEET_W / 2, SHEET_H / 2);
  for (let k = 0; k < 4; k++) nx.drawImage(hc, k * W, 0);
  nx.fillRect(AREA.glove[0] / 2, AREA.glove[1] / 2, SHEET_W, AREA.glove[3] / 2);
  for (let k = 1; k < 4; k++) nx.drawImage(hc, 0, 300, 145, 80, k * W, 300, 145, 80);

  // Cloth is dull; helmets, visors, belts and shoes are not.
  const [rc, r] = canvas(SHEET_W / 8, SHEET_H / 8);
  const rough = (area: Area, v: number) => {
    const g = Math.round(v * 255);
    r.fillStyle = `rgb(0,${g},0)`;
    r.fillRect(area[0] / 8, area[1] / 8, area[2] / 8, area[3] / 8);
  };
  rough([0, 0, SHEET_W, SHEET_H], 0.92);
  rough(AREA.plain, 0.5);
  rough(AREA.shoe, 0.55);
  rough(AREA.glove, 0.95);
  rough(AREA.board, 0.55);
  for (const [x, y, w, h] of [AREA.shell0, AREA.shell1, AREA.shell2]) {
    rough([x, y, w, h], 0.42);
    for (const left of [x, x + w * 0.79]) rough([left, y + h * 0.27, w * 0.21, h * 0.46], 0.12);
  }
  const normalMap = finish(nc, 4);
  const roughnessMap = finish(rc, 1);
  normalMap.colorSpace = roughnessMap.colorSpace = NoColorSpace;
  const map = finish(c, 8);
  const turn = (mirrored: boolean) => {
    paint(mirrored);
    map.needsUpdate = true;
  };
  return { map, normalMap, roughnessMap, turn };
}
