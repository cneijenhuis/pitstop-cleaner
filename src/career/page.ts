/* What the career says of itself: the cards of the season, one sentence, and the ways on. Pure words, no screen. */
import { CLASS_NAMES } from '../cars/list.ts';
import type { ClassId } from '../cars/shape.ts';
import { dueStop, stopName } from '../race/course.ts';
import { trackInfo } from '../track/list.ts';
import type { TrackId } from '../track/list.ts';
import { CHAMPIONSHIPS, championshipOf, dueRace, needed, outOfReach, repeatable, seasonOver, won } from './career.ts';
import type { Career, Metal } from './career.ts';

const METALS: Readonly<Record<Metal, string>> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

/** "Bronze Spray Bottle". */
export const trophyName = (metal: Metal): string => `${METALS[metal]} Spray Bottle`;

export interface Card {
  track: TrackId;
  name: string;
  month: string;
  /** Its race is the one to drive. */
  due: boolean;
  /** Points, what is needed, or a dash. */
  number: string;
  /** What the number is. */
  word: string;
}

export type Way = 'race' | 'again' | 'season' | 'on' | 'next';

export interface Action {
  way: Way;
  text: string;
  /** A second, smaller line. */
  about?: string;
}

export interface Page {
  car: ClassId;
  cards: readonly Card[];
  words: string;
  main: Action;
  others: readonly Action[];
  /** "New season" would drop stops already driven. */
  atRisk: boolean;
}

/** Where the season is lost: "every race needs 85", or how many need more. */
function missing({ results, championship }: Career): string {
  const { needs } = CHAMPIONSHIPS[championship]!;
  const [least, most] = [Math.min(...needs), Math.max(...needs)];
  if (least === most || results.some((points) => points < least)) return `every race needs ${least}`;
  return `${needs.filter((n) => n === most).length === 2 ? 'two' : 'three'} races need ${most}`;
}

export function pageOf(career: Career): Page {
  const { car, races, needs, trophy } = championshipOf(career);
  const metal = METALS[trophy];
  const due = dueRace(career);
  const need = career.again ? needed(career.results.slice(0, -1), championshipOf(career)) : needed(career.results, championshipOf(career));
  const lost = outOfReach(career);
  const cards = races.map(({ track, month }, i): Card => {
    const points = career.results[i];
    const waits = i === due && (!!career.race || !repeatable(career));
    const [number, word] = points !== undefined ? [String(points), 'points'] : waits && need !== null ? [String(need), 'needed'] : ['\u2013', waits ? 'to drive' : 'to come'];
    return { track, name: trackInfo(track).name, month, due: waits, number, word };
  });
  const named = (index: number) => trackInfo(races[index]!.track).name;
  const season: Action = { way: 'season', text: 'New season' };
  const page = (words: string, main: Action, ...others: Action[]): Page => ({ car, cards, words, main, others, atRisk: !!career.race?.points.length });

  if (won(career)) {
    const next = CHAMPIONSHIPS[career.championship + 1];
    if (!next) return page('All three Spray Bottles are yours.', { way: 'next', text: 'New career', about: 'The trophies stay' });
    const [first] = next.races;
    return page(`The ${trophyName(trophy)} is yours.`, { way: 'next', text: `On to ${CLASS_NAMES[next.car]}`, about: `First race: ${trackInfo(first!.track).name}, ${first!.month}` });
  }
  if (career.race) {
    const going: Action = { way: 'race', text: 'Continue race', about: `${named(due!)} \u00b7 ${stopName(dueStop(career.race)).replaceAll(' ', '\u00a0')}` };
    if (career.again) return page(`${career.results.at(-1)} counts until this race is better.`, going, season);
    if (lost) return page(`${metal} is out of reach: ${missing(career)}.`, going, season);
    return page(goal(), going);
  }
  if (lost) {
    const words = seasonOver(career) ? `${metal} missed: ${missing(career)}.` : `${metal} is out of reach: ${missing(career)}.`;
    if (repeatable(career)) {
      const again: Action = { way: 'again', text: `Race ${named(career.results.length - 1)} again`, about: 'The better result counts' };
      return seasonOver(career) ? page(words, again, season) : page(words, again, season, { way: 'on', text: 'Drive on' });
    }
    return seasonOver(career) ? page(words, season) : page(words, start(), season);
  }
  return page(goal(), start());

  function start(): Action {
    return { way: 'race', text: 'Race', about: `${named(due!)}, ${CLASS_NAMES[car]}` };
  }
  function goal(): string {
    if (due === races.length - 1) return `${need} points win the ${trophyName(trophy)}.`;
    const [least, most] = [Math.min(...needs), Math.max(...needs)];
    return least === most ? `${metal} needs ${most} in all three races.` : `${metal} needs ${most} in two races and ${least} in the third.`;
  }
}
