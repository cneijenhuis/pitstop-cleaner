import { mulberry32 } from '../../../dirt/random.ts';
import { TEAMS, write } from '../../pit/signs.ts';
import type { OwnSigns, Sign } from '../../pit/signs.ts';

/* The pictures that only the Neubürgerring has. All brands are invented. */

export const ringSigns: OwnSigns = (into, ctx) => {
  const rnd = mulberry32(71);
  const rect = (colour: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  const shade = (x: number, y: number, w: number, h: number, stops: readonly string[]) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  };
  /** Large panes, green in the glass, in which sky, clouds and the dark stand opposite are mirrored. */
  const mirror = (x: number, y: number, w: number, h: number, clouds: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    shade(x, y, w, h, ['#5f9aa6', '#8fbfc4', '#b9d8d6', '#6d9a98']);
    for (let k = 0; k < clouds; k++) {
      const [cx, cy, r] = [x + w * rnd(), y + h * (0.15 + 0.5 * rnd()), h * (0.1 + 0.16 * rnd())];
      ctx.fillStyle = 'rgba(236,244,244,0.4)';
      ctx.beginPath();
      for (let i = 0; i < 4; i++) ctx.ellipse(cx + r * (i - 1.5), cy + r * 0.3 * rnd(), r * 1.2, r * (0.4 + 0.35 * rnd()), 0, 0, 7);
      ctx.fill();
    }
    // The room behind: its ceiling, and what stands in it.
    rect('rgba(14,40,42,0.5)', x, y, w, h * 0.13);
    rect('rgba(14,40,42,0.55)', x, y + h * 0.8, w, h * 0.2);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, y);
    ctx.lineTo(x + w * 0.5, y);
    ctx.lineTo(x + w * 0.24, y + h);
    ctx.lineTo(x - w * 0.06, y + h);
    ctx.fill();
    ctx.restore();
  };

  into('glass', (w, h) => {
    const bay = w / 4;
    for (let k = 0; k < 4; k++) {
      mirror(k * bay - 4, -8, bay + 8, h + 16, 4);
      for (const at of [0, 0.35, 0.68]) rect('#23413f', (k + at) * bay - (at ? 2 : 6), -8, at ? 4 : 12, h + 16);
    }
    rect('#c9d2d2', -8, -8, w + 16, 14);
  });
  // Four rooms behind the same panes with their lamps on, for those that are lit: no sky is mirrored in them.
  into('litRooms', (w, h) => {
    for (let k = 0; k < 4; k++) {
      const x = (k * w) / 4;
      shade(x - 2, -8, w / 4 + 4, h + 16, k % 2 ? ['#9fc4ff', '#5f8fe0', '#2c4f96'] : ['#e8fff6', '#a4dcc8', '#4c8478']);
      for (const at of [0.06, 0.4, 0.74]) rect('#f8fcff', x + at * (w / 4), h * 0.1, w * 0.045, h * 0.05);
      for (let i = 0; i < 4; i++) {
        const px = x + w * (0.03 + 0.055 * i + 0.02 * rnd());
        // Somebody at the window: shoulders and head.
        ctx.fillStyle = '#1c3038';
        ctx.beginPath();
        ctx.roundRect(px, h * 0.56, w * 0.022, h * 0.5, w * 0.007);
        ctx.ellipse(px + w * 0.011, h * 0.46, w * 0.0062, h * 0.09, 0, 0, 7);
        ctx.fill();
      }
      rect('#1c3a40', x - 2, h * 0.86, w / 4 + 4, h * 0.2);
      for (const at of [0, 0.35, 0.68]) rect('#23413f', x + at * (w / 4) - 2, -8, 4, h + 16);
    }
  });
  into('boards', (w, h) => {
    rect('#f1f4f5', -8, -8, w + 16, h + 16);
    const names = [['KORVELUND', '#17324f', '#f1f4f5'], ['lumedo', '#f1f4f5', '#0f6fae'], ['HALBRITT', '#0d7a62', '#f4f8f6'], ['Ostrelle', '#f1f4f5', '#23292f']] as const;
    names.forEach(([name, paper, ink], k) => {
      const x = ((k + 0.5) * w) / 4;
      rect(paper, x - w * 0.095, h * 0.16, w * 0.19, h * 0.62);
      write(ctx, name, x, h * 0.47, h * 0.34, w * 0.16, ink, '800');
      rect('rgba(90,100,106,0.6)', (k * w) / 4 - 1, -8, 3, h + 16);
    });
    rect('#9aa4a8', -8, h - 7, w + 16, 16);
  });
  into('banner2', (w, h) => {
    rect('#f4f6f7', -8, -8, w + 16, h + 16);
    rect('#1668ba', -8, h * 0.88, w + 16, h);
    for (const k of [0, 1]) {
      write(ctx, '24 H', w * (0.09 + 0.5 * k), h * 0.44, h * 0.5, w * 0.1, '#0d7a62', '900');
      write(ctx, 'NEUBÜRGERRING', w * (0.31 + 0.5 * k), h * 0.44, h * 0.42, w * 0.28, '#1668ba', '800');
    }
  });

  // A white door of level slats, a row of small windows in it.
  into('door2', (w, h) => {
    rect('#dfe4e6', -8, -8, w + 16, h + 16);
    for (let r = 0; r < 6; r++) {
      shade(-8, (r * h) / 6, w + 16, h / 6, ['#f0f3f4', '#d5dbde']);
      rect('#a4adb2', -8, (r * h) / 6 - 1, w + 16, 3);
    }
    for (let k = 0; k < 6; k++) rect('#27343a', w * (0.05 + 0.157 * k), h * 0.72, w * 0.115, h * 0.075);
    rect('#6e787d', w * 0.3, h * 0.92, w * 0.4, h * 0.02);
  });
  into('louvre', (w, h) => {
    rect('#e6eaeb', -8, -8, w + 16, h + 16);
    rect('#8f979b', w * 0.05, h * 0.06, w * 0.56, h * 0.88);
    for (let r = 0; r < 14; r++) rect('#626a6e', w * 0.05, h * (0.075 + 0.0625 * r), w * 0.56, h * 0.026);
    mirror(w * 0.7, h * 0.1, w * 0.22, h * 0.9, 1);
  });
  into('ringGlass', (w, h) => {
    mirror(-8, -8, w + 16, h + 16, 3);
    for (let k = 0; k <= 4; k++) rect('#2f4b4d', (k * w) / 4 - 2, -8, 5, h + 16);
    rect('#2f4b4d', -8, h * 0.72, w + 16, 5);
  });

  // The lit panels over the doors: the box, the numbers of its cars, and a green band with arrows.
  TEAMS.forEach((team, i) =>
    into(`panel${i as 0 | 1 | 2 | 3}` as Sign, (w, h) => {
      rect('#f6faf8', -8, -8, w + 16, h + 16);
      rect('#164a86', -8, -8, w + 16, h * 0.2 + 8);
      for (let k = 0; k < 3; k++) write(ctx, 'KORVELUND', w * (0.18 + 0.32 * k), h * 0.1, h * 0.1, w * 0.2, '#e8f0f6', '700');
      rect('#0b8f63', -8, h * 0.68, w + 16, h * 0.4);
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = '#eafaf2';
        const x = w * (0.07 + 0.25 * k);
        ctx.beginPath();
        ctx.moveTo(x, h * 0.75);
        ctx.lineTo(x + h * 0.14, h * 0.85);
        ctx.lineTo(x, h * 0.95);
        ctx.fill();
        write(ctx, 'HALBRITT', x + w * 0.115, h * 0.85, h * 0.12, w * 0.14, '#eafaf2', '700');
      }
      const no = Number(team.number);
      [no, no + 1, no + 70].forEach((n, k) => write(ctx, String(n), w * (0.15 + 0.2 * k), h * 0.41, h * 0.26, w * 0.14, '#1b2226', '800'));
      write(ctx, team.name, w * 0.79, h * 0.44, h * 0.13, w * 0.34, '#1b2226', '700');
    }),
  );
  into('digits', (w, h) => {
    rect('#17403a', -8, -8, w + 16, h + 16);
    for (let k = 0; k < 10; k++) write(ctx, String(k), ((k + 0.5) * w) / 10, h * 0.5, h * 0.8, w / 13, '#e4ece8', '700');
  });

  // Under a canopy at the wall: a dark back with monitors, shelves, and lamps along the top.
  into('stall', (w, h) => {
    rect('#2a3036', -8, -8, w + 16, h + 16);
    rect('#f4f8ff', w * 0.06, h * 0.04, w * 0.88, h * 0.035);
    // Eight fields, of which each stand shows five: maps, times, curves, a shelf with helmets.
    for (let k = 0; k < 8; k++) {
      const [x, y, sw, sh] = [w * (0.012 + 0.125 * k), h * (k % 3 ? 0.19 : 0.23), w * 0.1, h * (k % 3 ? 0.32 : 0.25)];
      if (k === 2 || k === 6) {
        rect('#59626a', x, h * 0.5, sw, h * 0.03);
        for (const [at, c] of [[0.27, '#e6eaec'], [0.73, k === 2 ? '#e2b41c' : '#1668ba']] as const) {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.ellipse(x + sw * at, h * 0.44, sw * 0.2, h * 0.075, 0, 0, 7);
          ctx.fill();
          rect('#14181c', x + sw * (at - 0.13), h * 0.41, sw * 0.26, h * 0.04);
        }
        continue;
      }
      rect('#0c1014', x, y, sw, sh);
      rect(['#17456e', '#c4d6de', '', '#1d2a33', '#1b6b50', '#17456e', '', '#1d2a33'][k]!, x + 3, y + 3, sw - 6, sh - 6);
      if (k % 4 === 3) {
        ctx.strokeStyle = k === 3 ? '#5affb4' : '#ffb03a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) ctx.lineTo(x + sw * (0.08 + 0.105 * i), y + sh * (0.25 + 0.5 * rnd()));
        ctx.stroke();
      } else for (let r = 0; r < 5; r++) rect(k === 1 ? '#33434e' : 'rgba(240,248,255,0.75)', x + 7, y + sh * (0.14 + 0.16 * r), sw * (0.3 + 0.5 * rnd()), 3);
    }
    rect('#c8ced2', -8, h * 0.62, w + 16, h * 0.05);
    for (let k = 0; k < 6; k++) rect(k % 2 ? '#1668ba' : '#59626a', w * (0.03 + 0.163 * k), h * 0.72, w * 0.13, h * 0.3);
  });
  into('pump', (w, h) => {
    rect('#eef1f1', -8, -8, w + 16, h + 16);
    rect('#0b8f63', -8, -8, w + 16, h * 0.13);
    rect('#10161a', w * 0.14, h * 0.18, w * 0.72, h * 0.19);
    write(ctx, '61.4', w * 0.5, h * 0.275, h * 0.09, w * 0.56, '#bfe8d2', '700');
    rect('#59636a', w * 0.2, h * 0.46, w * 0.24, h * 0.24);
    rect('#59636a', w * 0.56, h * 0.46, w * 0.24, h * 0.24);
    rect('#b4babd', -8, h * 0.92, w + 16, h * 0.1);
  });
  const row = (sign: 'greySeats0' | 'greySeats1', share: number) =>
    into(sign, (w, h) => {
      const m = w / 20;
      rect('#5b6267', -8, -8, w + 16, h + 16);
      // The seats run together to a band with thin joints: pale fields between dark ones look like bricks.
      rect('#8d969a', -8, h - 0.6 * m, w + 16, 0.36 * m);
      for (let x = 0; x < w; x += 0.5 * m) rect('rgba(70,76,82,0.6)', x, h - 0.6 * m, 2, 0.36 * m);
      for (let x = 0.25 * m; x < w; x += 0.5 * m) {
        if (rnd() > share * (0.4 + 1.1 * Math.abs(Math.sin(x * 0.013 + share * 9)))) continue;
        const top = h - (0.74 + 0.12 * rnd()) * m;
        rect(['#23303c', '#2f5a8a', '#3a4046', '#1b2228', '#8a9298', '#2c6a58'][Math.floor(rnd() * 6)]!, x - 0.2 * m, top + 0.2 * m, 0.42 * m, m);
        rect(rnd() < 0.3 ? '#4a382c' : '#a5846a', x - 0.1 * m, top, 0.21 * m, 0.22 * m);
      }
    });
  row('greySeats0', 0.75);
  row('greySeats1', 0.34);
  into('hall', (w, h) => {
    rect('#e4e9eb', -8, -8, w + 16, h + 16);
    for (let k = 0; k <= 20; k++) rect('rgba(120,130,136,0.45)', (k * w) / 20, -8, 3, h + 16);
    mirror(-8, h * 0.62, w + 16, h * 0.28, 8);
    write(ctx, 'RINGHALLE', w * 0.25, h * 0.3, h * 0.24, w * 0.36, '#1668ba', '800');
    rect('#0b8f63', w * 0.52, h * 0.18, w * 0.4, h * 0.05);
  });
};
