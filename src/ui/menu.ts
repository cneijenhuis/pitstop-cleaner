/* The start menu, over the idle pit lane: the two ways to play. */
import { dueStop, stopName } from '../race/course.ts';
import type { Saved } from '../storage.ts';
import { button, element } from './press.ts';

export interface MenuActions {
  quick(): void;
  /** Goes on with the race left unfinished, or starts one. */
  race(): void;
  newRace(): void;
  sound(): void;
  help(): void;
  update(): void;
}

export function createMenu(overlay: HTMLElement, actions: MenuActions) {
  const screen = element('div', 'screen menu', overlay);
  screen.hidden = true;
  const title = element('h1', 'title', screen);
  element('span', '', title, 'Pitstop');
  element('span', '', title, 'Cleaner');
  const panel = element('div', 'panel', screen);
  const mode = (kind: string, name: string, press: () => void) => {
    const b = button(`mode ${kind}`, panel, '', press);
    const words = element('span', 'words', b);
    return { b, name: element('span', 'name', words, name), about: element('span', 'about', words), best: element('span', 'best', b) };
  };
  const quick = mode('primary', 'Quick Stop', () => actions.quick());
  quick.about.textContent = 'One pit stop';
  const race = mode('outline', 'Race', () => actions.race());
  /** A race with a stop in it is dropped only by a second tap; a double tap is none. */
  let atRisk = false;
  let asked: number | null = null;
  const fresh = button('outline new-race', panel, 'New race', () => {
    if (!atRisk) return actions.newRace();
    if (asked === null) {
      asked = performance.now();
      fresh.textContent = 'Tap again to drop this race';
    } else if (performance.now() - asked >= 400) actions.newRace();
  });
  fresh.setAttribute('aria-live', 'polite');
  const row = element('div', 'row', panel);
  const sound = button('quiet', row, '', () => actions.sound());
  button('quiet', row, 'How to play', () => actions.help());
  const update = button('quiet update', panel, 'New version: load it', () => actions.update());
  update.hidden = true;
  let going = false;

  return {
    show(saved: Saved): void {
      for (const [{ best }, top] of [[quick, saved.best.normal], [race, saved.best.race]] as const) {
        best.textContent = top ? `Best ${top.points}` : 'No best yet';
      }
      going = !!saved.race;
      race.name.textContent = going ? 'Continue race' : 'Race';
      race.about.textContent = saved.race ? stopName(dueStop(saved.race)) : '24 hours, five stops';
      fresh.hidden = !going;
      atRisk = !!saved.race?.points.length;
      asked = null;
      fresh.textContent = 'New race';
      sound.textContent = saved.sound ? 'Sound on' : 'Sound off';
      screen.hidden = false;
    },
    hide(): void {
      screen.hidden = true;
    },
    focus(): void {
      (going ? race : quick).b.focus({ preventScroll: true });
    },
    offerUpdate(): void {
      update.hidden = false;
    },
  };
}
