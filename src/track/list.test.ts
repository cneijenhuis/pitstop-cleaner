import { describe, expect, it } from 'vitest';
import { BUILT, isTrack, nextTrack, TRACKS } from './list.ts';

describe('the tracks', () => {
  it('has five with their names and a drawing each, Me Lons first', () => {
    expect(TRACKS.map((t) => [t.id, t.name])).toEqual([['lons', 'Me Lons'], ['spank', 'Spank-Old-Champs'], ['neubuerger', 'Neubürgerring'], ['nightona', 'Nightona'], ['loosail', 'Loosail']]);
    expect(TRACKS.map((t) => t.country)).toEqual(['France', 'Belgium', 'Germany', 'USA', 'Qatar']);
    expect(new Set(TRACKS.map((t) => t.outline)).size).toBe(5);
    for (const { outline } of TRACKS) {
      expect(outline).toMatch(/^M[\d LQCMZ]+Z$/);
      for (const n of outline.match(/\d+/g)!) expect(Number(n)).toBeLessThanOrEqual(100);
    }
  });

  it('offers only what is built', () => {
    expect(BUILT[0]).toBe('lons');
    expect([isTrack('spank'), isTrack('nightona'), isTrack('monza'), isTrack(undefined)]).toEqual([true, true, false, false]);
  });

  it('goes round those offered, both ways', () => {
    const all = TRACKS.map((t) => t.id);
    expect([nextTrack('lons', 1, all), nextTrack('lons', -1, all), nextTrack('loosail', 1, all)]).toEqual(['spank', 'loosail', 'lons']);
    expect(nextTrack('spank', 1, ['lons', 'spank'])).toBe('lons');
  });
});
