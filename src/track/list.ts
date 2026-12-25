/*
 * The tracks: their ids, names and a line drawing of each course for the menu. Pure. A track is offered once its
 * scenery is built; the others are not shown at all.
 */

export type TrackId = 'lons' | 'spank' | 'neubuerger' | 'nightona' | 'loosail';

export interface TrackInfo {
  id: TrackId;
  /** A name of our own: there is no licence for those of real tracks, which no player sees. */
  name: string;
  country: string;
  /** The course as one SVG path in a square of 100: our own drawing, roughly to shape, north up. */
  outline: string;
}

export const TRACKS: readonly TrackInfo[] = [
  {
    id: 'lons',
    name: 'Me Lons',
    country: 'France',
    outline: 'M31 34L30 14Q30 4 38 6Q43 8 44 14L52 17L55 25L65 48L69 52L69 57L83 85Q87 95 78 93L55 76L45 70L37 74L30 68L37 59L29 53L35 45Z',
  },
  {
    id: 'spank',
    name: 'Spank-Old-Champs',
    country: 'Belgium',
    outline: 'M5 73L13 65L21 56L26 45L39 37L60 24L79 24L87 27L95 39L91 40L85 34L65 37L62 42L63 50L69 53L80 57L82 61L79 66L92 71L90 77L84 80L78 78L68 67L64 59L52 55L44 55L35 59L26 60L18 64L9 74Q3 78 5 73Z',
  },
  {
    id: 'neubuerger',
    name: 'Neubürgerring',
    country: 'Germany',
    outline: 'M20 75L37 83Q46 86 45 78L34 73L41 68L51 75L57 65L69 71L76 61L90 60L85 49L94 39L79 32L82 24L69 26L71 15L59 11L50 22L38 17L31 30L17 33L20 43L9 49L22 53L24 61L12 64L13 72Z',
  },
  {
    id: 'nightona',
    name: 'Nightona',
    country: 'USA',
    outline: 'M8 45C6 26 22 24 36 25L66 27C86 28 96 38 94 52C92 68 78 70 66 68L60 56Q58 50 65 47Q70 40 61 39L47 39Q40 41 43 48L53 56Q56 64 48 66L46 74L28 68C14 64 9 58 8 45Z',
  },
  {
    id: 'loosail',
    name: 'Loosail',
    country: 'Qatar',
    outline: 'M58 95L26 34Q21 22 31 22L43 30L52 34L51 20Q56 12 62 20L68 34Q74 40 77 32L83 14Q90 8 92 18L88 32L74 45Q68 52 76 57L93 58Q98 64 90 69L78 72L66 93Q62 100 58 95Z',
  },
];

/** The tracks whose scenery is built. */
export const BUILT: readonly TrackId[] = ['lons', 'spank', 'neubuerger', 'nightona', 'loosail'];

export const trackInfo = (id: TrackId): TrackInfo => TRACKS.find((t) => t.id === id)!;

export const isTrack = (id: unknown, among: readonly TrackId[] = BUILT): id is TrackId => among.includes(id as TrackId);

/** The track `step` places on from `id` among those offered, round and round. */
export const nextTrack = (id: TrackId, step: number, among: readonly TrackId[]): TrackId => among[(among.indexOf(id) + step + among.length) % among.length]!;
