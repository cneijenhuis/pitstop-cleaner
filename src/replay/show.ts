/*
 * The replay as it runs: cut after cut through a recorded stop, and when it is over again with newly chosen
 * angles. One player is shown, a second runs ahead to the next cut, a little each frame. Pure; the clock is given.
 */
import { STEP } from '../engine/loop.ts';
import { createAngles, CAMERAS, newView } from './angles.ts';
import type { View } from './angles.ts';
import { planReplay } from './cut.ts';
import type { PlannedShot } from './cut.ts';
import type { CleanerMoves } from '../scene/cleaner-moves.ts';
import { createPlayer } from './player.ts';
import type { Player } from './player.ts';
import type { Recording } from './recording.ts';
import { summarize } from './summary.ts';

/** What the running ahead may take of each step (ms). */
export const BUDGET = 3;
/** Steps tried at once before the clock is asked again. */
const CHUNK = 4;

/** `moves`: the cleaner's, in this recording. */
export function createShow(recording: Recording, seed: number, now: () => number, moves: CleanerMoves) {
  const summary = summarize(recording);
  const angles = createAngles(summary, moves);
  const cut = (n: number) => planReplay(summary, angles.angles, seed + n * 7919);
  let shown = createPlayer(recording);
  let ahead = createPlayer(recording);
  let runs = 0;
  let plan = cut(0);
  let next = cut(1);
  let index = 0;
  let playing = false;
  let jumped = false;
  const view = newView();

  const stepAt = (time: number) => Math.round(time / STEP);

  /** Takes `player` to the step `goal` for at most `BUDGET` milliseconds; true once it is there. */
  function run(player: Player, goal: number): boolean {
    const start = now();
    do {
      if (player.seek(goal, CHUNK)) return true;
    } while (now() - start < BUDGET);
    return false;
  }

  /** The next shot that does not simply follow on: where `ahead` has to go. */
  function upcoming(): PlannedShot {
    for (let i = index + 1; i < plan.length; i++) if (plan[i]!.from - plan[i - 1]!.to > STEP) return plan[i]!;
    return next[0]!;
  }

  return {
    /** The player whose picture is shown. */
    get player() {
      return shown;
    },
    get shot(): PlannedShot {
      return plan[index]!;
    },
    /** False until the first shot can be shown. */
    get playing() {
      return playing;
    },
    /** The last step went on to another time, not to the next moment. */
    get jumped() {
      return jumped;
    },
    /** Replays watched to their end. */
    get runs() {
      return runs;
    },
    angles,
    /** One fixed step on. Nothing happens once the recording has been taken for the next stop. */
    step(): void {
      jumped = false;
      if (!recording.current) {
        playing = false;
        return;
      }
      if (!playing) {
        if (!run(shown, stepAt(plan[0]!.from))) return;
        playing = jumped = true;
        return;
      }
      shown.step();
      const shot = plan[index]!;
      const at = shown.index;
      if (at >= stepAt(shot.to)) {
        const last = index === plan.length - 1;
        const follows = last ? undefined : plan[index + 1]!;
        if (follows && at >= stepAt(follows.from) - 1) index++;
        else if (run(ahead, stepAt(upcoming().from))) {
          [shown, ahead] = [ahead, shown];
          jumped = true;
          if (last) {
            runs++;
            plan = next;
            next = cut(runs + 1);
            index = 0;
          } else index++;
        }
        return;
      }
      run(ahead, stepAt(upcoming().from));
    },
    /** The camera of the shot, `alpha` of the way from the step before to this one. */
    view(alpha: number, aspect: number, still: boolean): View {
      const shot = plan[index]!;
      const camera = CAMERAS.find((c) => c.id === shot.angle)!;
      const time = Math.max(shot.from, shown.time - (1 - alpha) * STEP);
      const middle = (shot.from + shot.to) / 2;
      const progress = Math.min(1, (time - shot.from) / (shot.to - shot.from));
      return angles.view(camera, shot.from, shot.to, still ? middle : time, still ? 0.5 : progress, aspect, view);
    },
  };
}
export type Show = ReturnType<typeof createShow>;
