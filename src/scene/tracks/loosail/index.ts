/* Loosail: a white building of wide roofs over sandstone and screens, pale concrete, and flat desert under tall floodlights. */
import { mulberry32 } from '../../../dirt/random.ts';
import { LOOSAIL } from '../../../track/loosail.ts';
import { createSignTexture } from '../../pit/signs.ts';
import { buildWorkplaces } from '../../pit/workplace.ts';
import type { Track } from '../track.ts';
import { buildBuilding } from './building.ts';
import { buildDesert } from './desert.ts';
import { createLaneTexture, layGround } from './ground.ts';
import { HOURS } from './hours.ts';
import { ENTRY_TO, EXIT_TO, GARAGES_FROM, GARAGES_TO, MAST, MASTS, ROOF, STAND } from './layout.ts';
import { desertSigns } from './signs.ts';
import { buildTrackSide } from './track-side.ts';

export const loosail: Track = {
  id: 'loosail',
  lane: LOOSAIL,
  reach: [-EXIT_TO, ENTRY_TO],
  garages: [GARAGES_FROM, GARAGES_TO],
  sun: {
    // A low sun shines between the seats of the stand and its roof.
    garages: [[4.9, -1, GARAGES_FROM], [14, ROOF.y, GARAGES_TO]],
    roof: [[ROOF.x, ROOF.y, GARAGES_FROM], [14, ROOF.y + 0.6, GARAGES_TO]],
    stands: [[STAND.back, -1, STAND.from], [STAND.front - 14, 9.4, STAND.to]],
  },
  signs: () => createSignTexture(desertSigns),
  lanePicture: () => createLaneTexture(),
  layGround,
  matt: true,
  flood: 0.7,
  hours: HOURS,
  build(paint, lamps) {
    buildBuilding(paint, lamps);
    buildWorkplaces(paint, lamps, 60, 'wall');
    buildTrackSide(paint, lamps);
    buildDesert(paint, lamps);
  },
  glow(halo, spark) {
    for (let z = 5; z < 60; z += 5) halo(3.9, 3.6, z, 0.5, 0.3, 0.06 + 0.001 * z);
    for (const [x, z] of MASTS) halo(x, MAST, z, 5, 4, 0.05);
    halo(1.6, 2.4, 84, 7, 4, 0.03);
    const random = mulberry32(57);
    // Telephones in the stand, and the lights of the town on the horizon.
    for (let k = 0; k < 90; k++) {
      const row = Math.floor(10 * random());
      const z = STAND.from + 1 + (STAND.to - STAND.from - 2) * random();
      spark(STAND.front - 0.1 - 1.6 * row, 3.2 + 0.7 * row, z, 0.07 + 0.0011 * Math.abs(z), 0.6 + random() ** 2, random);
    }
    for (let k = 0; k < 60; k++) spark(-170 + 150 * random(), 1 + 9 * random() ** 2, 236, 0.35, 0.8 + random(), random);
  },
};
