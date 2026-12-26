/* The result of a race: the average, large, and the five stops with their hour and points. */
import { clockText, courseOf, raceName, raceResult, STOP_COUNT } from '../race/course.ts';
import type { TrackId } from '../track/list.ts';
import { button, element } from './press.ts';
import { SIGNS } from './signs.ts';

export interface RaceResultActions {
  /** On to the season, in the career. */
  onward(): void;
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
  const fresh = element('div', 'fresh', head);
  const verdict = element('p', 'verdict', head);
  const list = element('ol', '', panel);
  const rows = Array.from({ length: STOP_COUNT }, () => {
    const row = element('li', '', list);
    const [sign, time, word, points] = ['sign', 'time', 'word', 'points'].map((name) => element('span', name, row));
    return { sign: sign!, time: time!, word: word!, points: points! };
  });
  const row = element('div', 'row', panel);
  const menu = button('quiet', row, 'Menu', () => actions.menu());
  const again = button('primary', row, 'New race', () => actions.again());
  const onward = button('primary', row, 'Go on', () => actions.onward());

  return {
    /**
     * The five stops' points on a track, `named` with track and class where there is a choice; null takes the screen
     * away. `career`: what the race means for the season it belongs to, and where the way on leads. `counts`: its result counts.
     */
    show(result: { points: readonly number[]; best: boolean; track: TrackId; named: string; career?: { words: string; on: string } | null; counts?: boolean } | null): void {
      screen.hidden = !result;
      if (!result) return;
      heading.textContent = [raceName(result.track), result.named].filter(Boolean).join(' \u00b7 ');
      average.textContent = String(raceResult(result.points));
      const lost = !!result.career && result.counts === false;
      fresh.textContent = lost ? 'Does not count for the career' : 'New best';
      fresh.hidden = !result.best && !lost;
      verdict.hidden = !result.career || lost;
      verdict.textContent = result.career?.words ?? '';
      if (result.career) onward.textContent = lost ? 'To the season' : result.career.on;
      menu.hidden = again.hidden = !!result.career;
      onward.hidden = !result.career;
      courseOf(result.track).stops.forEach((stop, i) => {
        const row = rows[i]!;
        row.sign.innerHTML = SIGNS[stop.sign];
        row.time.textContent = clockText(stop.time);
        row.word.textContent = stop.word;
        row.points.textContent = String(result.points[i] ?? 0);
      });
    },
    focus(): void {
      (onward.hidden ? again : onward).focus({ preventScroll: true });
    },
  };
}
