import { describe, expect, it, vi } from 'vitest';
import { STEP } from '../engine/loop.ts';
import { cleanerMoves } from '../scene/cleaner-moves.ts';
import { cleanerTrack } from '../scene/cleaner-track.ts';
import type { Recording } from './recording.ts';
import { BUDGET, createShow } from './show.ts';
import { STOPS, playStop } from './stops.ts';

vi.setConfig({ testTimeout: 60_000 });

const live = () => playStop({ ...STOPS.usual!, hands: 'busy' });
const movesOf = (recording: Recording) => cleanerMoves(cleanerTrack(recording));

describe('the replay as it runs', () => {
  it('shows one shot after the other, jumps forward only, and starts anew with another cut', () => {
    const { recording } = live();
    let time = 0;
    // Each look at the clock costs a millisecond: the running ahead has its budget and no more.
    const show = createShow(recording, 3, () => (time += 1), movesOf(recording));
    const cuts: string[][] = [[], []];
    let seconds = 0;
    for (let i = 0; i < 90 * 60 && show.runs < 2; i++) {
      const [before, runs] = [show.playing ? show.player.time : null, show.runs];
      const clock = time;
      show.step();
      // Two players are never both sought for longer than one budget each.
      expect(time - clock).toBeLessThanOrEqual(2 * (BUDGET + 2));
      if (!show.playing) continue;
      if (show.runs < 2) {
        const angle = `${show.shot.angle} ${show.shot.from.toFixed(2)}`;
        if (cuts[show.runs]!.at(-1) !== angle) cuts[show.runs]!.push(angle);
      }
      if (before === null || show.runs !== runs) continue;
      seconds += STEP;
      if (show.jumped) expect(show.player.time).toBeGreaterThan(before);
      else expect(show.player.time - before).toBeLessThanOrEqual(STEP + 1e-9);
    }
    expect(show.runs).toBe(2);
    expect(cuts[0]!.length).toBeGreaterThanOrEqual(7);
    expect(cuts[0]).not.toEqual(cuts[1]);
    // Twice 20 to 30 seconds, and a little where the running ahead was late.
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(70);
  });

  it('stands still once the next stop has taken the recording', () => {
    const stop = live();
    const show = createShow(stop.recording, 3, () => 0, movesOf(stop.recording));
    while (!show.playing) show.step();
    stop.recorder.start(stop.recording.settings, stop.recording.start);
    const at = show.player.index;
    show.step();
    expect(show.playing).toBe(false);
    expect(show.player.index).toBe(at);
  });
});
