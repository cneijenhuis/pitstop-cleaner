import type { P2 } from './loft.ts';
import { LIVERY } from './textures.ts';

/* What the liveries drawn in plan and side view are painted with; places in pixels. */

export type Paint = CanvasRenderingContext2D;

export function fill(ctx: Paint, colour: string, pts: P2[]): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** A closed line through points, rounded at every one. */
export function round(ctx: Paint, colour: string | CanvasGradient, pts: P2[], r: number): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts.at(-1) as P2, pts[0] as P2);
  ctx.moveTo(...start);
  pts.forEach((p, i) => ctx.arcTo(...p, ...mid(p, pts[(i + 1) % pts.length] as P2), r));
  ctx.closePath();
  ctx.fill();
}

const FONT = 'system-ui, sans-serif';

export function words(ctx: Paint, text: string, x: number, y: number, tall: number, colour: string, turn = 0, stretch = 1, style = '800'): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(stretch, 1);
  ctx.font = `${style} ${tall / 0.72}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour;
  ctx.fillText(text, 0, tall / 2);
  ctx.restore();
}

/** The race number on an oval plate; `a` and `b` are its half axes along and across the text. */
export function plateNumber(ctx: Paint, x: number, y: number, a: number, b: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  for (const [k, colour] of [[1, LIVERY.yellow], [0.92, LIVERY.grey], [0.88, LIVERY.white]] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(0, 0, a * k, b - a * (1 - k), 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  words(ctx, LIVERY.number, 0, 0, b * 0.86, LIVERY.tealDark, 0, 1.25, '900');
  ctx.restore();
}
