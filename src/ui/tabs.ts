/*
 * Tabs over pages, one of which is seen. With the keys, Tab reaches the chosen one and the arrow keys, Home and End
 * choose another.
 */
import { button, element } from './press.ts';

export function createTabs<Id extends string>(parent: HTMLElement, names: readonly (readonly [Id, string])[], choose: (id: Id) => void) {
  const list = element('div', 'tabs', parent);
  list.setAttribute('role', 'tablist');
  const pages = {} as Record<Id, HTMLElement>;
  const tabs = names.map(([id, name]) => {
    const b = button('tab', list, name, () => choose(id));
    b.setAttribute('role', 'tab');
    b.setAttribute('id', `tab-${id}`);
    b.setAttribute('aria-controls', `page-${id}`);
    const page = (pages[id] = element('div', `page ${id}`, parent));
    page.setAttribute('role', 'tabpanel');
    page.setAttribute('id', `page-${id}`);
    page.setAttribute('aria-labelledby', `tab-${id}`);
    return { id, b };
  });
  let chosen = 0;
  list.addEventListener('keydown', (event) => {
    const e = event as KeyboardEvent;
    const to = { ArrowLeft: chosen - 1, ArrowRight: chosen + 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs[to];
    // A held key is one change: each may build a car.
    if (e.repeat || !next || to === chosen) return;
    choose(next.id);
    next.b.focus({ preventScroll: true });
  });

  return {
    pages,
    show(id: Id): void {
      tabs.forEach((tab, i) => {
        const on = tab.id === id;
        if (on) chosen = i;
        tab.b.setAttribute('aria-selected', String(on));
        tab.b.setAttribute('tabindex', on ? '0' : '-1');
        pages[tab.id].hidden = !on;
      });
    },
  };
}
