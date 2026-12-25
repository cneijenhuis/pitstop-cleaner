/*
 * The choice of track in one row: its name and a drawing of its course, changed by the arrows on either side,
 * by the arrow keys or by a swipe.
 */
import { nextTrack, trackInfo } from '../track/list.ts';
import type { TrackId } from '../track/list.ts';
import { button, element } from './press.ts';

/** A finger that has gone this far sideways has swiped (px). */
const SWIPE = 40;

export const courseDrawing = (outline: string) =>
  `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${outline}"/></svg>`;

const arrow = (d: string) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

export function createTrackRow(parent: HTMLElement, tracks: readonly TrackId[], choose: (id: TrackId) => void) {
  let chosen: TrackId = tracks[0]!;
  const go = (step: number) => choose(nextTrack(chosen, step, tracks));
  const row = element('div', 'track-row', parent);
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Track');
  const before = button('turn', row, '', () => go(-1));
  before.innerHTML = arrow('M15 5l-7 7 7 7');
  const shown = element('div', 'track', row);
  // Said by a screen reader when it changes.
  shown.setAttribute('role', 'status');
  const drawing = element('span', 'course', shown);
  const words = element('span', 'words', shown);
  const name = element('span', 'name', words);
  const country = element('span', 'country', words);
  const after = button('turn', row, '', () => go(1));
  after.innerHTML = arrow('M9 5l7 7-7 7');

  row.addEventListener('keydown', (event) => {
    const e = event as KeyboardEvent;
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    // A held key is one change: each builds a pit lane.
    if (!e.repeat) go(step);
  });
  let from: number | null = null;
  // A swipe that begins on an arrow is that arrow's press. A mouse released outside leaves no start behind.
  row.addEventListener('pointerdown', () => (from = null), true);
  shown.addEventListener('pointerdown', (e) => {
    from = (e as PointerEvent).clientX;
  });
  row.addEventListener('pointercancel', () => (from = null));
  row.addEventListener('pointerup', (e) => {
    const far = from === null ? 0 : (e as PointerEvent).clientX - from;
    from = null;
    if (Math.abs(far) >= SWIPE) go(far < 0 ? 1 : -1);
  });

  return {
    show(id: TrackId): void {
      chosen = id;
      const track = trackInfo(id);
      drawing.innerHTML = courseDrawing(track.outline);
      name.textContent = track.name;
      country.textContent = track.country;
      const said = (step: number) => {
        const other = trackInfo(nextTrack(id, step, tracks));
        return `${other.name}, ${other.country}`;
      };
      before.setAttribute('aria-label', `Previous track: ${said(-1)}`);
      after.setAttribute('aria-label', `Next track: ${said(1)}`);
    },
  };
}
