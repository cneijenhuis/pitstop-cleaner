/* The Neubürgerring: white, glass and blue, a bridge across the picture, and a long dark stand close opposite. */
import { mulberry32 } from '../../../dirt/random.ts';
import { NEUBUERGER } from '../../../track/neubuerger.ts';
import { createSignTexture } from '../../pit/signs.ts';
import { buildWorkplaces } from '../../pit/workplace.ts';
import type { Track } from '../track.ts';
import { buildBuilding } from './building.ts';
import { buildCountry } from './country.ts';
import { createLaneTexture, layGround } from './ground.ts';
import { ENTRY_TO, EXIT_TO, GARAGES_FROM, GARAGES_TO, STAND } from './layout.ts';
import { ringSigns } from './signs.ts';
import { buildTrackSide } from './track-side.ts';

export const neubuerger: Track = {
  id: 'neubuerger',
  lane: NEUBUERGER,
  reach: [-EXIT_TO, ENTRY_TO],
  garages: [GARAGES_FROM, GARAGES_TO],
  sun: {
    garages: [[4.9, -1, GARAGES_FROM], [13, 8.3, GARAGES_TO]],
    roof: null,
    stands: [[STAND.back, -1, STAND.from], [STAND.front - 6, 15, STAND.to]],
  },
  signs: () => createSignTexture(ringSigns),
  lanePicture: () => createLaneTexture(),
  layGround,
  matt: true,
  build(paint, lamps) {
    buildBuilding(paint, lamps);
    buildWorkplaces(paint, lamps, 60, 'arms');
    buildTrackSide(paint, lamps);
    buildCountry(paint, lamps);
  },
  glow(halo, spark) {
    for (let z = 5; z < 60; z += 5) halo(3.45, 3.24, z, 0.6, 0.42, 0.1 + 0.001 * z);
    for (const [z, strength] of [[52, 0.03], [84, 0.035]] as const) halo(1.6, 2.2, z, 7, 4, strength);
    const random = mulberry32(33);
    // Telephones in the stand.
    for (let k = 0; k < 60; k++) {
      const row = Math.floor(10 * random());
      const z = STAND.from + 1 + (STAND.to - STAND.from - 2) * random();
      spark(STAND.front - 0.1 - 1.6 * row, 3.2 + 0.7 * row, z, 0.07 + 0.0011 * Math.abs(z), 0.6 + random() ** 2, random);
    }
    // Lamps at the ruin's foot.
    for (let k = 0; k < 6; k++) spark(-46 + 4 * k, 29 + 2 * random(), 228, 0.3, 1.2, random);
  },
};
