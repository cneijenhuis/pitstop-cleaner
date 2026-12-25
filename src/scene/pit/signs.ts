import type { CanvasTexture } from 'three';
import { mulberry32 } from '../../dirt/random.ts';
import { canvas, finish } from '../textures.ts';

/*
 * One picture with everything in the pit lane that is flat and has writing, windows or people on it. All names are
 * invented. Lines that would shimmer from afar are left out or drawn soft.
 */

export const SIGN_SIZE = 2048;

/** Where each picture lies: x, y, width and height in pixels from the upper left corner. */
export const SIGNS = {
  /** 20 m of the gallery front: windows, the green band with its name, windows. */
  upper: [0, 0, 2048, 124],
  banner: [0, 132, 2048, 136],
  lower: [0, 276, 2048, 124],
  /** 10 m of boards along the pit wall and the track. */
  wallGreen: [0, 408, 1024, 104],
  wallWhite: [1024, 408, 1024, 104],
  /** 12 m of the edge of a grandstand roof. */
  edgeWhite: [0, 520, 1024, 64],
  edgeBlue: [1024, 520, 1024, 64],
  team0: [0, 592, 504, 96],
  team1: [512, 592, 504, 96],
  team2: [1024, 592, 504, 96],
  team3: [1536, 592, 504, 96],
  board0: [0, 696, 248, 80],
  board1: [256, 696, 248, 80],
  board2: [512, 696, 248, 80],
  board3: [768, 696, 248, 80],
  board4: [1024, 696, 248, 80],
  board5: [1280, 696, 248, 80],
  board6: [1536, 696, 248, 80],
  board7: [1792, 696, 248, 80],
  /** 20 m of seats with people over the garages. */
  crowd: [0, 784, 1016, 500],
  /** 20 m of a single row on the far side, 0.9 m high: people before seats of either colour, and pale empty seats. */
  farBlue0: [0, 1292, 1016, 46],
  farBlue1: [0, 1346, 1016, 46],
  farBlue2: [0, 1400, 1016, 46],
  farGreen0: [0, 1454, 1016, 46],
  farGreen1: [0, 1508, 1016, 46],
  farGreen2: [0, 1562, 1016, 46],
  farEmpty: [0, 1616, 1016, 46],
  /** 12 m of the roof over the garages from below; its front edge is at the bottom. */
  soffit: [1024, 784, 1016, 760],
  room0: [1024, 1552, 248, 248],
  room1: [1280, 1552, 248, 248],
  room2: [1536, 1552, 248, 248],
  room3: [1792, 1552, 248, 248],
  screens: [0, 1680, 504, 120],
  /** Other backs of garages: shelves with tyres, and a workshop. */
  racks: [0, 1808, 336, 232],
  bench: [344, 1808, 336, 232],
  exit: [640, 1680, 120, 120],
  /** The tall sign at the end of the pit wall: its column, to be read upwards, and its screen; a building with stripes. */
  totem: [688, 1808, 680, 112],
  totemHead: [688, 1928, 504, 112],
  centre: [1376, 1808, 664, 232],
  /** Plain white, for all that has a single colour. */
  plain: [512, 1680, 120, 120],
  /*
   * Spank-Old-Champs, in the places of what only Me Lons has: 20 m of the glazed upper floor; 5 m of garage wall with its
   * door; 5 m of the tower's glass, its control room and its sign; boards; the front and the gable of the old house.
   */
  bays: [0, 0, 2048, 300],
  bridge: [0, 304, 2048, 96],
  door: [0, 784, 336, 232],
  blocks: [344, 784, 336, 232],
  gable: [688, 784, 328, 232],
  towerGlass: [0, 1024, 336, 256],
  control: [344, 1024, 672, 130],
  towerSign: [344, 1162, 504, 118],
  house: [1024, 784, 504, 376],
  houseEnd: [1536, 784, 504, 504],
  roofSheet: [1024, 1168, 504, 376],
  /*
   * Neubürgerring, in the same places: 20 m of the glass bays, and of the white band with boards above them; the bridge; the
   * lit panels over the doors; a door; the wall behind a balcony; 5 m of a round tower's glass; the teams' stand at the
   * wall; figures for the boxes; grey seats, with people and without; a pump.
   */
  glass: [0, 0, 2048, 236],
  boards: [0, 244, 2048, 156],
  door2: [0, 784, 336, 208],
  louvre: [344, 784, 336, 232],
  ringGlass: [688, 784, 328, 208],
  panel0: [0, 1024, 504, 104],
  panel1: [512, 1024, 504, 104],
  panel2: [0, 1136, 504, 104],
  panel3: [512, 1136, 504, 104],
  digits: [0, 1248, 480, 36],
  banner2: [1024, 784, 1016, 80],
  stall: [1024, 872, 504, 264],
  pump: [1536, 872, 120, 264],
  greySeats0: [1024, 1144, 1016, 46],
  greySeats1: [1024, 1198, 1016, 46],
  hall: [1024, 1252, 1016, 200],
  litRooms: [1024, 1460, 1016, 80],
  /*
   * Nightona, in the same places: 20 m of seats that make chequered flags, of bright ones, of the boxes between them and of
   * the house on top; the dark house of the infield; a word on the grass, and on a board that stands on it; numbers for the pit wall; the wall above the
   * turns; the tall board and a screen; and what stands behind the pit wall and in the infield.
   */
  seatsFlag0: [0, 0, 1016, 192],
  seatsFlag1: [1024, 0, 1016, 192],
  seatsBright: [0, 200, 1016, 192],
  suites: [1024, 200, 1016, 88],
  press: [1024, 296, 1016, 96],
  darkHouse: [0, 784, 1016, 200],
  grassWord: [0, 992, 1016, 100],
  boxNumbers: [0, 1100, 1016, 48],
  nameBoard: [0, 1288, 1016, 200],
  blueWall: [0, 1156, 1016, 48],
  sheds: [0, 1212, 1016, 68],
  pylon: [1024, 784, 160, 752],
  bigScreen: [1192, 784, 400, 224],
  pitCart: [1600, 784, 440, 240],
  tentBack: [1192, 1016, 400, 200],
  lampBank: [1600, 1032, 216, 108],
  lorry: [1192, 1224, 848, 88],
  /*
   * Loosail, in the same places: 20 m of both open floors with their rooms, and of the boards on the ledge; a door, its
   * figures and the sandstone between two; 10 m of a glass railing, of the low wall, and the name on the pavilion; screens
   * over the doors and on the roofs; light in three colours; boards along track, turns and stand, the one over the track; and 20 m of a row of seats.
   */
  warmRooms: [0, 0, 2048, 144],
  blueRooms: [0, 152, 2048, 144],
  ledgeBoards: [0, 304, 2048, 96],
  rollDoor: [0, 784, 336, 216],
  stone: [344, 784, 160, 208],
  numbers: [512, 784, 480, 68],
  railing: [512, 860, 504, 40],
  wallJoint: [512, 908, 504, 44],
  houseName: [512, 960, 504, 76],
  doorScreen0: [0, 1044, 504, 92],
  doorScreen1: [512, 1044, 504, 92],
  doorScreen2: [0, 1144, 504, 92],
  doorScreen3: [512, 1144, 504, 92],
  gantryName: [0, 1244, 1016, 168],
  roofScreen0: [1024, 784, 232, 324],
  roofScreen1: [1264, 784, 232, 324],
  turnBoards: [1504, 784, 320, 64],
  washBlue: [1504, 856, 56, 56],
  washViolet: [1568, 856, 56, 56],
  washWarm: [1632, 856, 56, 56],
  farBoards: [1024, 1116, 1016, 60],
  standName: [1024, 1184, 1016, 80],
  sandSeats0: [1024, 1272, 1016, 46],
  sandSeats1: [1024, 1326, 1016, 46],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type Sign = keyof typeof SIGNS;

/** The teams along the lane: our own first, then the neighbours. */
export const TEAMS = [
  { number: '27', name: 'TEAM TIDEWAY', panel: '#0c6a72', ink: '#f4e6b8', board: '#f0b020', mark: '#14282c' },
  { number: '14', name: 'NORDLICHT RACING', panel: '#16305e', ink: '#e8ecf0', board: '#e9ecec', mark: '#1a2230' },
  { number: '61', name: 'ORIOLE SPORT', panel: '#2b3037', ink: '#e2ea2c', board: '#e2ea2c', mark: '#17190c' },
  { number: '8', name: 'EQUIPE MARELUNE', panel: '#dfe2e2', ink: '#1d3a78', board: '#23272c', mark: '#f0f0ea' },
] as const;

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

/** Writes `text` centred at (x, y), `h` pixels high and no wider than `w`. */
export function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, h: number, w: number, colour: string, style = '800'): void {
  ctx.save();
  ctx.font = `${style} ${h / 0.72}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour;
  ctx.translate(x, y + h / 2);
  ctx.scale(Math.min(1, w / ctx.measureText(text).width), 1);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** The mark of the watchmaker: a ring with twelve strokes and two hands. */
function clock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = colour;
  ctx.lineWidth = r * 0.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0.5, Math.PI * 2 - 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.62);
  ctx.lineTo(0, 0);
  ctx.lineTo(r * 0.45, r * 0.25);
  ctx.stroke();
  ctx.restore();
}

/** Draws one of the pictures, in pixels from its own corner. */
export type Into = (sign: Sign, draw: (w: number, h: number) => void) => void;
/** What a track has of its own: it draws into the places kept for it. */
export type OwnSigns = (into: Into, ctx: CanvasRenderingContext2D) => void;

/** The sheet of a track: that of Me Lons, or what all have in common and what `own` draws. */
export function createSignTexture(own?: OwnSigns): CanvasTexture {
  const [c, ctx] = canvas(SIGN_SIZE, SIGN_SIZE);
  const rnd = mulberry32(24);
  ctx.fillStyle = '#4a463e';
  ctx.fillRect(0, 0, SIGN_SIZE, SIGN_SIZE);

  /** Draws into one of the pictures, in pixels from its own corner; the edge is drawn on a little beyond it. */
  const into: Into = (sign, draw) => {
    const [x, y, w, h] = SIGNS[sign];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 4, y - 4, w + 8, h + 8);
    ctx.clip();
    ctx.translate(x, y);
    draw(w, h);
    ctx.restore();
  };
  const rect = (colour: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  const fill = (colour: string) => rect(colour, -8, -8, SIGN_SIZE, SIGN_SIZE);

  into('plain', () => fill('#ffffff'));

  // The gallery: a room behind every few panes, some lit, with people as dark shapes at the glass.
  const windows = (sign: Sign, dark: string[], warm: string[], share: number) =>
    into(sign, (w, h) => {
      const pane = w / 16;
      let room = '';
      for (let k = 0; k < 16; k++) {
        if (k % 2 === 0 || rnd() < 0.3) room = rnd() < share ? warm[Math.floor(rnd() * warm.length)]! : dark[Math.floor(rnd() * dark.length)]!;
        rect(room, k * pane - 1, -8, pane + 2, h + 16);
        // Ceiling lights low in the glass, and a reflection of the bright ground.
        if (rnd() < 0.5) rect('rgba(255,236,190,0.75)', k * pane + rnd() * pane * 0.5, h * (0.12 + 0.15 * rnd()), pane * 0.4, h * 0.05);
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(20,22,26,0.35)');
        g.addColorStop(1, 'rgba(190,150,90,0.22)');
        ctx.fillStyle = g;
        ctx.fillRect(k * pane, 0, pane, h);
        if (rnd() < 0.45) {
          const x = k * pane + pane * (0.25 + 0.5 * rnd());
          ctx.fillStyle = 'rgba(18,16,16,0.85)';
          ctx.beginPath();
          ctx.ellipse(x, h * 0.86, 17, h * 0.33, 0, 0, 7);
          ctx.ellipse(x, h * 0.45, 8, 10, 0, 0, 7);
          ctx.fill();
        }
        rect('#1c1a18', k * pane - 3, -8, 7, h + 16);
      }
      rect('#26231e', 0, h - 5, w, 13);
      rect('#26231e', 0, -8, w, 12);
    });
  if (!own) windows('upper', ['#383026', '#2e2a26', '#41382a'], ['#a07c44', '#7c5e34'], 0.3);
  if (!own) windows('lower', ['#5a4628', '#6a5030'], ['#d8ac60', '#f0cc80', '#b08444'], 0.62);

  const GOLD = '#d8b84a';
  if (!own) into('banner', (w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#26452d');
    g.addColorStop(1, '#3d5c38');
    ctx.fillStyle = g;
    ctx.fillRect(-8, -8, w + 16, h + 16);
    for (let k = 0; k <= 16; k++) rect('rgba(14,26,16,0.55)', (k * w) / 16 - 2, -8, 4, h + 16);
    for (let k = 0; k < 4; k++) {
      const x = ((k + 0.5) * w) / 4;
      clock(ctx, x, h * 0.3, h * 0.2, GOLD);
      write(ctx, 'CHRONOVA', x, h * 0.74, h * 0.3, w * 0.17, GOLD, '700');
    }
  });

  into('wallGreen', (w, h) => {
    fill('#1f4527');
    rect('#d9d6c8', -8, -8, w + 16, 15);
    for (let k = 0; k < 2; k++) {
      const x = ((k + 0.5) * w) / 2;
      clock(ctx, x - w * 0.17, h * 0.56, h * 0.25, GOLD);
      write(ctx, 'CHRONOVA', x + w * 0.04, h * 0.56, h * 0.4, w * 0.3, GOLD, '700');
    }
  });
  const energy = (x: number, y: number, h: number, w: number, ink: string) => {
    // A rising wave in two colours, and the name.
    for (const [dy, colour] of [[-0.18, '#e07a1c'], [0.16, '#2c62b4']] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = h * 0.24;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y + h * (dy + 0.24));
      ctx.quadraticCurveTo(x - w / 2 + h * 0.6, y + h * (dy + 0.3), x - w / 2 + h * 1.15, y + h * (dy - 0.3));
      ctx.stroke();
    }
    write(ctx, 'quellora', x + h * 0.75, y, h * 0.72, w - h * 1.7, ink, '700');
  };
  into('wallWhite', (w, h) => {
    fill('#dedcd6');
    rect('#b9b6ae', -8, h - 8, w + 16, 16);
    for (let k = 0; k < 2; k++) energy(((k + 0.5) * w) / 2, h * 0.5, h * 0.62, w * 0.36, '#23427c');
  });
  into('edgeWhite', (w, h) => {
    fill('#f2efe8');
    for (let k = 0; k < 3; k++) energy(((k + 0.5) * w) / 3, h * 0.5, h * 0.66, w * 0.25, '#23427c');
    for (let k = 0; k <= 3; k++) rect('#7d7a74', (k * w) / 3 - 2, -8, 4, h + 16);
  });
  into('edgeBlue', (w, h) => {
    fill('#1f56a8');
    for (let k = 0; k < 4; k++) {
      if (k % 2) rect('#f0c21a', (k * w) / 4, -8, w / 4, h + 16);
      write(ctx, 'ADERVA', ((k + 0.5) * w) / 4, h * 0.5, h * 0.5, w * 0.19, k % 2 ? '#1f4a94' : '#f4f4ee');
    }
  });

  TEAMS.forEach((team, i) => {
    into(`team${i as 0 | 1 | 2 | 3}`, (w, h) => {
      fill(team.panel);
      rect('rgba(255,255,255,0.14)', 0, 0, h * 1.35, h);
      write(ctx, team.number, h * 0.68, h * 0.5, h * 0.62, h * 1.1, team.ink);
      write(ctx, team.name, h * 1.35 + (w - h * 1.35) / 2, h * 0.42, h * 0.3, (w - h * 1.35) * 0.86, team.ink);
      write(ctx, 'ENDURANCE  ·  LMP', h * 1.35 + (w - h * 1.35) / 2, h * 0.79, h * 0.13, w * 0.5, team.ink, '500');
    });
    // Each number twice: in the colours of the board and turned round, for two cars of a team.
    for (const second of [0, 1]) {
      into(`board${(i * 2 + second) as 0}`, (w, h) => {
        const [paper, ink] = second ? [team.mark, team.board] : [team.board, team.mark];
        fill(paper);
        ctx.fillStyle = ink;
        for (const s of [0, 1]) {
          for (let k = 0; k < 4; k++) {
            const x = s ? w * 0.72 + k * w * 0.075 : w * 0.02 + k * w * 0.075;
            ctx.beginPath();
            ctx.moveTo(x, h + 8);
            ctx.lineTo(x + h * 0.5, -8);
            ctx.lineTo(x + h * 0.5 + w * 0.035, -8);
            ctx.lineTo(x + w * 0.035, h + 8);
            ctx.fill();
          }
        }
        const no = second ? String(Number(team.number) + 1) : team.number;
        rect(paper, w * 0.3, -8, w * 0.4, h + 16);
        write(ctx, no, w * 0.5, h * 0.5, h * 0.7, w * 0.36, ink);
      });
    }
  });

  // Rows of seats, seen as bright steps, with people as small shapes: head, shoulders, legs.
  const people = (sign: Sign, rows: number, share: number, step: string, shade: string, coats: string[], seat: string | null) =>
    into(sign, (w, h) => {
      fill(shade);
      const row = h / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * row;
        rect(step, -8, y + row * 0.72, w + 16, row * 0.3);
        if (seat) for (let x = 0; x < w; x += 13) rect(seat, x, y + row * 0.4, 10, row * 0.36);
        for (let x = 4; x < w - 8; x += 11 + rnd() * 9) {
          // Groups with gaps between them.
          if (rnd() > share * (0.6 + 0.8 * Math.abs(Math.sin(x * 0.012 + r * 1.7)))) continue;
          const s = row * (0.85 + 0.3 * rnd());
          rect(coats[Math.floor(rnd() * coats.length)]!, x - s * 0.17, y + row * 0.98 - s * 0.72, s * 0.36, s * 0.6);
          ctx.fillStyle = rnd() < 0.3 ? '#4a3528' : '#a98468';
          ctx.beginPath();
          ctx.arc(x + s * 0.01, y + row * 0.98 - s * 0.84, s * 0.13, 0, 7);
          ctx.fill();
        }
      }
    });
  const COATS = ['#1c2230', '#2a2826', '#33507e', '#4d4a46', '#15171a', '#3c4a3a', '#23252a', '#b8b4aa', '#5c5a56'];
  if (!own) people('crowd', 15, 0.72, '#a39c8e', '#4a433b', COATS, null);
  // A row on the far side: a figure is 0.45 m wide, a head 0.22 m.
  const DARK = ['#1c2230', '#23252a', '#2a2826', '#15171a', '#2b3a5c', '#33302c', '#3a4048'];
  const BRIGHT = ['#b8b4aa', '#a06a34', '#6f8fb8'];
  const rowOf = (sign: Sign, seat: string, share: number) =>
    into(sign, (w, h) => {
      const m = w / 20;
      fill('#15161a');
      for (let x = 0; x < w; x += 0.5 * m) rect(seat, x + 2, h - 0.62 * m, 0.42 * m, 0.4 * m);
      for (let x = 0.25 * m; x < w - 0.3 * m; x += 0.5 * m) {
        // Groups with gaps between them.
        if (rnd() > share * (0.55 + 0.75 * Math.abs(Math.sin(x * 0.011 + SIGNS[sign][1])))) continue;
        const at = x + (rnd() - 0.5) * 6;
        const top = h - (0.72 + 0.14 * rnd()) * m;
        const coats = rnd() < 0.1 ? BRIGHT : DARK;
        ctx.fillStyle = coats[Math.floor(rnd() * coats.length)]!;
        ctx.beginPath();
        ctx.ellipse(at, top + 0.5 * m, 0.225 * m, 0.32 * m, 0, 0, 7);
        ctx.fill();
        rect(ctx.fillStyle, at - 0.225 * m, top + 0.45 * m, 0.45 * m, m);
        ctx.fillStyle = rnd() < 0.35 ? '#3c2c22' : '#8a6c54';
        ctx.beginPath();
        ctx.arc(at, top + 0.11 * m, 0.11 * m, 0, 7);
        ctx.fill();
      }
    });
  for (const k of [0, 1, 2] as const) {
    rowOf(`farBlue${k}`, '#24407a', 0.95 - 0.12 * k);
    rowOf(`farGreen${k}`, '#3f6a34', 0.95 - 0.12 * k);
  }
  rowOf('farEmpty', '#ffffff', 0);

  // Sheets on steel beams; lamps at the back light them from below.
  if (!own) into('soffit', (w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8a5218');
    g.addColorStop(0.35, '#8c551b');
    g.addColorStop(0.7, '#8a5218');
    g.addColorStop(1, '#6e4620');
    ctx.fillStyle = g;
    ctx.fillRect(-8, -8, w + 16, h + 16);
    for (const [k, at] of [[0.25, 0.24], [0.75, 0.24], [0.25, 0.68], [0.75, 0.68]] as const) {
      ctx.save();
      ctx.translate(k * w, h * at);
      ctx.scale(1, 0.95);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.25);
      glow.addColorStop(0, '#ffd05a');
      glow.addColorStop(0.25, '#f0a52e');
      glow.addColorStop(0.6, 'rgba(206,124,28,0.7)');
      glow.addColorStop(1, 'rgba(190,110,24,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-w * 0.25, -w * 0.25, w * 0.5, w * 0.5);
      ctx.restore();
    }
    for (let y = 0; y < h; y += 9) rect('rgba(40,22,8,0.12)', -8, y, w + 16, 4);
    const STEEL = '#2a1c10';
    ctx.strokeStyle = STEEL;
    const line = (x0: number, y0: number, x1: number, y1: number, width: number) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    for (let k = 0; k <= 6; k++) line(-8, (k * h) / 6, w + 8, (k * h) / 6, k % 2 ? 7 : 11);
    for (let k = 0; k <= 2; k++) line((k * w) / 2, -8, (k * w) / 2, h + 8, 15);
    for (let k = 0; k < 4; k++) for (let r = 0; r < 6; r++) line((k * w) / 4, ((r + (k % 2)) * h) / 6, ((k + 1) * w) / 4, ((r + 1 - (k % 2)) * h) / 6, 5);
  });

  // The back of a garage: a wall of the team with its colours and some shelves.
  TEAMS.forEach((team, i) =>
    into(`room${i as 0 | 1 | 2 | 3}`, (w, h) => {
      fill('#cfcabd');
      ctx.fillStyle = team.panel;
      ctx.beginPath();
      ctx.moveTo(w * 0.35, h);
      ctx.lineTo(w * 0.62, 0);
      ctx.lineTo(w * 1.1, 0);
      ctx.lineTo(w * 1.1, h);
      ctx.fill();
      rect('#fff3d6', 0, 0, w, h * 0.06);
      write(ctx, team.number, w * 0.78, h * 0.32, h * 0.2, w * 0.34, team.ink);
      write(ctx, team.name, w * 0.27, h * 0.3, h * 0.05, w * 0.42, '#30343a');
      for (let k = 0; k < 4; k++) rect(['#33383d', '#8a8f92', '#22262a', '#5d6468'][k]!, w * (0.04 + 0.235 * k), h * (0.62 + 0.05 * (k % 2)), w * 0.2, h * 0.4);
      for (let k = 0; k < 5; k++) rect('#dfe9ee', w * (0.08 + 0.18 * k), h * 0.7, w * 0.05, h * 0.03);
    }),
  );

  into('racks', (w, h) => {
    fill('#5d5a54');
    rect('#ffeac0', 0, 0, w, h * 0.05);
    for (let r = 0; r < 3; r++) {
      const y = h * (0.16 + 0.29 * r);
      for (let x = 6; x < w - 20; x += 34) {
        rect('#17181a', x, y, 30, h * 0.21);
        rect('#2c2e31', x + 3, y + 3, 7, h * 0.21 - 6);
        if (rnd() < 0.7) rect('#c99a28', x + 26, y + 8, 2, h * 0.14);
      }
      rect('#b4b7b8', 0, y + h * 0.215, w, h * 0.022);
    }
    for (const x of [0, 0.33, 0.66, 0.985]) rect('#a4a8aa', x * w, h * 0.1, 5, h * 0.9);
  });
  into('bench', (w, h) => {
    fill('#8c897f');
    rect('#ffeac0', 0, 0, w, h * 0.05);
    rect('#3a4046', 0, h * 0.14, w, h * 0.3);
    for (let k = 0; k < 5; k++) {
      rect('#10151a', w * (0.04 + 0.19 * k), h * 0.18, w * 0.16, h * 0.2);
      rect(k % 2 ? '#6fa2d4' : '#d6e4ea', w * (0.05 + 0.19 * k), h * 0.2, w * 0.14, h * 0.15);
    }
    rect('#c8cbcb', 0, h * 0.6, w, h * 0.03);
    for (let k = 0; k < 4; k++) {
      rect(k % 2 ? '#1c4b7c' : '#2a2e32', w * (0.02 + 0.245 * k), h * 0.65, w * 0.22, h * 0.35);
      for (let r = 0; r < 4; r++) rect('#8f979c', w * (0.04 + 0.245 * k), h * (0.7 + 0.075 * r), w * 0.18, 3);
    }
    for (let k = 0; k < 9; k++) rect(['#d8d4c8', '#30353a', '#c99a28', '#4d6f9a'][k % 4]!, w * (0.03 + 0.105 * k), h * (0.52 - 0.03 * (k % 3)), w * 0.05, h * (0.08 + 0.03 * (k % 3)));
  });
  into('exit', (w, h) => {
    fill('#e6e4dc');
    ctx.fillStyle = '#23693a';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.4, 0, 7);
    ctx.fill();
    // A white arrow: the way out.
    rect('#f0efe8', w * 0.45, h * 0.45, w * 0.1, h * 0.28);
    ctx.beginPath();
    ctx.moveTo(w * 0.3, h * 0.48);
    ctx.lineTo(w * 0.5, h * 0.24);
    ctx.lineTo(w * 0.7, h * 0.48);
    ctx.fill();
  });

  if (!own) into('totem', (w, h) => {
    fill('#1f56a8');
    rect('#f0c21a', -8, -8, 30, h + 16);
    write(ctx, 'ADERVA', w * 0.52, h * 0.5, h * 0.62, w * 0.78, '#f4f4ee', '900');
  });
  if (!own) into('totemHead', (w, h) => {
    fill('#1f56a8');
    rect('#0c0e12', w * 0.05, h * 0.12, w * 0.9, h * 0.76);
    rect('#f0c21a', w * 0.05, h * 0.12, w * 0.05, h * 0.76);
    rect('#f0c21a', w * 0.9, h * 0.12, w * 0.05, h * 0.76);
    write(ctx, '24 H', w * 0.32, h * 0.5, h * 0.42, w * 0.34, '#f2f2ec', '900');
    clock(ctx, w * 0.68, h * 0.5, h * 0.3, '#f0c21a');
  });
  if (!own) into('centre', (w, h) => {
    fill('#dededa');
    rect('#23282e', w * 0.03, h * 0.3, w * 0.62, h * 0.26);
    rect('#23282e', w * 0.03, h * 0.72, w * 0.5, h * 0.24);
    for (let k = 0; k < 16; k++) rect('#8d9296', w * (0.03 + 0.04 * k), h * 0.3, 3, h * 0.26);
    write(ctx, 'CIRCUIT CENTRE', w * 0.24, h * 0.15, h * 0.1, w * 0.4, '#2b3a55');
    // Bands that sweep up along one side.
    ['#b9bfc2', '#a3adb3', '#8b99a4', '#728595', '#5b7086'].forEach((colour, k) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = h * 0.075;
      ctx.beginPath();
      ctx.ellipse(w * 0.72, h * 1.05, w * (0.24 - 0.026 * k), h * (0.95 - 0.09 * k), 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    });
  });

  into('screens', (w, h) => {
    fill('#16191d');
    for (let k = 0; k < 6; k++) {
      const x = w * (0.02 + 0.163 * k);
      rect(k % 3 ? '#4a86c8' : '#cfe2ee', x, h * 0.18, w * 0.14, h * 0.6);
      for (let r = 0; r < 5; r++) rect(k % 3 ? '#dceaf6' : '#3c5a78', x + 5, h * (0.25 + r * 0.1), w * (0.04 + 0.07 * rnd()), 4);
    }
  });

  own?.(into, ctx);
  return finish(c, 8);
}
