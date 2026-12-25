/* Nightona: no building at the lane, but a low wall with the teams' canopies; a great stand, banked turns, palms, and light everywhere. */
import { mulberry32 } from '../../../dirt/random.ts';
import { NIGHTONA } from '../../../track/nightona.ts';
import { createSignTexture } from '../../pit/signs.ts';
import { buildWorkplaces } from '../../pit/workplace.ts';
import type { Track } from '../track.ts';
import { createLaneTexture, layGround } from './ground.ts';
import { buildInfield, LIGHTS } from './infield.ts';
import { ENTRY_TO, EXIT_TO, highEdge, STAND, topOf, WALL, WHEEL } from './layout.ts';
import { buildPitWall, TUBES } from './pit-wall.ts';
import { nightonaSigns } from './signs.ts';
import { buildTrackSide } from './track-side.ts';

export const nightona: Track = {
  id: 'nightona',
  mirrored: true,
  lane: NIGHTONA,
  reach: [-EXIT_TO, ENTRY_TO],
  garages: [WALL.from, WALL.to],
  sun: {
    garages: [[5.6, -1, WALL.from], [10, 3.2, WALL.to]],
    roof: null,
    stands: [[highEdge(20) - STAND.top[0], -1, STAND.from], [highEdge(20) - STAND.deck[0], 30, STAND.to]],
  },
  signs: () => createSignTexture(nightonaSigns),
  // There is no word on the ground.
  lanePicture: () => createLaneTexture(),
  layGround,
  matt: true,
  flood: 0.5,
  build(paint, lamps) {
    buildPitWall(paint, lamps);
    buildWorkplaces(paint, lamps, 60, 'wall');
    buildTrackSide(paint, lamps);
    buildInfield(paint, lamps);
  },
  glow(halo, spark) {
    for (const z of TUBES) if (z > 3 && z < 60) halo(1.6, 3.3, z, 2.4, 0.5, 0.09 + 0.001 * z);
    halo(1.6, 2.2, 66, 7, 4, 0.03);
    const random = mulberry32(57);
    // Telephones in the stand.
    for (let k = 0; k < 110; k++) {
      const z = -70 + 200 * random();
      const up = random();
      const [a, b] = random() < 0.4 ? [STAND.low, STAND.deck] : [STAND.high, STAND.top];
      spark(highEdge(z) - a[0] - (b[0] - a[0]) * up + 0.4, topOf(z) + a[1] + (b[1] - a[1]) * up + 0.8, z, 0.13 + 0.001 * Math.abs(z), 0.6 + random() ** 2, random);
    }
    // The big wheel.
    for (const [r, n] of [[WHEEL.r, 36], [WHEEL.r * 0.66, 18], [WHEEL.r * 0.33, 12]] as const) {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        spark(WHEEL.x + r * Math.cos(a), WHEEL.r + 3 + r * Math.sin(a), WHEEL.z - 0.6, 0.42, 1.7, random);
      }
    }
    for (const [x, y, z] of LIGHTS) halo(x, y, z, 5, 4, 0.12);
  },
};
