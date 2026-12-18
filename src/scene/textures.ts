import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import type { PlanBounds } from './geo.ts';

/** Livery colours: deep teal and warm yellow on dark grey. No red anywhere. */
export const LIVERY = {
  teal: '#0c6a72',
  tealDark: '#084a52',
  yellow: '#e0a410',
  grey: '#232a2e',
  white: '#e9eef0',
  number: '27',
};

export const CAR_PLAN: PlanBounds = { x0: -1.05, x1: 1.05, z0: -2.35, z1: 2.35 };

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

/** Small texture with just the race number roundel (for the door decals). */
export function createRoundelTexture(): CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  roundel(ctx, 128, 128, 120);
  return finish(c);
}

/** Top-down livery of the whole car, drawn in plan view with the nose at the top. */
export function createLiveryTexture(): CanvasTexture {
  const W = 512;
  const H = 1024;
  const [c, ctx] = canvas(W, H);
  const b = CAR_PLAN;
  const px = (x: number) => ((x - b.x0) / (b.x1 - b.x0)) * W;
  const pz = (z: number) => ((z - b.z0) / (b.z1 - b.z0)) * H;
  const m = (x: number) => W / (b.x1 - b.x0) * x; // metres to pixels

  ctx.fillStyle = LIVERY.teal;
  ctx.fillRect(0, 0, W, H);
  // Darker teal flanks give the body some shape under the flat light.
  for (const s of [-1, 1]) {
    const g = ctx.createLinearGradient(px(s * 0.55), 0, px(s * 1.05), 0);
    g.addColorStop(0, 'rgba(8,60,68,0)');
    g.addColorStop(1, 'rgba(8,60,68,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(s < 0 ? 0 : px(0.55), 0, s < 0 ? px(-0.55) : W - px(0.55), H);
  }
  const g2 = ctx.createLinearGradient(px(-1.05), 0, px(-0.55), 0);
  g2.addColorStop(0, 'rgba(8,60,68,0.85)');
  g2.addColorStop(1, 'rgba(8,60,68,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, px(-0.55), H);

  // Yellow centre stripe from the nose over the roof.
  ctx.fillStyle = LIVERY.yellow;
  ctx.fillRect(px(-0.16), pz(-2.4), m(0.32), pz(-0.9) - pz(-2.4));
  ctx.fillRect(px(-0.1), pz(-0.3), m(0.2), pz(1.95) - pz(-0.3));
  // Sweeping yellow bands over the front fenders.
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(px(s * 0.34), pz(-2.4));
    ctx.lineTo(px(s * 0.55), pz(-2.4));
    ctx.lineTo(px(s * 1.1), pz(-1.45));
    ctx.lineTo(px(s * 1.1), pz(-1.15));
    ctx.closePath();
    ctx.fill();
  }
  // Dark grey rear deck and diffuser area.
  ctx.fillStyle = LIVERY.grey;
  ctx.fillRect(0, pz(1.78), W, H - pz(1.78));
  ctx.fillStyle = LIVERY.yellow;
  ctx.fillRect(0, pz(1.72), W, pz(1.78) - pz(1.72));
  // Wing plane: yellow with a dark leading edge.
  ctx.fillStyle = LIVERY.yellow;
  ctx.fillRect(px(-0.9), pz(2.02), m(1.8), pz(2.36) - pz(2.02));
  ctx.fillStyle = LIVERY.grey;
  ctx.fillRect(px(-0.9), pz(2.02), m(1.8), pz(2.08) - pz(2.02));
  // Race number roundels on the nose, the roof and the rear deck.
  // The nose number is turned so it reads upright for the player standing in front of the car.
  roundel(ctx, px(0), pz(-1.55), m(0.3), Math.PI);
  roundel(ctx, px(0), pz(0.62), m(0.2));
  // Dark interior seen through the windscreen.
  const dash = ctx.createLinearGradient(0, pz(-0.95), 0, pz(-0.2));
  dash.addColorStop(0, '#070b0d');
  dash.addColorStop(1, '#16282d');
  ctx.fillStyle = dash;
  ctx.fillRect(px(-0.9), pz(-0.95), m(1.8), pz(-0.2) - pz(-0.95));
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
