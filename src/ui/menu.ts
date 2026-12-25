/* The start menu, over the idle pit lane: the track, the class, and the two ways to play with them. */
import { CLASS_NAMES } from '../cars/list.ts';
import type { ClassId } from '../cars/shape.ts';
import { dueStop, raceName, stopName } from '../race/course.ts';
import { bestsOf } from '../storage.ts';
import type { Saved } from '../storage.ts';
import { trackInfo } from '../track/list.ts';
import type { TrackId } from '../track/list.ts';
import { createClassBar } from './class-bar.ts';
import { button, element } from './press.ts';
import { createTrackRow } from './track-row.ts';

export interface MenuActions {
  quick(): void;
  /** Goes on with the race left unfinished, or starts one. */
  race(): void;
  newRace(): void;
  sound(): void;
  help(): void;
  update(): void;
  track(id: TrackId): void;
  car(id: ClassId): void;
}

export function createMenu(overlay: HTMLElement, actions: MenuActions, tracks: readonly TrackId[], classes: readonly ClassId[]) {
  const screen = element('div', 'screen menu', overlay);
  screen.hidden = true;
  const title = element('h1', 'title', screen);
  element('span', '', title, 'Pitstop');
  element('span', '', title, 'Cleaner');
  const panel = element('div', 'panel', screen);
  // One track is no choice.
  const chooser = tracks.length > 1 ? createTrackRow(panel, tracks, (id) => actions.track(id)) : null;
  const bar = classes.length > 1 ? createClassBar(panel, classes, (id) => actions.car(id)) : null;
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
      chooser?.show(saved.track);
      bar?.show(saved.car);
      // A race to continue counts for its own track and class, so it is that best which stands beside it.
      const raced = saved.race?.track ?? saved.track;
      const racedIn = saved.race ? saved.raceCar : saved.car;
      for (const [{ best }, top] of [[quick, bestsOf(saved, saved.track, saved.car).normal], [race, bestsOf(saved, raced, racedIn).race]] as const) {
        best.textContent = top ? `Best ${top.points}` : 'No best yet';
      }
      going = !!saved.race;
      race.name.textContent = going ? 'Continue race' : 'Race';
      // A race goes on where and in what it was begun: named if that is not what is chosen.
      const named = [
        saved.race && saved.race.track !== saved.track ? trackInfo(saved.race.track).name : '',
        saved.race && saved.raceCar !== saved.car ? CLASS_NAMES[saved.raceCar] : '',
      ];
      const others = named.filter(Boolean);
      // With both named it takes two lines on a phone: the stop is not to be torn apart.
      const due = saved.race ? stopName(dueStop(saved.race)) : '';
      race.about.textContent = saved.race ? [...others, others.length > 1 ? due.replaceAll(' ', '\u00a0') : due].join(' \u00b7 ') : `${raceName(saved.track)}, five stops`;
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
