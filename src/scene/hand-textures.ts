import { CanvasTexture, LinearSRGBColorSpace, SRGBColorSpace } from 'three';
import type { Texture } from 'three';
import { REGION } from './hand-skin.ts';

/** Small canvas textures for the gloves and the cloth: colour, and a normal map made from a height canvas. */
const W = 1024;
const H = 512;

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h: number): Ctx {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true }) as Ctx;
}

/** Repeatable noise. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Turn a grey height canvas into a tangent-space normal map. */
function normalMap(height: Ctx, strength: number, wrap: boolean): CanvasTexture {
  const { width: w, height: h } = height.canvas;
  const src = height.getImageData(0, 0, w, h).data;
  const out = height.createImageData(w, h);
  const v = (x: number, y: number) => {
    const xx = wrap ? (x + w) % w : Math.min(w - 1, Math.max(0, x));
    const yy = wrap ? (y + h) % h : Math.min(h - 1, Math.max(0, y));
    return src[(yy * w + xx) * 4] as number;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = ((v(x + 1, y) - v(x - 1, y)) / 255) * strength;
      const dy = ((v(x, y + 1) - v(x, y - 1)) / 255) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = 127.5 - (dx / l) * 127.5;
      out.data[i + 1] = 127.5 + (dy / l) * 127.5;
      out.data[i + 2] = 127.5 + 127.5 / l;
      out.data[i + 3] = 255;
    }
  }
  const c = canvas(w, h);
  c.putImageData(out, 0, 0);
  const t = new CanvasTexture(c.canvas);
  t.colorSpace = LinearSRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function noise(c: Ctx, x: number, y: number, w: number, h: number, amount: number, seed: number): void {
  const r = random(seed);
  const d = c.getImageData(x, y, w, h);
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (r() - 0.5) * amount;
    for (let k = 0; k < 3; k++) d.data[i + k] = (d.data[i + k] as number) + n;
  }
  c.putImageData(d, x, y);
}

const BACK = '#565c60';
const GRIP = '#41474b';
const STITCH = '#9aa3a5';
const TEAL = '#158f93';

