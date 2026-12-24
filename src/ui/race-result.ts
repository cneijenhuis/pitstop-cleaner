/* The result of a race: the average, large, and the five stops with their hour and points. */
import { clockText, raceResult, STOPS } from '../race/course.ts';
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
  const heading = element('h2', '', head, '24 hours');
  const average = element('div', 'average', head);
  const fresh = element('div', 'fresh', head, 'New best');
  const list = element('ol', '', panel);
  const rows = STOPS.map((stop) => {
    const row = element('li', '', list);
    element('span', 'sign', row).innerHTML = SIGNS[stop.sign];
    element('span', 'time', row, clockText(stop.time));
    element('span', 'word', row, stop.word);
    return element('span', 'points', row);
  });
  const row = element('div', 'row', panel);
  button('quiet', row, 'Menu', () => actions.menu());
  const again = button('primary', row, 'New race', () => actions.again());

  return {
    /** The five stops' points; null takes the screen away. */
    /** `track`: its name, where there is more than one. */
    show(result: { points: readonly number[]; best: boolean; track: string } | null): void {
      screen.hidden = !result;
      if (!result) return;
      heading.textContent = result.track ? `24 hours \u00b7 ${result.track}` : '24 hours';
      average.textContent = String(raceResult(result.points));
      fresh.hidden = !result.best;
      rows.forEach((cell, i) => (cell.textContent = String(result.points[i] ?? 0)));
    },
    focus(): void {
      again.focus({ preventScroll: true });
    },
  };
}
