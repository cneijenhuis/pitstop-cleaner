/*
 * Spank-Old-Champs: a valley in the woods, a low building with a tower, a wide
 * red stripe, and the hill that rises like a wall behind the dip.
 */
import { mulberry32 } from '../../../dirt/random.ts';
import { riseOf } from '../../../track/lane.ts';
import { SPANK } from '../../../track/spank.ts';
import { createSignTexture } from '../../pit/signs.ts';
import { buildWorkplaces } from '../../pit/workplace.ts';
import type { Track } from '../track.ts';
import { buildBuilding, house } from './building.ts';
import { createLaneTexture, layGround } from './ground.ts';
import { buildHills, edgeOfWood, heightAt } from './hills.ts';
import { ENTRY_TO, EXIT_TO, GARAGES_FROM, LANE_TO, STAND } from './layout.ts';
import { spankSigns } from './signs.ts';
import { buildTrackSide } from './track-side.ts';

export const spank: Track = {
  id: 'spank',
  lane: SPANK,
  reach: [-EXIT_TO, ENTRY_TO],
  garages: [GARAGES_FROM - 12, LANE_TO],
  sun: {
    garages: [[4.9, -1, GARAGES_FROM - 12], [13, 6.9, LANE_TO]],
    roof: null,
    stands: [[STAND.back, -1, STAND.from], [STAND.front - 3, 11, STAND.to]],
  },
  signs: () => createSignTexture(spankSigns),
  lanePicture: () => createLaneTexture(),
  layGround,
  matt: true,
  build(paint, lamps) {
    buildBuilding(paint, lamps);
    buildWorkplaces(paint, lamps, 75, 'arms');
    buildTrackSide(paint, lamps);
    buildHills(paint);
    const rise = paint.rise;
    paint.rise = null;
    paint.lamps = false;
    paint.night = 0.25;
    house(paint, 21, heightAt(21, -102) + 0.4, -102);
    paint.lamps = true;
    paint.night = 0;
    paint.rise = rise;
  },
  glow(halo, spark) {
    for (let z = 5; z < 60; z += 5) halo(3.45, 3.24, z, 0.6, 0.42, 0.1 + 0.001 * z);
    for (const [z, strength] of [[60, 0.03], [84, 0.03]] as const) halo(1.4, 1.6, z, 7, 4, strength);
    const random = mulberry32(19);
    const rise = riseOf(SPANK)!;
    // Telephones and torches in the stands.
    for (let k = 0; k < 90; k++) {
      const row = Math.floor(9 * random());
      const z = STAND.from + 1 + (STAND.to - STAND.from - 2) * random();
      spark(-37.2 - 1.55 * row, 3.4 + 0.62 * row, z, 0.07 + 0.0011 * z, 0.7 + random() ** 2, random);
    }
    // Fires and lamps of those who camp along the wood's edge.
    for (let k = 0; k < 46; k++) {
      const z = -56 + 170 * random();
      const x = edgeOfWood(z) + 3 * random();
      spark(x, heightAt(x, z) - rise.height(z) + 1 + 2.5 * random(), z, 0.12 + 0.12 * random(), 0.6 + random(), random);
    }
  },
};
