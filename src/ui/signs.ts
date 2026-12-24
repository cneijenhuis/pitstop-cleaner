/* The small signs for the hour of a race's stop: the sun, the sun at the horizon, the moon. */
import type { Sign } from '../race/course.ts';

const svg = (paths: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const SIGNS: Record<Sign, string> = {
  sun: svg('<circle cx="12" cy="12" r="4.500" fill="currentColor"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M4.900 4.900l1.800 1.800M17.300 17.300l1.800 1.800M19.100 4.900l-1.800 1.800M6.700 17.300l-1.800 1.800"/>'),
  low: svg('<path d="M7 17a5 5 0 0 1 10 0z" fill="currentColor"/><path d="M2 17h20M6 21h12M12 6v2.500M4.500 10l1.800 1.800M19.500 10l-1.800 1.800"/>'),
  moon: svg('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" fill="currentColor"/>'),
};
