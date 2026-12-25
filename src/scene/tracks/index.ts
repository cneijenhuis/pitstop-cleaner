import type { TrackId } from '../../track/list.ts';
import { lons } from './lons/index.ts';
import { loosail } from './loosail/index.ts';
import { neubuerger } from './neubuerger/index.ts';
import { nightona } from './nightona/index.ts';
import { spank } from './spank/index.ts';
import type { Track } from './track.ts';

/** The tracks that are built. */
const TRACKS: Partial<Record<TrackId, Track>> = { lons, spank, neubuerger, nightona, loosail };

export function trackOf(id: TrackId): Track {
  const track = TRACKS[id];
  if (!track) throw new Error(`track "${id}" is not built`);
  return track;
}
