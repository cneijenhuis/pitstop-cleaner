/*
 * The views from close up, over the cleaner's shoulder, on his hands and through the windscreen: a normal stop's replay
 * has one of them nearly always, however the player pumps and wipes.
 */
import { describe, expect, it } from 'vitest';
import { brisk, calm, human, leisurely, recordStop } from '../scene/cleaner-stops.ts';
import type { Hands } from '../scene/cleaner-stops.ts';
import { cleanerMoves } from '../scene/cleaner-moves.ts';
import { cleanerTrack } from '../scene/cleaner-track.ts';
import { createAngles } from './angles.ts';
import { planReplay } from './cut.ts';
import { STOPS, playStop } from './stops.ts';
import type { Recording } from './recording.ts';
import { summarize } from './summary.ts';

const CLOSE = ['shoulder', 'hands', 'screen'];
const NORMAL = ['usual', 'short', 'overrun', 'onAndOff', 'stumbleLate'];
const PLAYERS: Record<string, (name: string) => Recording> = {
  ...Object.fromEntries(Object.entries({ good: calm, brisk, human, leisurely } as Record<string, Hands>).map(([who, hands]) => [who, (name: string) => recordStop(STOPS[name]!, hands)])),
  turns: (name) => playStop({ ...STOPS[name]!, hands: 'busy' }).recording,
};

describe('the replay from close up', () => {
  it.each(Object.keys(PLAYERS))('has at least one of the three close views nearly always (%s)', { timeout: 120000 }, (who) => {
    let [all, close] = [0, 0];
    const taken = new Set<string>();
    for (const name of NORMAL) {
      const recording = PLAYERS[who]!(name);
      const summary = summarize(recording);
      // Also as for a box on the left of the car, where his places are planned from left to right.
      const { angles } = createAngles(summary, cleanerMoves(cleanerTrack(recording, name === 'overrun')));
      for (let seed = 1; seed <= 100; seed++, all++) {
        const ids = planReplay(summary, angles, seed).map((s) => s.angle).filter((id) => CLOSE.includes(id));
        if (ids.length) close++;
        ids.forEach((id) => taken.add(id));
      }
    }
    expect(close / all).toBeGreaterThan(0.95);
    expect([...taken].sort()).toEqual([...CLOSE].sort());
  });
});
