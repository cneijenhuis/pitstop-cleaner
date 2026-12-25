import type { TrackId } from '../../track/list.ts';
import { SPANK } from '../../track/spank.ts';
import { lons } from './lons/index.ts';
import type { Track } from './track.ts';

/** The tracks that are built. */
const TRACKS: Partial<Record<TrackId, Track>> = { lons, spank: { ...lons, id: 'spank', lane: SPANK } };

export function trackOf(id: TrackId): Track {
  const track = TRACKS[id];
  if (!track) throw new Error(`track "${id}" is not built`);
  return track;
}
