import { describe, expect, it } from 'vitest';
import { BUILT } from '../track/list.ts';
import { clockText, courseOf, dueStop, finished, parseRace, raceName, raceResult, recordStop, startRace, STOP_COUNT, stopName, windscreen } from './course.ts';

const { stops: STOPS } = courseOf('lons');
import type { Race } from './course.ts';

const after = (...points: number[]) => points.reduce<Race>((race, p, i) => recordStop(race, i, p), startRace(7));

describe('the course of a race', () => {
  it('has five stops within 24 hours from 16:00, in order', () => {
    expect(STOPS.map((s) => clockText(s.time))).toEqual(['18:00', '21:45', '1:30', '6:20', '12:30']);
    const since = STOPS.map((s) => (s.time - 16 + 24) % 24);
    expect(since).toEqual([...since].sort((a, b) => a - b));
    expect(STOPS.map((s) => s.sign)).toEqual(['sun', 'low', 'moon', 'low', 'sun']);
    expect(stopName(1)).toBe('Stop 2 of 5');
  });

  it('is the same on all tracks but Loosail, and everywhere of five stops within its length, in order', () => {
    for (const id of BUILT) {
      const { hours, start, stops } = courseOf(id);
      expect([id, courseOf(id) === courseOf('lons'), raceName(id)]).toEqual([id, id !== 'loosail', id === 'loosail' ? '10 hours' : '24 hours']);
      expect(stops.length).toBe(STOP_COUNT);
      const since = stops.map((s) => (s.time - start + 24) % 24);
      expect(since).toEqual([...since].sort((a, b) => a - b));
      expect(since.at(-1)!).toBeLessThan(hours);
    }
  });

  it('goes at Loosail from the afternoon into the night', () => {
    const { stops } = courseOf('loosail');
    expect(stops.map((s) => clockText(s.time))).toEqual(['14:30', '17:15', '18:10', '19:15', '23:30']);
    expect(stops.map((s) => s.word)).toEqual(['Afternoon', 'Sunset', 'Dusk', 'Nightfall', 'Night']);
    expect(new Set(stops.map((s) => s.sign)).size).toBe(5);
  });

  it('gives every stop its own windscreen, the same every time', () => {
    for (const seed of [0, 1, 7, 0xffffffff]) {
      const race = startRace(seed);
      const screens = STOPS.map((_, i) => windscreen(race, i));
      expect(new Set(screens).size).toBe(5);
      expect(STOPS.map((_, i) => windscreen({ ...race, points: [50] }, i))).toEqual(screens);
      expect(screens.every((s) => Number.isInteger(s) && s >= 0 && s <= 0xffffffff)).toBe(true);
    }
    expect(windscreen(startRace(1), 0)).not.toBe(windscreen(startRace(2), 0));
  });

  it('takes the stops in turn, each only once', () => {
    const one = after(80);
    expect([dueStop(one), one.points]).toEqual([1, [80]]);
    expect(recordStop(one, 0, 90)).toBe(one);
    expect(recordStop(one, 3, 90)).toBe(one);
    const all = after(80, 90, 70, 60, 100);
    expect([finished(one), finished(all)]).toEqual([false, true]);
    expect(recordStop(all, 5, 50)).toBe(all);
  });

  it('results in the average', () => {
    expect(raceResult([80, 90, 70, 60, 100])).toBe(80);
    expect(raceResult([80, 81])).toBe(81);
    expect(raceResult([])).toBe(0);
  });

  it('is read back as it was kept, and nothing else is', () => {
    const race = after(80, 90);
    expect(parseRace(JSON.parse(JSON.stringify(race)))).toEqual(race);
    const bad = [null, 7, {}, { seed: -1, points: [] }, { seed: 1.5, points: [] }, { seed: 1 }, { seed: 1, points: [101] }, { seed: 1, points: ['1'] }, { seed: 1, points: [1, 2, 3, 4, 5] }];
    for (const data of bad) expect(parseRace(data)).toBeNull();
    expect(parseRace({ seed: 1, points: [] })).toEqual({ track: 'lons', seed: 1, points: [], counts: false });
  });

  it('keeps its track, takes one without for Me Lons, and counts none whose track is not there', () => {
    const at = (track?: unknown) => parseRace({ track, seed: 1, points: [50], counts: true });
    expect(at('spank')).toEqual({ track: 'spank', seed: 1, points: [50], counts: true });
    expect(at()).toEqual({ track: 'lons', seed: 1, points: [50], counts: true });
    expect([at('monza'), at(7), at('imola')].map((r) => [r!.track, r!.counts])).toEqual(Array(3).fill(['lons', false]));
    expect(recordStop(startRace(1, true, 'spank'), 0, 9).track).toBe('spank');
  });
});
