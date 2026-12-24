/* The lane of Me Lons, after that of Le Mans: both turns go to the right for who drives through them. Pure. */
import type { Bend } from '../round/bends.ts';
import type { Lane } from './lane.ts';

/** The pit entry; the very wide turn after the exit, which lane and track share; and where the track comes onto the straight. */
export const ENTRY: Bend = { way: 1, from: 104, radius: 60, ramp: 14, until: 0.95 };
export const EXIT: Bend = { way: -1, from: 45, radius: 300, ramp: 15, until: 2 };
export const CORNER: Bend = { way: 1, from: 192, radius: 46, ramp: 12, until: 1.45 };

export const LONS: Lane = { entry: ENTRY, exit: EXIT };
