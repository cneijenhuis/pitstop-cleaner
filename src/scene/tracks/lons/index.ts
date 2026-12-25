/* Me Lons, after the pit lane of Le Mans: the great roof over the garages, a glazed gallery, stands across the straight. */
import { mulberry32 } from '../../../dirt/random.ts';
import { LONS } from '../../../track/lons.ts';
import { createSignTexture } from '../../pit/signs.ts';
import { buildWorkplaces } from '../../pit/workplace.ts';
import type { Track } from '../track.ts';
import { buildEnds } from './ends.ts';
import { buildGarages } from './garages.ts';
import { createLaneTexture, layGround } from './ground.ts';
import { ENTRY_TO, EXIT_TO, LANE_FROM, LANE_TO } from './layout.ts';
import { buildTrackSide } from './track-side.ts';

export const lons: Track = {
  id: 'lons',
  lane: LONS,
  reach: [-EXIT_TO, ENTRY_TO],
  garages: [LANE_FROM, LANE_TO],
  sun: {
    garages: [[4.9, -1, LANE_FROM], [16, 13.4, LANE_TO]],
    roof: [[-1.5, 12.5, LANE_FROM], [16, 13.3, LANE_TO]],
    stands: [[-53, -1, -58], [-36, 10.1, 150]],
  },
  signs: () => createSignTexture(),
  lanePicture: (mirrored) => createLaneTexture(mirrored),
  layGround,
  build(paint, lamps) {
    buildGarages(paint, lamps);
    buildTrackSide(paint, lamps);
    buildWorkplaces(paint, lamps, LANE_TO);
    buildEnds(paint);
  },
  glow(halo, spark) {
    for (let z = 6; z < 50; z += 5) for (const x of [3.45, -0.8]) halo(x, 3.18, z, 0.5, 0.36, 0.08 + 0.001 * z);
    for (const [z, strength] of [[60, 0.03], [84, 0.03]] as const) halo(1.4, 1.6, z, 7, 4, strength);
    // Telephones and torches in the stands on the other side, seen at night only.
    const random = mulberry32(19);
    for (let k = 0; k < 170; k++) {
      const row = Math.floor(7 * random());
      const [x, y, z] = [-34.9 - 1.89 * row, 2.95 + 0.6 * row, -56 + 200 * random()];
      if (z > 40 && z < 50 || z > 92 && z < 112 || z > -14 && z < -4) continue;
      const [r, bright] = [0.07 + 0.0011 * Math.abs(z), 0.7 + random() ** 2];
      spark(x, y, z, r, bright, random);
    }
  },
};
