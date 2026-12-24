/* The card before a race's stop: which one, the time of day. The whole screen is one button that goes on. */
import { clockText, stopName, STOPS } from '../race/course.ts';
import { button, element } from './press.ts';
import { SIGNS } from './signs.ts';

export function createRaceCard(overlay: HTMLElement, go: () => void) {
  const screen = element('div', 'screen card', overlay);
  screen.hidden = true;
  const card = button('face', screen, '', go);
  const stop = element('span', 'stop', card);
  const sign = element('span', 'sign', card);
  const time = element('span', 'time', card);
  const word = element('span', 'word', card);

  return {
    /** The stop to tell of; null takes the card away. */
    show(index: number | null): void {
      screen.hidden = index === null;
      if (index === null) return;
      const at = STOPS[index]!;
      stop.textContent = stopName(index);
      sign.innerHTML = SIGNS[at.sign];
      time.textContent = clockText(at.time);
      word.textContent = at.word;
    },
    focus(): void {
      card.focus({ preventScroll: true });
    },
  };
}
