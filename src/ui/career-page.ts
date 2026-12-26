/* The career in the menu: the trophies, the season, what it needs, and the ways on. */
import { CLASS_NAMES } from '../cars/list.ts';
import { CHAMPIONSHIPS } from '../career/career.ts';
import type { Career } from '../career/career.ts';
import { pageOf, trophyName } from '../career/page.ts';
import type { Action, Page, Way } from '../career/page.ts';
import type { Note } from './menu.ts';
import { button, element } from './press.ts';
import { createSeasonCards } from './season-cards.ts';
import type { Trophies } from './trophies.ts';

/** A way on takes no press for this long after the page has come up or changed: a double tap is one (ms). */
const GUARD = 400;

/** A button with two lines. */
export function twoLines(kind: string, parent: HTMLElement, press: () => void) {
  const b = button(`${kind} two`, parent, '', press);
  const text = element('span', '', b);
  const about = element('span', 'about', b);
  return {
    b,
    show(action: Action): void {
      text.textContent = action.text;
      about.textContent = action.about ?? '';
      about.hidden = !action.about;
    },
  };
}

export function createCareerPage(parent: HTMLElement, trophies: Trophies, choose: (way: Way) => void) {
  const shelf = element('ul', 'shelf', parent);
  shelf.setAttribute('aria-label', 'Trophies');
  const places = CHAMPIONSHIPS.map(({ car, trophy }) => {
    const place = element('li', '', shelf);
    const image = element('img', '', place);
    element('span', '', place, CLASS_NAMES[car]);
    return { car, trophy, place, image };
  });
  const cards = createSeasonCards(parent);
  const words = element('p', 'words', parent);
  words.setAttribute('role', 'status');
  let page: Page | null = null;
  let since = 0;
  /** A way that throws something away is asked for twice: which one was, and when. */
  let asked: { way: Way; at: number } | null = null;
  const press = (action: Action | undefined, b: HTMLButtonElement) => {
    const now = performance.now();
    if (!action || now - since < GUARD) return;
    if (action.ask) {
      if (asked?.way !== action.way) {
        // Only one of them asks at a time.
        label();
        asked = { way: action.way, at: now };
        b.textContent = action.ask;
        return;
      }
      if (now - asked.at < GUARD) return;
    }
    choose(action.way);
  };
  const label = () => others.forEach((b, i) => void (b.textContent = page?.others[i]?.text ?? ''));
  const main = twoLines('primary', parent, () => press(page?.main, main.b));
  main.b.setAttribute('aria-live', 'polite');
  const row = element('div', 'ways', parent);
  const others = [0, 1].map((i) => {
    const b: HTMLButtonElement = button('outline', row, '', () => press(page?.others[i], b));
    b.setAttribute('aria-live', 'polite');
    return b;
  });

  return {
    /** The career as it is, with `note` in place of what it, or its main button, says; null when the page is not seen. */
    show(career: Career | null, note: Note | null = null): void {
      if (!career) {
        page = null;
        return;
      }
      const next = pageOf(career);
      // "Drive on" has no second line.
      const onButton = !!note?.busy && note.at === 'career';
      if (JSON.stringify(next) !== JSON.stringify(page)) since = performance.now();
      page = next;
      asked = null;
      for (const { car, trophy, place, image } of places) {
        const has = career.trophies.includes(trophy);
        place.classList.toggle('now', car === next.car);
        image.alt = has ? trophyName(trophy) : `${trophyName(trophy)}, not won yet`;
        image.classList.toggle('open', !has);
        trophies.small(image, has ? trophy : 'outline');
      }
      cards.show(next.cards);
      words.textContent = note && !onButton ? note.words : next.words;
      main.show(onButton ? { ...next.main, about: note.words } : next.main);
      row.hidden = !next.others.length;
      others.forEach((b, i) => {
        b.hidden = !next.others[i];
      });
      label();
    },
    focus(): void {
      main.b.focus({ preventScroll: true });
    },
  };
}