export function gloveTextures(): { map: Texture; normalMap: Texture } {
  const col = canvas(W, H);
  const hgt = canvas(W, H);
  col.fillStyle = BACK;
  col.fillRect(0, 0, W, H);
  hgt.fillStyle = '#808080';
  hgt.fillRect(0, 0, W, H);

  /** Pixel position in a region from u (0..1) and v (0..1, upwards). */
  const spot = (r: readonly number[], u: number, v: number): [number, number] => [
    ((r[0] as number) + ((r[2] as number) - (r[0] as number)) * u) * W,
    (1 - ((r[1] as number) + ((r[3] as number) - (r[1] as number)) * v)) * H,
  ];
  const line = (r: readonly number[], pts: [number, number][], seam = true) => {
    const path = (c: Ctx) => {
      c.beginPath();
      pts.forEach(([u, v], i) => {
        const p = spot(r, u, v);
        if (i) c.lineTo(...p);
        else c.moveTo(...p);
      });
      c.stroke();
    };
    hgt.setLineDash([]);
    hgt.lineWidth = 7;
    hgt.strokeStyle = seam ? '#989898' : '#707070';
    path(hgt);
    hgt.lineWidth = 2.5;
    hgt.strokeStyle = '#404040';
    path(hgt);
    col.lineWidth = 2.5;
    col.strokeStyle = '#22272a';
    col.setLineDash([]);
    path(col);
    if (!seam) return;
    col.lineWidth = 1.5;
    col.strokeStyle = STITCH;
    col.setLineDash([5, 4]);
    col.save();
    col.translate(3.5, 0);
    path(col);
    col.restore();
  };
  const rect = (c: Ctx, r: readonly number[], u0: number, v0: number, u1: number, v1: number, style: string, radius = 0) => {
    const a = spot(r, u0, v1);
    const b = spot(r, u1, v0);
    c.fillStyle = style;
    c.beginPath();
    c.roundRect(a[0], a[1], b[0] - a[0], b[1] - a[1], radius);
    c.fill();
  };

  for (const r of [REGION.finger, REGION.thumb]) {
    const thumb = r === REGION.thumb;
    // Pad side in the darker grip material, seams along both sides.
    rect(col, r, 4.6 / 8, -0.01, 7.4 / 8, 1.01, GRIP);
    for (const u of [4.6 / 8, 7.4 / 8]) line(r, [[u, 0], [u, 0.97]]);
    // Fourchette seam on the back edge.
    for (const u of [0.45 / 8, 3.55 / 8]) line(r, [[u, thumb ? 0.36 : 0], [u, 0.93]], false);
    // Flex pad on the first bone and stretch ribs over the joints.
    if (!thumb) {
      rect(hgt, r, 1.15 / 8, 0.175, 2.85 / 8, 0.335, '#c8c8c8', 14);
      rect(col, r, 1.15 / 8, 0.175, 2.85 / 8, 0.335, TEAL, 14);
    }
    const joints = thumb ? [0.4, 0.7] : [0.39, 0.69];
    for (const j of joints) {
      for (let i = -2; i <= 2; i++) {
        rect(hgt, r, 0.8 / 8, j + i * 0.022 - 0.005, 3.2 / 8, j + i * 0.022 + 0.005, '#5c5c5c', 3);
      }
      // Creases on the pad side.
      rect(hgt, r, 4.8 / 8, j - 0.006, 7.2 / 8, j + 0.006, '#4c4c4c', 3);
      rect(col, r, 4.8 / 8, j - 0.004, 7.2 / 8, j + 0.004, '#24292c', 2);
    }
    // Silicone grip bars on the pads.
    for (const [a, b] of [[0.76, 0.93], [0.47, 0.62]] as const) {
      for (let v = a; v < b; v += 0.03) rect(hgt, r, 5.2 / 8, v, 6.8 / 8, v + 0.016, '#b0b0b0', 3);
    }
  }

  // Palm: u runs thumb side (0), back (0.05..0.45), little side (0.5), palm (0.55..0.95).
  const p = REGION.palm;
  rect(col, p, 0.52, -0.01, 0.98, 1.01, GRIP);
  line(p, [[0.52, 0], [0.52, 1]]);
  line(p, [[0.98, 0], [0.98, 0.22]]);
  // Thumb gusset: from the index root round the thumb ball to the wrist.
  line(p, [[0.955, 0.86], [0.915, 0.7], [0.875, 0.5], [0.86, 0.3], [0.87, 0.12], [0.89, 0]]);
  line(p, [[0.06, 0.86], [0.075, 0.7], [0.085, 0.45], [0.075, 0.2], [0.05, 0.02]]);
  // Back: seams between the metacarpals and a panel edge behind the knuckle pads.
  for (const u of [0.15, 0.25, 0.35]) line(p, [[u, 0.98], [u, 0.6], [0.25 + (u - 0.25) * 0.8, 0.34]], false);
  line(p, [[0.06, 0.62], [0.15, 0.6], [0.25, 0.58], [0.35, 0.6], [0.46, 0.64]]);
  // Soft cross wrinkles towards the wrist.
  for (const [v, u0, u1] of [[0.2, 0.1, 0.4], [0.28, 0.16, 0.46], [0.13, 0.12, 0.44]] as const) {
    rect(hgt, p, u0, v - 0.012, u1, v + 0.012, '#6a6a6a', 5);
  }
  // Palm grip pattern.
  for (let v = 0.12; v < 0.95; v += 0.07) {
    for (let u = 0.56; u < 0.84; u += 0.035) rect(hgt, p, u, v, u + 0.024, v + 0.04, '#a4a4a4', 5);
  }
  // Fabric for cuff, sleeve and plain parts: white so that vertex colours show, with a fine weave.
  const c = REGION.cloth;
  const a = spot(c, 0, 1);
  col.fillStyle = '#ffffff';
  col.fillRect(a[0] - 2, a[1] - 2, W - a[0] + 2, H - a[1] + 2);

  // Soften the height, then add weave.
  const soft = canvas(W, H);
  soft.filter = 'blur(1.2px)';
  soft.drawImage(hgt.canvas, 0, 0);
  noise(soft, 0, 0, W, H, 18, 11);
  // The sleeve stretches this region a lot: only a hint of weave there.
  soft.globalAlpha = 0.7;
  soft.fillStyle = '#808080';
  soft.fillRect(a[0] - 2, a[1] - 2, W - a[0] + 2, H - a[1] + 2);
  soft.globalAlpha = 1;
  noise(col, 0, 0, W, H, 12, 5);
  const map = new CanvasTexture(col.canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return { map, normalMap: normalMap(soft, 2.6, false) };
}

/** One texture for the whole folded sheet (u across 174 mm, v along 200 mm): waffle, stitched hem, wrinkles. */
export function clothTextures(): { map: Texture; normalMap: Texture } {
  const w = 512;
  const h = 512;
  const col = canvas(w, h);
  const hgt = canvas(w, h);
  const mx = w / 174;
  const my = h / 200;
  col.fillStyle = '#ffffff';
  col.fillRect(0, 0, w, h);
  hgt.fillStyle = '#808080';
  hgt.fillRect(0, 0, w, h);
  // Broad soft wrinkles running out from the fingertips and across the heel.
  const wrinkle = (pts: number[], width: number, light: string, dark: string) => {
    const [x0, y0, cx, cy, x1, y1] = pts.map((v, i) => (i % 2 ? h - v * my : v * mx)) as [number, number, number, number, number, number];
    for (const [d, s] of [[0, light], [width * 0.8, dark]] as const) {
      hgt.strokeStyle = s;
      hgt.lineWidth = width;
      hgt.lineCap = 'round';
      hgt.beginPath();
      hgt.moveTo(x0 + d, y0 + d * 0.4);
      hgt.quadraticCurveTo(cx + d, cy + d * 0.4, x1 + d, y1 + d * 0.4);
      hgt.stroke();
    }
  };
  hgt.filter = 'blur(5px)';
  for (const p of [
    [112, 160, 122, 178, 140, 196], [98, 172, 100, 186, 92, 199], [70, 176, 60, 186, 44, 197], [48, 150, 30, 160, 6, 168],
    [128, 110, 146, 118, 170, 112], [34, 108, 20, 104, 3, 112], [36, 70, 20, 60, 4, 62], [126, 60, 148, 52, 172, 58], [118, 140, 140, 150, 170, 150],
  ]) wrinkle(p, 11, '#d8d8d8', '#404040');
  hgt.filter = 'none';
  // Woven waffle: thin raised ribs both ways, 6 mm apart, over a fine pile. Low contrast: it is felt, not read.
  for (const c of [col, hgt]) {
    c.lineWidth = 1.1 * mx;
    c.strokeStyle = c === col ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.28)';
    if (c === col) {
      c.fillStyle = 'rgba(130,75,0,0.22)';
      c.fillRect(0, 0, w, h);
    }
    c.beginPath();
    for (let x = 6; x < 174; x += 6) {
      c.moveTo(x * mx, 0);
      c.lineTo(x * mx, h);
    }
    for (let y = 6; y < 200; y += 6) {
      c.moveTo(0, y * my);
      c.lineTo(w, y * my);
    }
    c.stroke();
  }
  // Pressed creases of a cloth that has been folded in the cupboard.
  for (const [c, light, dark] of [[col, 'rgba(255,255,255,0.25)', 'rgba(120,70,0,0.1)'], [hgt, '#b0b0b0', '#686868']] as const) {
    for (const [d, st] of [[-1.2, light], [1.2, dark]] as const) {
      c.strokeStyle = st;
      c.lineWidth = 2 * mx;
      c.beginPath();
      c.moveTo((118 + d) * mx, 0);
      c.lineTo((120 + d) * mx, h);
      c.moveTo(0, (72 + d) * my);
      c.lineTo(w, (70 + d) * my);
      c.stroke();
    }
  }
  // Overlocked hem along the sides and the back edge.
  for (const [x, y, a, b] of [[0, 0, 5, 200], [169, 0, 5, 200], [0, 194, 174, 6]] as const) {
    col.fillStyle = '#fff6dc';
    col.fillRect(x * mx, y * my, a * mx, b * my);
    hgt.fillStyle = '#a8a8a8';
    hgt.fillRect(x * mx, y * my, a * mx, b * my);
  }
  hgt.setLineDash([5, 4]);
  col.setLineDash([5, 4]);
  for (const c of [hgt, col]) {
    c.strokeStyle = c === hgt ? '#404040' : '#fff2c4';
    c.lineWidth = 2;
    c.strokeRect(6 * mx, -20, (174 - 12) * mx, h - 7 * my + 20);
  }
  noise(hgt, 0, 0, w, h, 26, 21);
  noise(col, 0, 0, w, h, 14, 22);
  const map = new CanvasTexture(col.canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return { map, normalMap: normalMap(hgt, 2.2, false) };
}
