/* The three races of a season as leaves of a calendar: month, track, and the points or what is needed. */
import type { Card } from '../career/page.ts';
import { trackInfo } from '../track/list.ts';
import { element } from './press.ts';
import { courseDrawing } from './track-row.ts';

export function createSeasonCards(parent: HTMLElement) {
  const list = element('ol', 'cards', parent);
  const leaves = [0, 1, 2].map(() => {
    const card = element('li', 'card', list);
    const [month, course, name, number, word] = ['month', 'course', 'name', 'number', 'word'].map((c) => element('span', c, card));
    return { card, month: month!, course: course!, name: name!, number: number!, word: word! };
  });
  return {
    show(cards: readonly Card[]): void {
      cards.forEach((card, i) => {
        const leaf = leaves[i]!;
        leaf.card.classList.toggle('due', card.due);
        leaf.month.textContent = card.month;
        leaf.course.innerHTML = courseDrawing(trackInfo(card.track).outline);
        leaf.name.textContent = card.name;
        leaf.number.textContent = card.number;
        leaf.word.textContent = card.word;
      });
    },
  };
}
