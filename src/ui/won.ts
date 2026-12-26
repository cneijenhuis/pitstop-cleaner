/* The end of a won season: its trophy, large, the three races, and the way on. */
import { CLASS_NAMES } from '../cars/list.ts';
import { championshipOf } from '../career/career.ts';
import type { Career } from '../career/career.ts';
import { pageOf, trophyName } from '../career/page.ts';
import { twoLines } from './career-page.ts';
import { button, element } from './press.ts';
import { createSeasonCards } from './season-cards.ts';
import type { Trophies } from './trophies.ts';

export interface WonActions {
  on(): void;
  menu(): void;
}

export function createWon(overlay: HTMLElement, trophies: Trophies, actions: WonActions) {
  const screen = element('div', 'screen won', overlay);
  screen.hidden = true;
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', 'Championship won');
  const stand = element('div', 'stand', screen);
  const heading = element('h2', '', stand);
  const what = element('p', '', stand);
  const trophy = element('div', 'trophy', stand);
  const image = element('img', '', trophy);
  image.alt = '';
  // A gleam that runs over the metal, and over nothing beside it.
  const gleam = element('div', 'gleam', trophy);
  image.addEventListener('load', () => {
    gleam.style.maskImage = `url("${image.src}")`;
    trophy.classList.toggle('here', true);
  });
  const panel = element('div', 'panel', screen);
  const cards = createSeasonCards(panel);
  const on = twoLines('primary', panel, () => actions.on());
  const row = element('div', 'row', panel);
  button('quiet', row, 'Menu', () => actions.menu());

  return {
    /** The career whose season has just been won; null takes the screen away. */
    show(career: Career | null): void {
      screen.hidden = !career;
      trophies.large(image, career ? championshipOf(career).trophy : null);
      if (!career) {
        trophy.classList.toggle('here', false);
        gleam.removeAttribute('style');
        return;
      }
      const { trophy: metal, car } = championshipOf(career);
      const page = pageOf(career);
      heading.textContent = trophyName(metal);
      trophy.setAttribute('data-metal', metal);
      what.textContent = page.main.text === 'New career' ? 'All three championships won' : `${CLASS_NAMES[car]} championship won`;
      cards.show(page.cards);
      on.show(page.main);
    },
    focus(): void {
      on.b.focus({ preventScroll: true });
    },
  };
}
