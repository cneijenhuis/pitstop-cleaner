import { mulberry32 } from '../../../dirt/random.ts';
import { TEAMS, write } from '../../pit/signs.ts';
import type { OwnSigns } from '../../pit/signs.ts';

/* The pictures that only Nightona has. All brands are invented. */

const FLAG = ['#e6e5e0', '#30353c'] as const;
const SEATS = ['#dcae40', '#4584bd', '#d8d5ca', '#5a9a6c', '#c97d45', '#3a5684'] as const;
const CLOTHES = ['#e6e2d8', '#2b3440', '#c98a3a', '#3f6ea6', '#8a8f94', '#55704a', '#1d2024'] as const;

export const nightonaSigns: OwnSigns = (into, ctx) => {
  const rnd = mulberry32(83);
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

  /** 20 m of a slope of seats in `rows` rows, with stairs, and people on a share of them. `colour` gives that of a seat. */
  const seats = (sign: 'seatsFlag0' | 'seatsFlag1' | 'seatsBright', rows: number, share: number, colour: (across: number, row: number) => string) =>
    into(sign, (w, h) => {
      const high = h / rows;
      const n = 68;
      const wide = w / n;
      rect('#808488', -8, -8, w + 16, h + 16);
      for (let r = 0; r < rows; r++) {
        const y = h - (r + 1) * high;
        for (let k = 0; k < n; k++) {
          if (k % 34 > 31) continue;
          rect(colour(k / n, r / rows), k * wide + 1, y + high * 0.2, wide - 2, high * 0.7);
          if (rnd() > share * (0.3 + 1.2 * Math.abs(Math.sin(k * 0.15 + r * 0.3)))) continue;
          rect(CLOTHES[Math.floor(rnd() * CLOTHES.length)]!, k * wide + 2, y - high * 0.1, wide - 4, high * 0.8);
          rect(rnd() < 0.4 ? '#4b372a' : '#c09478', k * wide + wide * 0.3, y - high * 0.42, wide * 0.4, high * 0.4);
        }
        rect('rgba(30,32,36,0.3)', -8, y + high * 0.9, w + 16, high * 0.14);
      }
      for (const x of [32, 66]) rect('#9a9d9e', x * wide, -8, wide * 2, h + 16);
    });
  // The upper seats make chequers, large and plain enough to be seen from the lane.
  const chequers = (shift: number) => (u: number, v: number) => FLAG[(Math.floor((u + shift) * 5) + Math.floor(v * 4)) & 1]!;
  seats('seatsFlag0', 16, 0.1, chequers(0));
  seats('seatsFlag1', 16, 0.16, chequers(0.2));
  seats('seatsBright', 16, 0.36, () => SEATS[Math.floor(rnd() * SEATS.length)]!);
  // Between them: boxes behind glass, many of them lit.
  into('suites', (w, h) => {
    rect('#22282e', -8, -8, w + 16, h + 16);
    for (let k = 0; k < 14; k++) {
      const x = (k * w) / 14;
      const lit = rnd() < 0.42;
      shade(x + 4, h * 0.14, w / 14 - 8, h * 0.6, lit ? ['#ffefcc', '#cfa870', '#7c5c3a'] : ['#53707e', '#2b3c48']);
      if (lit) for (let i = 0; i < 2; i++) rect('#2a2420', x + 10 + rnd() * (w / 14 - 26), h * 0.44, 9, h * 0.32);
    }
    rect('#e8e6de', -8, h * 0.84, w + 16, h * 0.3);
    rect('#e8e6de', -8, -8, w + 16, h * 0.1 + 8);
  });
  into('press', (w, h) => {
    rect('#f2f0ea', -8, -8, w + 16, h + 16);
    shade(-8, h * 0.48, w + 16, h * 0.44, ['#6f9fb8', '#2f5468']);
    for (let k = 0; k <= 24; k++) rect('#d8d6ce', (k * w) / 24 - 2, h * 0.48, 4, h * 0.44);
    write(ctx, 'NIGHTONA', w / 2, h * 0.25, h * 0.34, w * 0.34, '#1f4f96', '900');
    for (const s of [-1, 1]) write(ctx, '24 HOURS', w * (0.5 + 0.33 * s), h * 0.25, h * 0.2, w * 0.16, '#d9722c', '800');
  });
  // The house of dark glass in the infield.
  into('darkHouse', (w, h) => {
    rect('#10151b', -8, -8, w + 16, h + 16);
    for (let r = 0; r < 6; r++) {
      for (let k = 0; k < 20; k++) shade((k * w) / 20 + 2, (r * h) / 6 + 2, w / 20 - 4, h / 6 - 4, r > 2 && rnd() < 0.24 ? ['#c89a58', '#6c4c2a'] : rnd() < 0.5 ? ['#1c2a36', '#141c24'] : ['#223240', '#18222c']);
    }
    write(ctx, 'NIGHTONA MOTOR OVAL', w * 0.5, h * 0.19, h * 0.17, w * 0.82, '#f4f4f0', 'italic 900');
    rect('#e8e6de', -8, h * 0.93, w + 16, h * 0.1);
  });
  // Painted on the grass.
  into('grassWord', (w, h) => {
    rect('#4d7a28', -8, -8, w + 16, h + 16);
    for (let k = 0; k < 8; k += 2) rect('#5a8a30', (k * w) / 8, -8, w / 8, h + 16);
    ctx.lineWidth = h * 0.1;
    write(ctx, 'NIGHTONA', w * 0.5, h * 0.5, h * 0.66, w * 0.8, '#f4f2e8', '900');
    for (const x of [0.05, 0.95]) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) rect((i + j) % 2 ? '#f4f2e8' : '#e8a21c', w * x + (i - 2) * h * 0.17, h * 0.5 + (j - 2) * h * 0.17, h * 0.17, h * 0.17);
  });
  into('nameBoard', (w, h) => {
    rect('#14488a', -8, -8, w + 16, h + 16);
    rect('#e8a21c', -8, h * 0.9, w + 16, h * 0.1 + 8);
    write(ctx, 'NIGHTONA', w * 0.5, h * 0.45, h * 0.62, w * 0.93, '#f7f5ee', '900');
  });
  // The numbers of 16 boxes, black on the white wall: that of ours is that of the car.
  into('boxNumbers', (w, h) => {
    rect('#efece4', -8, -8, w + 16, h + 16);
    for (let k = 0; k < 16; k++) write(ctx, String(19 + k), ((k + 0.5) * w) / 16, h * 0.5, h * 0.72, w / 18, '#1b1c1e', '800');
  });
  into('blueWall', (w, h) => {
    rect('#1f74bc', -8, -8, w + 16, h + 16);
    rect('#f0eee6', -8, -8, w + 16, h * 0.14 + 8);
    ['PALMQUELL', 'SUNVELKER', 'PALMQUELL', 'ORLINGA'].forEach((name, k) => write(ctx, name, ((k + 0.5) * w) / 4, h * 0.58, h * 0.44, w * 0.16, '#f4f2ea', '800'));
  });

  // The tall board with the order of the race, as it is read from both sides of it.
  into('pylon', (w, h) => {
    rect('#12161b', -8, -8, w + 16, h + 16);
    rect('#1f74bc', -8, -8, w + 16, h * 0.075 + 8);
    write(ctx, 'LAP', w * 0.5, h * 0.04, h * 0.032, w * 0.7, '#f4f2ea', '800');
    const order = [27, 61, 14, 8, 97, 62, 28, 9, 131, 78, 84, 15, 33];
    order.forEach((no, k) => {
      const y = h * (0.12 + 0.068 * k);
      write(ctx, String(k + 1), w * 0.2, y, h * 0.026, w * 0.2, '#9aa4aa', '700');
      write(ctx, String(no), w * 0.62, y, h * 0.045, w * 0.6, k ? '#ffc23a' : '#6af0d8', '800');
    });
  });
  into('bigScreen', (w, h) => {
    rect('#14181c', -8, -8, w + 16, h + 16);
    ctx.save();
    ctx.beginPath();
    ctx.rect(w * 0.03, h * 0.05, w * 0.94, h * 0.9);
    ctx.clip();
    shade(0, 0, w, h, ['#5fb0e8', '#f2d8a4', '#6b7f48', '#77746c']);
    // A car in a turn.
    ctx.fillStyle = '#157f86';
    ctx.beginPath();
    ctx.ellipse(w * 0.46, h * 0.66, w * 0.24, h * 0.085, 0, 0, 7);
    ctx.ellipse(w * 0.44, h * 0.58, w * 0.08, h * 0.075, 0, 0, 7);
    ctx.fill();
    rect('#0f1418', w * 0.24, h * 0.52, w * 0.035, h * 0.16);
    for (const x of [0.33, 0.58]) {
      ctx.fillStyle = '#121416';
      ctx.beginPath();
      ctx.ellipse(w * x, h * 0.71, h * 0.07, h * 0.075, 0, 0, 7);
      ctx.fill();
    }
    rect('rgba(14,22,34,0.85)', 0, h * 0.8, w, h * 0.2);
    write(ctx, 'NIGHTONA  24 H', w * 0.34, h * 0.87, h * 0.08, w * 0.5, '#f4f2ea', '800');
    write(ctx, '1  27', w * 0.84, h * 0.87, h * 0.08, w * 0.2, '#ffc23a', '800');
    ctx.restore();
  });
  // What stands behind the wall: a chest of drawers with a row of screens and a roof with lamps.
  into('pitCart', (w, h) => {
    rect('#1a1e23', -8, -8, w + 16, h + 16);
    rect('#f4f8ff', w * 0.03, h * 0.03, w * 0.94, h * 0.035);
    for (let k = 0; k < 3; k++) {
      const x = w * (0.05 + 0.31 * k);
      rect(['#2f7fc4', '#e9efe9', '#2f9a78'][k]!, x, h * 0.12, w * 0.28, h * 0.25);
      for (let r = 0; r < 5; r++) rect('rgba(14,22,30,0.55)', x + 6, h * (0.15 + 0.04 * r), w * (0.06 + 0.16 * rnd()), 4);
    }
    for (let k = 0; k < 4; k++) {
      for (let r = 0; r < 4; r++) {
        rect(k === 1 ? '#d9722c' : '#2f4f66', w * (0.03 + 0.24 * k), h * (0.46 + 0.125 * r), w * 0.22, h * 0.11);
        rect('#c8ced2', w * (0.05 + 0.24 * k), h * (0.475 + 0.125 * r), w * 0.18, h * 0.014);
      }
    }
  });
  // The back of a tent with lamps on: shelves, a rail with helmets, a team's cloth.
  into('tentBack', (w, h) => {
    shade(-8, -8, w + 16, h + 16, ['#fff6e2', '#cfc3ac', '#6e675c']);
    rect('#ffffff', w * 0.08, h * 0.04, w * 0.84, h * 0.03);
    rect('#1d6f78', w * 0.05, h * 0.16, w * 0.36, h * 0.36);
    write(ctx, 'PIT CREW', w * 0.23, h * 0.34, h * 0.1, w * 0.3, '#f4e6b8', '800');
    for (let r = 0; r < 3; r++) {
      rect('#4c5054', w * 0.48, h * (0.32 + 0.2 * r), w * 0.46, h * 0.02);
      for (let k = 0; k < 7; k++) rect(['#23282d', '#d9722c', '#e9e7df', '#2f5f8a'][Math.floor(rnd() * 4)]!, w * (0.49 + 0.065 * k), h * (0.2 + 0.2 * r), w * 0.05, h * 0.12);
    }
    for (let k = 0; k < 5; k++) rect(k % 2 ? '#30363c' : '#5b6268', w * (0.05 + 0.075 * k), h * 0.68, w * 0.065, h * 0.4);
  });
  into('lorry', (w, h) => {
    TEAMS.forEach((team, k) => {
      const x = (k * w) / 4;
      rect(k === 3 ? '#e9e7df' : team.panel, x, -8, w / 4, h + 16);
      rect(['#e8b32a', '#e9e7df', '#e2ea2c', '#d9722c'][k]!, x, h * 0.72, w / 4, h * 0.1);
      write(ctx, team.name, x + w / 8, h * 0.4, h * 0.22, w * 0.2, team.ink, '800');
    });
  });
  into('sheds', (w, h) => {
    rect('#ece7da', -8, -8, w + 16, h + 16);
    rect('#2f7fc4', -8, -8, w + 16, h * 0.16 + 8);
    for (let k = 0; k < 14; k++) shade(((k + 0.12) * w) / 14, h * 0.34, w / 19, h * 0.7, k % 3 ? ['#8b8e8e', '#aaaca8'] : ['#4a3e2e', '#8c7146']);
  });
  into('lampBank', (w, h) => {
    rect('#5b6064', -8, -8, w + 16, h + 16);
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = '#fffdf4';
        ctx.beginPath();
        ctx.ellipse(((k + 0.5) * w) / 6, ((r + 0.5) * h) / 3, w / 15, h / 7.4, 0, 0, 7);
        ctx.fill();
      }
    }
  });
};
