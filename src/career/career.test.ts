import { describe, expect, it } from 'vitest';
import { recordStop } from '../race/course.ts';
import { BUILT } from '../track/list.ts';
import { CHAMPIONSHIPS, driveOn, dueRace, keepRace, mergeCareers, needed, newCareer, newSeason, nextChampionship, open, outOfReach, parseCareer, repeatable, startAgain, startDue, winnable, won } from './career.ts';
import type { Career } from './career.ts';
import { pageOf, verdictOf } from './page.ts';

const [GT3, LMP2, HYPERCAR] = CHAMPIONSHIPS;
/** Drives stops of `points` each in the race that is on. */
const stops = (career: Career, points: number, count = 5) => {
  for (let i = 0; i < count; i++) career = keepRace(career, recordStop(career.race!, career.race!.points.length, points));
  return career;
};
const drive = (career: Career, ...results: number[]) => results.reduce((c, points) => stops(startDue(c, 7), points), career);
const again = (career: Career, points: number) => stops(startAgain(career, 8), points);
const at = (championship: number, trophies: Career['trophies']): Career => ({ ...newCareer(trophies), championship });

describe('championships', () => {
  it('are three, in the order of the racing year, on tracks there are', () => {
    expect(CHAMPIONSHIPS.map((c) => `${c.car} ${c.trophy}: ${c.races.map((r) => r.track).join(' ')}`)).toEqual([
      'gt3 bronze: neubuerger lons spank', 'lmp2 silver: nightona lons spank', 'hypercar gold: nightona loosail lons',
    ]);
    for (const { races, needs } of CHAMPIONSHIPS) {
      expect(needs).toHaveLength(races.length);
      for (const { track } of races) expect(BUILT).toContain(track);
    }
  });

  it('are won by the results asked for, in whatever race', () => {
    for (const results of [[91, 85, 90], [85, 90, 90], [100, 90, 85]]) expect(winnable(results, GT3!)).toBe(true);
    for (const results of [[100, 100, 84], [95, 89, 89], [84], [89, 89]]) expect(winnable(results, LMP2!)).toBe(false);
    expect([winnable([90, 90, 90], HYPERCAR!), winnable([90, 90, 89], HYPERCAR!)]).toEqual([true, false]);
  });

  it('say what the next race needs', () => {
    expect([[], [86], [92], [92, 86], [92, 95], [60]].map((r) => needed(r, GT3!))).toEqual([85, 90, 85, 90, 85, null]);
    expect(needed([90], HYPERCAR!)).toBe(90);
  });
});

describe('a season', () => {
  it('begins at the first race, and goes on in order while it can be won', () => {
    let c = startDue(newCareer(), 7);
    expect([c.race!.track, dueRace(c)]).toEqual(['neubuerger', 0]);
    expect(startDue(c, 9)).toBe(c);
    c = stops(c, 86);
    expect([c.results, c.race, dueRace(c), repeatable(c), startAgain(c, 1)]).toEqual([[86], undefined, 1, false, c]);
    expect(startDue(c, 7).race!.track).toBe('lons');
  });

  it('gives its trophy once, and opens the next championship', () => {
    const c = drive(newCareer(), 91, 85, 90);
    expect([won(c), c.trophies, dueRace(c)]).toEqual([true, ['bronze'], null]);
    const next = nextChampionship(c);
    expect(next).toEqual(at(1, ['bronze']));
    expect(nextChampionship(next)).toBe(next);
    const all = drive(at(2, ['bronze', 'silver']), 90, 90, 90);
    expect(nextChampionship(all)).toEqual(newCareer(['bronze', 'silver', 'gold']));
    expect(drive(newCareer(['bronze']), 90, 90, 90).trophies).toEqual(['bronze']);
  });

  it('offers a race again only if it lost the season, and counts the better result', () => {
    let c = drive(newCareer(), 60);
    expect([outOfReach(c), repeatable(c), open(c)]).toEqual([true, true, false]);
    expect(startDue(c, 1)).toBe(c);
    expect(startAgain(c, 8).race).toMatchObject({ track: 'neubuerger', seed: 8 });
    c = again(c, 50);
    expect([c.results, repeatable(c)]).toEqual([[60], true]);
    c = again(c, 88);
    expect([c.results, open(c), dueRace(c)]).toEqual([[88], true, 1]);
    const last = again(drive(newCareer(), 95, 90, 84), 70);
    expect([last.results, repeatable(last)]).toEqual([[95, 90, 84], true]);
    expect(again(last, 85).trophies).toEqual(['bronze']);
  });

  it('keeps the former result while the race done again is unfinished', () => {
    const c = stops(startAgain(drive(newCareer(), 92, 79), 8), 100, 2);
    expect([c.results, c.again, dueRace(c), c.race!.points]).toEqual([[92, 79], true, 1, [100, 100]]);
  });

  it('can be driven on or begun anew when it is lost', () => {
    const lost = drive(newCareer(), 60);
    const on = driveOn(lost);
    expect([open(on), repeatable(on), startAgain(on, 1)]).toEqual([true, false, on]);
    const end = drive(on, 95, 95);
    expect([end.results, repeatable(end), won(end), end.trophies]).toEqual([[60, 95, 95], false, false, []]);
    expect(newSeason(end)).toEqual(newCareer());
    expect(newSeason({ ...at(1, ['bronze']), results: [20] })).toEqual(at(1, ['bronze']));
    const good = drive(newCareer(), 90);
    expect([newSeason(good), driveOn(good)]).toEqual([good, good]);
  });

  it('takes no result of a race the address has changed', () => {
    const c = stops(startDue(newCareer(), 7, false), 100);
    expect(c).toEqual(newCareer());
    const redo = stops(startAgain(drive(newCareer(), 60), 7, false), 100);
    expect([redo.results, redo.race, redo.again]).toEqual([[60], undefined, false]);
  });
});

