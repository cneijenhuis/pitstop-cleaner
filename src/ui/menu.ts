/*
 * The start menu, over the idle pit lane, on two tabs. Free drive: the track, the class, and the two ways to play with
 * them. Career: see career-page.ts.
 */
import { CLASS_NAMES } from '../cars/list.ts';
import type { ClassId } from '../cars/shape.ts';
import { dueStop, raceName, stopName } from '../race/course.ts';
import { bestsOf } from '../storage.ts';
import type { Saved, Tab } from '../storage.ts';
import { trackInfo } from '../track/list.ts';
import type { TrackId } from '../track/list.ts';
import type { Way } from '../career/page.ts';
import { createCareerPage } from './career-page.ts';
import { createClassBar } from './class-bar.ts';
import { button, element } from './press.ts';
import { createTabs } from './tabs.ts';
import { createTrackRow } from './track-row.ts';
import type { Trophies } from './trophies.ts';

/** The ways to play, as the places where the menu says how one of them stands. */
export type Start = 'quick' | 'race' | 'new' | 'career' | 'on';

/** Words in place of what a way to play says of itself: its car is on the way, or was not to be had. */
export interface Note {
  at: Start;
  words: string;
  /** It is on the way: said by the button itself. */
  busy?: boolean;
}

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
  tab(tab: Tab): void;
  career(way: Way): void;
}

export function createMenu(overlay: HTMLElement, actions: MenuActions, tracks: readonly TrackId[], classes: readonly ClassId[], trophies: Trophies) {
  const screen = element('div', 'screen menu', overlay);
  screen.hidden = true;
  const title = element('h1', 'title', screen);
  element('span', '', title, 'Pitstop');
  element('span', '', title, 'Cleaner');
  const sheet = element('div', 'panel', screen);
  const tabs = createTabs(sheet, [['free', 'Free drive'], ['career', 'Career']] as const, (tab) => actions.tab(tab));
  const panel = tabs.pages.free;
  const career = createCareerPage(tabs.pages.career, trophies, (way) => actions.career(way));
  // One track is no choice.
  const chooser = tracks.length > 1 ? createTrackRow(panel, tracks, (id) => actions.track(id)) : null;
  const bar = classes.length > 1 ? createClassBar(panel, classes, (id) => actions.car(id)) : null;
  const mode = (kind: string, name: string, press: () => void) => {
    const b = button(`mode ${kind}`, panel, '', press);
    const words = element('span', 'words', b);
    return { b, name: element('span', 'name', words, name), about: element('span', 'about', words), best: element('span', 'best', b) };
  };
  const quick = mode('primary', 'Quick Stop', () => actions.quick());
  const race = mode('outline', 'Race', () => actions.race());
  for (const { about } of [quick, race]) about.setAttribute('aria-live', 'polite');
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
  const row = element('div', 'row', sheet);
  const sound = button('quiet', row, '', () => actions.sound());
  button('quiet', row, 'How to play', () => actions.help());
  const update = button('quiet update', sheet, 'New version: load it', () => actions.update());
  update.hidden = true;
  let going = false;
  let tab: Tab = 'free';

  return {
    show(saved: Saved, note: Note | null = null): void {
      tab = saved.tab;
      tabs.show(tab);
      career.show(tab === 'career' ? saved.career : null, note);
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
      fresh.textContent = note?.at === 'new' ? note.words : 'New race';
      quick.about.textContent = note?.at === 'quick' ? note.words : 'One pit stop';
      if (note?.at === 'race') race.about.textContent = note.words;
      sound.textContent = saved.sound ? 'Sound on' : 'Sound off';
      screen.hidden = false;
    },
    hide(): void {
      career.show(null);
      screen.hidden = true;
    },
    focus(): void {
      if (tab === 'career') career.focus();
      else (going ? race : quick).b.focus({ preventScroll: true });
    },
    offerUpdate(): void {
      update.hidden = false;
    },
  };
}
