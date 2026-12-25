import { mulberry32 } from '../../../dirt/random.ts';
import { write } from '../../pit/signs.ts';
import type { OwnSigns } from '../../pit/signs.ts';

/* The pictures that only Loosail has. All brands are invented. */

const MAROON = '#7a1a3c';
const TEAL = '#0f8f92';
const WHITE = '#f2f0e8';

export const desertSigns: OwnSigns = (into, ctx) => {
  const rnd = mulberry32(83);
  const rect = (colour: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  const shade = (x: number, y: number, w: number, h: number, stops: readonly string[], across = false) => {
    const g = across ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + h);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  };
  /** Three waves, one over the other, like dunes. */
  const dunes = (x: number, y: number, w: number, h: number, colours: readonly string[]) =>
    colours.forEach((colour, k) => {
      const at = y + h * (0.3 + 0.24 * k);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, at + h * 0.1);
      ctx.bezierCurveTo(x + w * (0.2 + 0.1 * k), at - h * 0.25, x + w * (0.45 + 0.1 * k), at + h * 0.4, x + w, at - h * 0.08);
      ctx.lineTo(x + w, y + h);
      ctx.fill();
    });

  // 20 m of either floor: dark glass, lit from inside at night; people as dark shapes at it.
  const rooms = (sign: 'warmRooms' | 'blueRooms', lights: readonly (readonly [string, string, string])[]) =>
    into(sign, (w, h) => {
      const pane = w / 20;
      for (let k = 0; k < 5; k++) {
        const colours = lights[k % lights.length]!;
        shade((k * w) / 5 - 2, -8, w / 5 + 4, h + 16, colours);
        for (const at of [0.12, 0.38, 0.62, 0.88]) rect('rgba(255,250,240,0.85)', (k + at) * (w / 5) - 9, h * 0.09, 18, 6);
      }
      for (let i = 0; i < 26; i++) {
        const x = w * rnd();
        ctx.fillStyle = 'rgba(16,16,24,0.9)';
        ctx.beginPath();
        ctx.roundRect(x, h * 0.6, 34, h * 0.5, 10);
        ctx.ellipse(x + 17, h * 0.5, 9, 12, 0, 0, 7);
        ctx.fill();
      }
      // The band of pierced metal under the ceiling, and the frames of the panes.
      rect('rgba(70,78,76,0.75)', -8, -8, w + 16, 16);
      for (let k = 0; k <= 20; k++) rect('#14181c', k * pane - 3, -8, 6, h + 16);
      rect('#14181c', -8, h * 0.72, w + 16, 4);
    });
  rooms('warmRooms', [['#ffe7b8', '#e0a860', '#6a4424'], ['#ffdca0', '#c98c48', '#58381e'], ['#30343a', '#23272c', '#16191c'], ['#ffeccb', '#e6b878', '#6f4a2a']]);
  rooms('blueRooms', [['#8fb4ff', '#3a63d8', '#16265e'], ['#c6a0ff', '#7c44dc', '#2c1660'], ['#90d8ff', '#2f8ad0', '#123a60'], ['#b48cff', '#5a3ad0', '#201654']]);

  into('ledgeBoards', (w, h) => {
    const names = [['ZAFIRENDO', TEAL, WHITE], ['SAHLUNOR', WHITE, '#1b3f78']] as const;
    for (let k = 0; k < 4; k++) {
      const [name, back, ink] = names[k % 2]!;
      const x = (k * w) / 4;
      rect(back, x - 2, -8, w / 4 + 4, h + 16);
      dunes(x + 22, h * 0.2, h * 0.75, h * 0.6, [ink]);
      write(ctx, name, x + w * 0.14, h * 0.5, h * 0.52, w * 0.18, ink, '800');
    }
    rect('rgba(20,30,34,0.5)', -8, h - 5, w + 16, 14);
  });
  into('rollDoor', (w, h) => {
    rect('#ecebe5', -8, -8, w + 16, h + 16);
    // Broad slats, and a strip of dark panes at the height of the eyes.
    for (let k = 1; k < 5; k++) rect('#bfbdb4', -8, (k * h) / 5, w + 16, 3);
    for (let k = 0; k < 5; k++) {
      rect('#1b2126', w * (0.045 + 0.19 * k), h * 0.44, w * 0.15, h * 0.115);
      rect('#5f7380', w * (0.05 + 0.19 * k), h * 0.45, w * 0.06, h * 0.05);
    }
    rect('#4a4d4e', -8, h - 6, w + 16, 14);
    for (const x of [-8, w - 5]) rect('#8f8d85', x, -8, 13, h + 16);
  });
  into('stone', (w, h) => {
    // Courses of sandstone blocks: two to a course at the front, on the left; and the side of the pier.
    rect('#a08a66', -8, -8, w + 16, h + 16);
    const rows = 9;
    for (let r = 0; r < rows; r++) {
      const y = (r * h) / rows;
      const cut = r % 2 ? 0.3 : 0.7;
      for (const [a, b] of [[0, cut / 2], [cut / 2, 0.5], [0.5, 0.5 + cut / 2], [0.5 + cut / 2, 1]] as const) {
        const v = rnd();
        rect(`rgb(${206 + 24 * v},${184 + 22 * v},${146 + 22 * v})`, a * w + (a ? 1 : -8), y + 1, (b - a) * w - (b < 1 ? 1 : -8), h / rows - 2);
      }
    }
    for (let i = 0; i < 260; i++) rect(`rgba(${rnd() < 0.5 ? '120,96,62' : '250,236,206'},0.16)`, w * rnd(), h * rnd(), 2 + 7 * rnd(), 2);
  });
  into('numbers', (w, h) => {
    rect('#ecebe5', -8, -8, w + 16, h + 16);
    for (let k = 0; k < 10; k++) write(ctx, String(k), ((k + 0.5) * w) / 10, h * 0.5, h * 0.86, w / 11, '#17191b', '900');
  });
  for (const [sign, colour] of [['washBlue', '#9fbcff'], ['washViolet', '#c0a2ff'], ['washWarm', '#ffd9a6']] as const) into(sign, (w, h) => rect(colour, -8, -8, w + 16, h + 16));
  into('railing', (w, h) => {
    shade(-8, -8, w + 16, h + 16, ['#a9c0c8', '#7f9aa4', '#667e88']);
    rect('#d9dfe0', -8, -8, w + 16, 12);
    for (let k = 0; k <= 8; k++) rect('#4f6068', (k * w) / 8 - 2, -8, 4, h + 16);
  });
  into('wallJoint', (w, h) => {
    rect('#e4e0d4', -8, -8, w + 16, h + 16);
    for (let i = 0; i < 40; i++) rect(`rgba(90,84,70,${0.05 + 0.1 * rnd()})`, w * rnd(), h * rnd() * 0.5, 4 + 14 * rnd(), h * 0.6);
    rect('#8d8776', -8, h - 6, w + 16, 14);
    for (const x of [0, 0.5]) rect('#7d786a', x * w, -8, 3, h + 16);
  });
  into('houseName', (w, h) => {
    rect('#c9a86a', -8, -8, w + 16, h + 16);
    rect('#3d3428', 3, 3, w - 6, h - 6);
    write(ctx, 'LOOSAIL', w * 0.5, h * 0.32, h * 0.36, w * 0.7, '#fff6e0', '800');
    write(ctx, 'PIT BUILDING', w * 0.5, h * 0.78, h * 0.24, w * 0.7, '#fff6e0', '600');
  });

  // The screens over the doors: each a colour of its own.
  const screen = (sign: 'doorScreen0' | 'doorScreen1' | 'doorScreen2' | 'doorScreen3', colours: readonly string[], waves: readonly string[], text: string) =>
    into(sign, (w, h) => {
      shade(-8, -8, w + 16, h + 16, colours, true);
      dunes(-8, h * 0.1, w + 16, h * 0.9 + 8, waves);
      write(ctx, text, w * 0.5, h * 0.44, h * 0.42, w * 0.7, '#ffffff', '900');
    });
  screen('doorScreen0', ['#1240c8', '#1c8cf0'], ['rgba(60,190,255,0.75)', 'rgba(20,70,200,0.8)'], 'LOOSAIL');
  screen('doorScreen1', ['#0a8a72', '#18c890'], ['rgba(110,240,190,0.7)', 'rgba(8,110,100,0.8)'], '10 HOURS');
  screen('doorScreen2', ['#4c1ec0', '#9a3cf0'], ['rgba(190,130,255,0.7)', 'rgba(70,30,170,0.8)'], 'LOOSAIL');
  screen('doorScreen3', ['#0f7fa8', '#22d0e0'], ['rgba(150,245,250,0.7)', 'rgba(10,90,140,0.8)'], 'ZAFIRENDO');
  // Those on the roofs are tall: the name to be read upwards, and the order of the race.
  into('roofScreen0', (w, h) => {
    shade(-8, -8, w + 16, h + 16, ['#6a2ce0', '#2a5cf0', '#18b4e0']);
    dunes(-8, h * 0.55, w + 16, h * 0.45 + 8, ['rgba(140,220,255,0.6)', 'rgba(40,60,190,0.7)']);
    ['LOO', 'SAIL'].forEach((text, k) => write(ctx, text, w * 0.5, h * (0.24 + 0.24 * k), h * 0.17, w * 0.86, '#ffffff', '900'));
  });
  into('roofScreen1', (w, h) => {
    rect('#0c1220', -8, -8, w + 16, h + 16);
    rect('#1c8cf0', -8, -8, w + 16, h * 0.13 + 8);
    write(ctx, '10 HOURS', w * 0.5, h * 0.066, h * 0.065, w * 0.8, '#ffffff', '800');
    [27, 61, 14, 8, 97, 33, 9].forEach((no, k) => {
      const y = h * (0.21 + 0.115 * k);
      write(ctx, String(k + 1), w * 0.17, y, h * 0.05, w * 0.2, '#8fa4b8', '700');
      rect(k ? '#e8eaec' : '#f0b020', w * 0.32, y - h * 0.042, w * 0.56, h * 0.084);
      write(ctx, String(no), w * 0.6, y, h * 0.06, w * 0.4, '#12161c', '900');
    });
  });

  into('farBoards', (w, h) => {
    const names = [['LOOSAIL', '#f0ede4', MAROON], ['Ostrelle', '#f0ede4', '#23292f'], ['SAHLUNOR', '#1b3f78', WHITE], ['lumedo', TEAL, WHITE]] as const;
    names.forEach(([name, back, ink], k) => {
      rect(back, (k * w) / 4 - 2, -8, w / 4 + 4, h + 16);
      write(ctx, name, ((k + 0.5) * w) / 4, h * 0.5, h * 0.5, w * 0.2, ink, '800');
    });
  });
  into('turnBoards', (w, h) => {
    rect(MAROON, -8, -8, w + 16, h + 16);
    write(ctx, 'LOOSAIL', w * 0.5, h * 0.5, h * 0.5, w * 0.8, WHITE, '800');
  });
  into('gantryName', (w, h) => {
    rect(MAROON, -8, -8, w + 16, h + 16);
    // White saw-teeth at its left end.
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    for (let k = 0; k < 5; k++) {
      ctx.lineTo(w * 0.08, (h * (k + 0.5)) / 5);
      ctx.lineTo(w * 0.045, (h * (k + 1)) / 5);
    }
    ctx.lineTo(-8, h + 8);
    ctx.fill();
    write(ctx, 'LOOSAIL', w * 0.53, h * 0.5, h * 0.62, w * 0.82, WHITE, '900');
  });
  into('standName', (w, h) => {
    rect('#f0eee8', -8, -8, w + 16, h + 16);
    write(ctx, 'LOOSAIL', w * 0.5, h * 0.5, h * 0.66, w * 0.6, MAROON, '900');
    for (const x of [0.06, 0.86]) dunes(w * x, h * 0.15, h * 1.2, h * 0.7, [TEAL, '#cda25a']);
  });

  // 20 m of one row, 0.9 m high: seats in sand and white, and people, many of them in white.
  const row = (sign: 'sandSeats0' | 'sandSeats1', share: number) =>
    into(sign, (w, h) => {
      const m = w / 20;
      rect('#a99b80', -8, -8, w + 16, h + 16);
      rect('#d3c4a2', -8, h - 0.6 * m, w + 16, 0.36 * m);
      for (let x = 0; x < w; x += 0.5 * m) rect('rgba(90,78,58,0.5)', x, h - 0.6 * m, 2, 0.36 * m);
      for (let x = 0.25 * m; x < w; x += 0.5 * m) {
        if (rnd() > share * (0.4 + 1.1 * Math.abs(Math.sin(x * 0.013 + share * 9)))) continue;
        const top = h - (0.74 + 0.12 * rnd()) * m;
        rect(['#efece2', '#e6e2d6', '#23262a', '#2f5a8a', '#0f8f92', '#efece2', '#8d5a3a'][Math.floor(7 * rnd())]!, x - 0.21 * m, top + 0.2 * m, 0.42 * m, 0.5 * m);
        rect(rnd() < 0.45 ? '#f2f0e8' : '#7d5a42', x - 0.1 * m, top, 0.21 * m, 0.22 * m);
      }
    });
  row('sandSeats0', 0.72);
  row('sandSeats1', 0.34);
};