describe('a career that was kept', () => {
  const back = (c: unknown) => parseCareer(JSON.parse(JSON.stringify(c)));

  it('comes back as it was', () => {
    const lost = drive(newCareer(), 92, 79);
    for (const c of [newCareer(), stops(startDue(newCareer(), 7), 80, 3), lost, stops(startAgain(lost, 9), 80, 1), driveOn(lost), startDue(driveOn(lost), 3), drive(newCareer(), 90, 90, 90), at(2, ['bronze', 'silver'])]) expect(back(c)).toEqual(c);
  });

  it('leaves out what is damaged and keeps the rest', () => {
    for (const data of [null, 3, 'x', [], {}, { championship: 7 }, { championship: -1 }, { championship: 0.5 }, { championship: '1' }, { results: 'x' }]) expect(parseCareer(data)).toEqual(newCareer());
    // Not opened.
    expect(parseCareer({ championship: 2, results: [90], trophies: ['bronze'] })).toEqual(newCareer(['bronze']));
    expect(parseCareer({ championship: 1, results: [101], trophies: ['bronze', 'tin', 'bronze'] })).toEqual(at(1, ['bronze']));
    expect(parseCareer({ championship: 0, results: [90, 90, 90, 90], trophies: 5 })).toEqual(newCareer());
    // A race of another track, or one that nobody could have begun.
    const race = { track: 'spank', seed: 1, points: [50], counts: true };
    expect(parseCareer({ championship: 0, results: [], race }).race).toBeUndefined();
    expect(parseCareer({ championship: 0, results: [90, 90], race }).race).toEqual(race);
    expect(parseCareer({ championship: 0, results: [90, 60, 90], race, again: true }).race).toBeUndefined();
    expect(parseCareer({ championship: 0, results: [90, 90, 90], trophies: [] }).trophies).toEqual(['bronze']);
  });
});

describe('two tabs with one career', () => {
  const base = drive(newCareer(), 92);
  const counted = (theirs: Career, mine: Career, from = base) => {
    const both = mergeCareers(from, theirs, mine);
    // It does not matter which of them writes last.
    expect(mergeCareers(from, mine, theirs).career).toEqual(both.career);
    return both.career;
  };

  it('keeps what only one of them has done', () => {
    const more = drive(base, 91);
    expect(mergeCareers(base, more, base)).toEqual({ career: more, own: false });
    expect(mergeCareers(base, base, more)).toEqual({ career: more, own: true });
    const lost = drive(newCareer(), 60);
    expect(counted(lost, newSeason(lost), lost)).toEqual(newCareer());
    expect(counted(lost, driveOn(lost), lost).drivenOn).toBe(true);
  });

  it('puts a race driven before stops, a repeated one before the first try, and a won season before all', () => {
    expect(counted(drive(base, 91), stops(startDue(base, 5), 100, 4))).toEqual(drive(base, 91));
    const lost = drive(newCareer(), 92, 60);
    expect(counted(again(lost, 88), stops(startAgain(lost, 5), 100, 4), lost)).toEqual(again(lost, 88));
    const won = drive(base, 90, 90);
    const next = nextChampionship(won);
    expect(counted(next, drive(base, 91))).toEqual(next);
    expect(counted(next, stops(startDue(base, 5), 100, 2))).toEqual(next);
  });

  it('keeps the trophies of both', () => {
    const end = drive({ ...at(2, ['bronze', 'silver']), results: [90, 90] }, 95);
    const other = { ...at(1, ['bronze']), results: [100] };
    expect(counted(end, other, at(1, ['bronze'])).trophies).toEqual(['bronze', 'silver', 'gold']);
    expect(mergeCareers(newCareer(), newCareer(['bronze']), newCareer(['silver'])).career.trophies).toEqual(['bronze', 'silver']);
  });
});

