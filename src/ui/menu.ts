/* The start menu, over the idle pit lane. */
import type { Level } from '../dirt/levels.ts';
import type { Saved } from '../storage.ts';
import { button, element } from './press.ts';

export interface MenuActions {
  play(): void;
  level(level: Level): void;
  sound(): void;
  help(): void;
  update(): void;
}

const NAMES: Record<Level, string> = { normal: 'Normal', hard: 'Hard' };

export function createMenu(overlay: HTMLElement, actions: MenuActions) {
  const screen = element('div', 'screen menu', overlay);
  screen.hidden = true;
  const title = element('h1', 'title', screen);
  element('span', '', title, 'Pitstop');
  element('span', '', title, 'Cleaner');
  const panel = element('div', 'panel', screen);
  const levels = element('div', 'levels', panel);
  levels.setAttribute('role', 'group');
  levels.setAttribute('aria-label', 'Difficulty');
  const choices = (['normal', 'hard'] as const).map((level) => {
    const b = button('level', levels, '', () => actions.level(level));
    element('span', 'name', b, NAMES[level]);
    return { level, b, best: element('span', 'best', b) };
  });
  const play = button('primary', panel, 'Play', () => actions.play());
  const row = element('div', 'row', panel);
  const sound = button('quiet', row, '', () => actions.sound());
  button('quiet', row, 'How to play', () => actions.help());
  const update = button('quiet update', panel, 'New version: load it', () => actions.update());
  update.hidden = true;

  return {
    show(saved: Saved): void {
      for (const { level, b, best } of choices) {
        b.setAttribute('aria-pressed', String(saved.level === level));
        const top = saved.best[level];
        best.textContent = top ? `Best ${top.points} · ${top.grade}` : 'No best yet';
      }
      sound.textContent = saved.sound ? 'Sound on' : 'Sound off';
      screen.hidden = false;
    },
    hide(): void {
      screen.hidden = true;
    },
    focus(): void {
      play.focus({ preventScroll: true });
    },
    offerUpdate(): void {
      update.hidden = false;
    },
  };
}
