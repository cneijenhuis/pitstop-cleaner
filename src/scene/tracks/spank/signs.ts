import { mulberry32 } from '../../../dirt/random.ts';
import { write } from '../../pit/signs.ts';
import type { OwnSigns } from '../../pit/signs.ts';

/* The pictures that only Spank-Old-Champs has. Its leading brand is an invented one, in violet. */

export const VIOLET = '#5a2f94';

export const spankSigns: OwnSigns = (into, ctx) => {
  const rnd = mulberry32(63);
  const rect = (colour: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  const shade = (x: number, y: number, w: number, h: number, top: string, bottom: string) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  };
  /** A pane that mirrors the sky above and the woods below, or shows a lit room. */
  const pane = (x: number, y: number, w: number, h: number, lit: number) => {
    if (rnd() < lit) {
      shade(x, y, w, h, '#e8c586', '#b98a4c');
      if (rnd() < 0.7) rect('#fff0cc', x + w * 0.1, y + h * 0.1, w * 0.5, h * 0.06);
      if (rnd() < 0.55) {
        ctx.fillStyle = 'rgba(30,24,22,0.85)';
        ctx.beginPath();
        const at = x + w * (0.3 + 0.4 * rnd());
        ctx.ellipse(at, y + h * 0.98, w * 0.2, h * 0.36, 0, 0, 7);
        ctx.ellipse(at, y + h * 0.54, w * 0.09, h * 0.1, 0, 0, 7);
        ctx.fill();
      }
    } else {
      shade(x, y, w, h, '#8fa3b3', '#64788a');
      ctx.fillStyle = '#3c4a3e';
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      for (let k = 0; k <= 5; k++) ctx.lineTo(x + (w * k) / 5, y + h * (0.6 + 0.12 * rnd()));
      ctx.lineTo(x + w, y + h);
      ctx.fill();
    }
  };
  const FRAME = '#24262a';

  // Four bays of the upper floor: a fascia, a band of windows, and pale sheet below it.
  into('bays', (w, h) => {
    rect('#8f938f', -8, -8, w + 16, h + 16);
    rect('#33363a', -8, h * 0.06, w + 16, h * 0.05);
    rect(FRAME, -8, h * 0.15, w + 16, h * 0.62);
    const bay = w / 4;
    for (let k = 0; k < 4; k++) {
      // Two wide panes, and narrow ones beside them.
      const at = k * bay;
      for (const [from, to] of [[0.03, 0.14], [0.16, 0.43], [0.45, 0.55], [0.57, 0.84], [0.86, 0.97]] as const) {
        const [x, wide] = [at + from * bay, (to - from) * bay];
        pane(x, h * 0.19, wide, h * 0.54, 0.42);
        if (to - from > 0.2) rect(FRAME, x, h * 0.31, wide, 5);
      }
    }
    rect('#b4ada0', -8, h * 0.78, w + 16, h * 0.3);
    rect('#6f6a62', -8, h * 0.95, w + 16, h * 0.1);
    for (let k = 0; k < 16; k++) rect('rgba(70,66,60,0.35)', (k * w) / 16, h * 0.78, 3, h * 0.17);
  });
  into('bridge', (w, h) => {
    rect('#2b2d33', -8, -8, w + 16, h + 16);
    for (let k = 0; k < 4; k++) {
      if (k % 2) {
        rect(VIOLET, (k * w) / 4, h * 0.08, w / 4, h * 0.84);
        write(ctx, 'VESPERAL', ((k + 0.5) * w) / 4, h * 0.5, h * 0.46, w * 0.18, '#f2eef8', '700');
      } else write(ctx, 'quellora', ((k + 0.5) * w) / 4, h * 0.5, h * 0.46, w * 0.18, '#d6d8dc', '700');
    }
  });

  /** Pale concrete blocks. */
  const wall = (w: number, h: number) => {
    rect('#b7aa94', -8, -8, w + 16, h + 16);
    for (let r = 0; r < 14; r++) {
      for (let k = -1; k < 9; k++) {
        const v = 172 + Math.floor(24 * rnd());
        rect(`rgb(${v},${v - 11},${v - 32})`, ((k + (r % 2) / 2) * w) / 8 + 1, (r * h) / 14 + 1, w / 8 - 2, h / 14 - 2);
      }
    }
    shade(-8, h * 0.8, w + 16, h * 0.24, 'rgba(70,60,50,0)', 'rgba(70,60,50,0.55)');
  };
  into('blocks', wall);
  // A door of slats in the dull dark red of old paint, closed, between two piers.
  into('door', (w, h) => {
    wall(w, h);
    rect('#241c1c', w * 0.14, h * 0.08, w * 0.72, h);
    for (let r = 0; r < 12; r++) rect(r % 2 ? '#5e2b26' : '#532420', w * 0.155, h * (0.1 + 0.075 * r), w * 0.69, h * 0.067);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) if (r === 1) rect('#31434e', w * (0.19 + 0.16 * k), h * 0.41, w * 0.13, h * 0.1);
  });
  // The front of a glazed gable: black frame, lit storey.
  into('gable', (w, h) => {
    rect(FRAME, -8, -8, w + 16, h + 16);
    for (let k = 0; k < 4; k++) for (let r = 0; r < 3; r++) pane(w * (0.03 + 0.245 * k), h * (0.04 + 0.32 * r), w * 0.215, h * 0.28, 0.45);
  });
  into('towerGlass', (w, h) => {
    rect('#4a3a30', -8, -8, w + 16, h + 16);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) pane(w * (0.03 + 0.245 * k), h * (0.05 + 0.48 * r), w * 0.21, h * 0.4, 0.4);
  });
  // The control room leans out over the lane: one band of dark glass around it.
  into('control', (w, h) => {
    rect('#5b4030', -8, -8, w + 16, h + 16);
    for (let k = 0; k < 12; k++) {
      const x = (k * w) / 12;
      shade(x + 4, h * 0.14, w / 12 - 8, h * 0.72, '#33434f', '#6f8592');
      if (rnd() < 0.6) rect('#ffdf9c', x + 10, h * 0.3, w / 12 - 22, h * 0.16);
    }
  });
  into('towerSign', (w, h) => {
    rect(VIOLET, -8, -8, w + 16, h + 16);
    write(ctx, 'VESPERAL', w * 0.5, h * 0.5, h * 0.44, w * 0.84, '#f4f0fa', '700');
  });

  /** Dark beams on white plaster: upright, level, and braces between them. */
  const timber = (w: number, h: number, storeys: number, across: number, windows: boolean) => {
    rect('#e6e1d4', -8, -8, w + 16, h + 16);
    ctx.strokeStyle = '#1d1a18';
    ctx.lineWidth = 11;
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    const [dx, dy] = [w / across, h / storeys];
    for (let r = 0; r < storeys; r++) {
      line(-8, r * dy + 5, w + 8, r * dy + 5);
      for (let k = 0; k <= across; k++) line(k * dx, r * dy, k * dx, (r + 1) * dy);
      for (let k = 0; k < across; k++) {
        if (windows && k % 2) {
          rect('#1d1a18', (k + 0.18) * dx, (r + 0.24) * dy, 0.64 * dx, 0.52 * dy);
          pane((k + 0.24) * dx, (r + 0.29) * dy, 0.52 * dx, 0.42 * dy, 0.5);
        } else if (k % 4 === 0) line(k * dx, (r + 1) * dy, (k + 1) * dx, r * dy);
        else line(k * dx, r * dy, (k + 1) * dx, (r + 1) * dy);
      }
    }
    line(-8, h - 4, w + 8, h - 4);
  };
  into('house', (w, h) => timber(w, h, 2, 7, true));
  into('houseEnd', (w, h) => timber(w, h, 3, 5, true));
  // Pale metal sheets, seen from below or above.
  into('roofSheet', (w, h) => {
    rect('#c3c8ca', -8, -8, w + 16, h + 16);
    for (let k = 0; k < 24; k++) rect(k % 2 ? 'rgba(60,66,70,0.2)' : 'rgba(255,255,255,0.12)', (k * w) / 24, -8, w / 24 - 6, h + 16);
    for (let k = 0; k <= 4; k++) rect('rgba(60,66,72,0.75)', -8, (k * h) / 4 - 5, w + 16, 10);
    for (let k = 0; k <= 3; k++) rect('rgba(60,66,72,0.85)', (k * w) / 3 - 7, -8, 14, h + 16);
  });
};
