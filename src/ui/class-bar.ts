/*
 * The choice of class: the names side by side, one tap each, the chosen one filled. With the keys, Tab reaches each
 * name and the arrow keys go along the bar.
 */
import { CLASS_NAMES } from '../cars/list.ts';
import type { ClassId } from '../cars/shape.ts';
import { button, element } from './press.ts';

export function createClassBar(parent: HTMLElement, classes: readonly ClassId[], choose: (id: ClassId) => void) {
  let chosen = classes[0]!;
  const bar = element('div', 'class-bar', parent);
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Class');
  const names = classes.map((id) => ({ id, b: button('class', bar, CLASS_NAMES[id], () => choose(id)) }));
  bar.addEventListener('keydown', (event) => {
    const e = event as KeyboardEvent;
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    // A held key is one change: each builds a car. The bar has ends: it does not go round.
    const next = names[classes.indexOf(chosen) + step];
    if (e.repeat || !next) return;
    choose(next.id);
    next.b.focus({ preventScroll: true });
  });

  return {
    show(id: ClassId): void {
      chosen = id;
      for (const name of names) name.b.setAttribute('aria-pressed', String(name.id === id));
    },
  };
}
