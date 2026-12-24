/* What the hands will do shortly, read from a recording, so that a figure can be there in time. Pure. */
import { STEP } from '../engine/loop.ts';
import type { GlassPoint } from '../tools/glass-hit.ts';
import type { Recording } from './recording.ts';

export interface Coming {
  /** Seconds from now, 0 if it is under way. */
  in: number;
  at: GlassPoint;
}

export interface Ahead {
  /** Where the cloth is wiping `seconds` from now, or null. */
  cloth: GlassPoint | null;
  /** Where the bottle is spraying then, or null. */
  bottle: GlassPoint | null;
  /** The next time the cloth touches the glass (or is on it now), and the next squirt to begin. */
  nextCloth: Coming | null;
  nextSquirt: Coming | null;
}

export function createAhead(recording: Recording) {
  /** The steps in which a squirt begins, and the next of each step on: found once. */
  const squirts: number[] = [];
  const at = { x: 0, y: 0 };
  for (let i = 0; i < recording.steps; i++) {
    if (recording.action(i) === 'spray' && (i === 0 || recording.action(i - 1) !== 'spray') && recording.aim(i, at)) squirts.push(i);
  }
  const point = (i: number): GlassPoint | null => {
    const p = { x: 0, y: 0 };
    return recording.aim(i, p) ? p : null;
  };

  /** `index`: steps played, as the player counts them. */
  return (index: number, seconds = 0.3): Ahead => {
    const now = Math.max(0, index - 1);
    const then = now + Math.round(seconds / STEP);
    const action = then < recording.steps ? recording.action(then) : null;
    let nextCloth: Coming | null = null;
    for (let i = now; i < recording.steps; i++) {
      if (recording.action(i) !== 'wipe') continue;
      const p = point(i);
      if (!p) continue;
      nextCloth = { in: (i - now) * STEP, at: p };
      break;
    }
    let [low, high] = [0, squirts.length];
    while (low < high) {
      const mid = (low + high) >> 1;
      if (squirts[mid]! <= now) low = mid + 1;
      else high = mid;
    }
    const s = squirts[low];
    return {
      cloth: action === 'wipe' ? point(then) : null,
      bottle: action === 'spray' ? point(then) : null,
      nextCloth,
      nextSquirt: s === undefined ? null : { in: (s - now) * STEP, at: point(s)! },
    };
  };
}