describe('the page of the career', () => {
  const said = (c: Career) => {
    const { cards, words, main, others } = pageOf(c);
    return [cards.map((k) => `${k.number} ${k.word}${k.due ? ' *' : ''}`).join(', '), words, [main, ...others].map((a) => a.text).join(', ')];
  };

  it('says what is due and what it needs', () => {
    expect(said(newCareer())).toEqual(['85+ needed *, \u2013 to come, \u2013 to come', 'For bronze: 90 points in two races, 85 in the other.', 'Race']);
    expect(said(drive(newCareer(), 92))[1]).toBe('For bronze: 90 points in one race, 85 in the other.');
    expect(said(drive(newCareer(), 86)).slice(0, 2)).toEqual(['86 points, 90+ needed *, \u2013 to come', 'For bronze: 90 points in both races to come.']);
    expect(said(drive(newCareer(), 92, 86))).toEqual(['92 points, 86 points, 90+ needed *', '90 points win the Bronze Spray Bottle.', 'Race']);
    expect(pageOf(drive(newCareer(), 92, 86)).main.about).toBe('Spank-Old-Champs, GT3');
    expect(said(at(2, ['bronze', 'silver']))[1]).toBe('For gold: 90 points in all three races.');
    expect(pageOf(stops(startDue(newCareer(), 1), 90, 2)).main).toEqual({ way: 'race', text: 'Continue race', about: 'Neub\u00fcrgerring \u00b7 Stop\u00a03\u00a0of\u00a05' });
  });

  it('says when a season is out of reach, and offers the ways on', () => {
    const lost = drive(newCareer(), 92, 79);
    expect(said(lost)).toEqual(['92 points, 79 points, \u2013 to come', 'Bronze is out of reach: every race needs 85.', 'Race Me Lons again, New season, Drive on']);
    expect(said(driveOn(lost))).toEqual(['92 points, 79 points, \u2013 to drive *', 'Bronze is out of reach: every race needs 85.', 'Race, New season']);
    expect(said(drive(newCareer(), 88, 88))[1]).toBe('Bronze is out of reach: two races need 90.');
    const redo = stops(startAgain(lost, 1), 50, 1);
    expect(said(redo)).toEqual(['92 points, 85+ needed *, \u2013 to come', '79 so far. 85 keeps bronze in reach.', 'Continue race, New season']);
    // What would be gone for good is asked for.
    const asks = (c: Career) => pageOf(c).others.map((a) => a.ask);
    expect([asks(redo), asks(startAgain(lost, 1)), asks(lost), asks(driveOn(lost))]).toEqual([['Tap again to drop this race'], ['Drop all results?'], ['Drop all results?', 'Give up bronze?'], [undefined]]);
  });

  it('says beside the result of a race whether it was enough', () => {
    const words = (c: Career) => Object.values(verdictOf(c)).join(' ');
    expect(words(drive(newCareer(), 85))).toBe('Enough: bronze is in reach. To the season');
    expect(words(drive(newCareer(), 84))).toBe('Bronze is out of reach. To the season');
    expect(words(drive(newCareer(), 90, 90, 84))).toBe('Not enough: bronze missed. To the season');
    expect(words(drive(newCareer(), 90, 90, 85))).toBe('The Bronze Spray Bottle is yours. To the trophy');
  });

  it('ends a season with what was missing, or with its trophy', () => {
    expect(said(drive(newCareer(), 95, 90, 84)).slice(1)).toEqual(['Bronze missed: every race needs 85.', 'Race Spank-Old-Champs again, New season']);
    expect(said(drive(driveOn(drive(newCareer(), 60)), 95, 95)).slice(1)).toEqual(['Bronze missed: every race needs 85.', 'New season']);
    expect(said(drive(newCareer(), 92, 86, 91)).slice(1)).toEqual(['The Bronze Spray Bottle is yours.', 'On to LMP2']);
    expect(pageOf(drive(newCareer(), 92, 86, 91)).main.about).toBe('First race: Nightona, January');
    expect(said(drive(at(2, ['bronze', 'silver']), 90, 90, 90)).slice(1)).toEqual(['All three Spray Bottles are yours.', 'New career']);
  });
});
