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
  /** It throws something away for good: what the button says before a second tap does it. */
  ask?: string;
}

export interface Page {
  car: ClassId;
  cards: readonly Card[];
  words: string;
  main: Action;
  others: readonly Action[];
}

/** Where the season is lost: "every race needs 85", or how many need more. */
function missing({ results, championship }: Career): string {
  const { needs } = CHAMPIONSHIPS[championship]!;
  const [least, most] = [Math.min(...needs), Math.max(...needs)];
  if (least === most || results.some((points) => points < least)) return `every race needs ${least}`;
  return `${needs.filter((n) => n === most).length === 2 ? 'two' : 'three'} races need ${most}`;
}

/** What the races to come have to give, the highest first: each result has met the highest need it could. */
function left({ results, championship }: Career): number[] {
  const needs = [...CHAMPIONSHIPS[championship]!.needs].sort((a, b) => b - a);
  for (const points of [...results].sort((a, b) => b - a)) needs.splice(Math.max(0, needs.findIndex((n) => points >= n)), 1);
  return needs;
}

/** What a race just driven means for its season, said beside its points; and where the way on leads. */
export function verdictOf(career: Career): { words: string; on: string } {
  const { trophy } = championshipOf(career);
  if (won(career)) return { words: `The ${trophyName(trophy)} is yours.`, on: 'To the trophy' };
  const metal = METALS[trophy];
  const words = !outOfReach(career) ? `Enough: ${trophy} is in reach.` : seasonOver(career) ? `Not enough: ${trophy} missed.` : `${metal} is out of reach.`;
  return { words, on: 'To the season' };
}

export function pageOf(career: Career): Page {
  const { car, races, trophy } = championshipOf(career);
  const metal = METALS[trophy];
  const due = dueRace(career);
  const need = career.again ? needed(career.results.slice(0, -1), championshipOf(career)) : needed(career.results, championshipOf(career));
  const lost = outOfReach(career);
  const cards = races.map(({ track, month }, i): Card => {
    const points = career.results[i];
    const waits = i === due && (!!career.race || !repeatable(career));
    const [number, word] = waits && need !== null ? [`${need}+`, 'needed'] : points !== undefined ? [String(points), 'points'] : ['\u2013', waits ? 'to drive' : 'to come'];
    return { track, name: trackInfo(track).name, month, due: waits, number, word };
  });
  const named = (index: number) => trackInfo(races[index]!.track).name;
  const drops = career.race?.points.length ? 'Tap again to drop this race' : repeatable(career) && career.results.length > 1 ? 'Drop all results?' : '';
  const season: Action = { way: 'season', text: 'New season', ...(drops && { ask: drops }) };
  const page = (words: string, main: Action, ...others: Action[]): Page => ({ car, cards, words, main, others });

  if (won(career)) {
    const next = CHAMPIONSHIPS[career.championship + 1];
    if (!next) return page('All three Spray Bottles are yours.', { way: 'next', text: 'New career', about: 'The trophies stay' });
    const [first] = next.races;
    return page(`The ${trophyName(trophy)} is yours.`, { way: 'next', text: `On to ${CLASS_NAMES[next.car]}`, about: `First race: ${trackInfo(first!.track).name}, ${first!.month}` });
  }
  if (career.race) {
    const going: Action = { way: 'race', text: 'Continue race', about: `${named(due!)} \u00b7 ${stopName(dueStop(career.race)).replaceAll(' ', '\u00a0')}` };
    if (career.again) return page(`${career.results.at(-1)} so far. ${need} ${seasonOver(career) ? 'wins' : 'keeps'} ${trophy}${seasonOver(career) ? '' : ' in reach'}.`, going, season);
    if (lost) return page(`${metal} is out of reach: ${missing(career)}.`, going, season);
    return page(goal(), going);
  }
  if (lost) {
    const words = seasonOver(career) ? `${metal} missed: ${missing(career)}.` : `${metal} is out of reach: ${missing(career)}.`;
    if (repeatable(career)) {
      const again: Action = { way: 'again', text: `Race ${named(career.results.length - 1)} again`, about: 'The better result counts' };
      return seasonOver(career) ? page(words, again, season) : page(words, again, season, { way: 'on', text: 'Drive on', ask: `Give up ${trophy}?` });
    }
    return seasonOver(career) ? page(words, season) : page(words, start(), season);
  }
  return page(goal(), start());

  function start(): Action {
    return { way: 'race', text: 'Race', about: `${named(due!)}, ${CLASS_NAMES[car]}` };
  }
  function goal(): string {
    if (due === races.length - 1) return `${need} points win the ${trophyName(trophy)}.`;
    const to = left(career);
    const [least, most] = [Math.min(...to), Math.max(...to)];
    const all = to.length === 3 ? 'all three races' : 'both races to come';
    if (least === most) return `For ${trophy}: ${most} points in ${all}.`;
    return `For ${trophy}: ${most} points in ${to.length === 3 ? 'two races' : 'one race'}, ${least} in the other.`;
  }
}
