/* The result of a race: the average, large, and the five stops with their hour and points. */
import { clockText, courseOf, raceName, raceResult, STOP_COUNT } from '../race/course.ts';
import { trackInfo } from '../track/list.ts';
import type { TrackId } from '../track/list.ts';
import { button, element } from './press.ts';
import { SIGNS } from './signs.ts';

export interface RaceResultActions {
  again(): void;
  menu(): void;
}

export function createRaceResult(overlay: HTMLElement, actions: RaceResultActions) {
  const screen = element('div', 'screen shade total', overlay);
  screen.hidden = true;
  const panel = element('div', 'panel', screen);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Result of the race');
  const head = element('div', 'head', panel);
  const heading = element('h2', '', head);
  const average = element('div', 'average', head);
  const fresh = element('div', 'fresh', head, 'New best');
  const list = element('ol', '', panel);
  const rows = Array.from({ length: STOP_COUNT }, () => {
    const row = element('li', '', list);
    const [sign, time, word, points] = ['sign', 'time', 'word', 'points'].map((name) => element('span', name, row));
    return { sign: sign!, time: time!, word: word!, points: points! };
  });
  const row = element('div', 'row', panel);
  button('quiet', row, 'Menu', () => actions.menu());
  const again = button('primary', row, 'New race', () => actions.again());

  return {
    /** The five stops' points on a track, which is `named` where there is more than one; null takes the screen away. */
    show(result: { points: readonly number[]; best: boolean; track: TrackId; named: boolean } | null): void {
      screen.hidden = !result;
      if (!result) return;
      heading.textContent = result.named ? `${raceName(result.track)} \u00b7 ${trackInfo(result.track).name}` : raceName(result.track);
      average.textContent = String(raceResult(result.points));
      fresh.hidden = !result.best;
      courseOf(result.track).stops.forEach((stop, i) => {
        const row = rows[i]!;
        row.sign.innerHTML = SIGNS[stop.sign];
        row.time.textContent = clockText(stop.time);
        row.word.textContent = stop.word;
        row.points.textContent = String(result.points[i] ?? 0);
      });
    },
    focus(): void {
      again.focus({ preventScroll: true });
    },
  };
}
