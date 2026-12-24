/*
 * Runs a recorded stop again, on a windscreen of its own: the same round and the same tools, a step at a time or
 * many at once. Several may play the same recording. Pure.
 */
import { DirtGrid, FIELDS } from '../dirt/grid.ts';
import { LEVELS } from '../dirt/levels.ts';
import { cleanedShares, coverage, markStart, quality } from '../dirt/measure.ts';
import { driverZone } from '../dirt/sight-zone.ts';
import { STEP } from '../engine/loop.ts';
import { RUN_ON } from '../round/phase.ts';
import { Round } from '../round/round.ts';
import type { GlassPoint } from '../tools/glass-hit.ts';
import { Tools } from '../tools/tools.ts';
import { feed } from './input.ts';
import { HOP_OFF, JUMP } from './recording.ts';
import type { Recording } from './recording.ts';

/** Bottle and cloth, as the figure needs them. */
export interface HandsNow {
  /** The tool chosen on the hood, or null off it. */
  held: 'spray' | 'cloth' | null;
  /** Where the cloth is, or was last on the glass; null before it ever was. */
  cloth: GlassPoint | null;
  wiping: boolean;
  /** Unit direction of the latest stroke. */
  direction: GlassPoint;
  /** Where the bottle points, or pointed last; null before the first squirt. */
  bottle: GlassPoint | null;
  squirting: boolean;
}

/** Steps a replay has in all: the recorded ones, and the car driving on. */
export const stepsOf = (recording: Recording) => recording.steps + Math.round(RUN_ON / STEP);

/** Gives `grid` the windscreen as it came in. */
function asStarted(grid: DirtGrid, { start }: Recording): void {
  grid.clear();
  grid.dust.set(start.dust);
  grid.bugs.set(start.bugs);
  grid.rubber.set(start.rubber);
  markStart(grid);
}

export function createPlayer(recording: Recording) {
  const zone = driverZone();
  const grid = new DirtGrid(zone.weight);
  const tools = new Tools(grid);
  tools.grip = LEVELS[recording.settings.level ?? 'normal'].grip;
  const round = new Round(recording.settings, () => ({ coverage: coverage(grid), quality: quality(grid), ...cleanedShares(recording.start, grid, zone.inside) }));
  const hands: HandsNow = { held: null, cloth: null, wiping: false, direction: tools.state.direction, bottle: null, squirting: false };
  const total = stepsOf(recording);
  let index = 0;

  function restart(): void {
    asStarted(grid, recording);
    tools.reset();
    round.reset();
    round.start();
    index = 0;
    hands.held = hands.cloth = hands.bottle = null;
    hands.wiping = hands.squirting = false;
    hands.direction = tools.state.direction;
  }

  /** One fixed step on. False at the end, and once the next stop is being recorded. */
  function step(): boolean {
    if (index >= total || !recording.current) return false;
    if (index < recording.steps) {
      const events = recording.events(index);
      if (events & JUMP) round.jump();
      if (events & HOP_OFF) round.hopOff();
      round.step(STEP);
      feed(tools, recording.input(index), STEP);
      hands.held = recording.held(index);
    } else {
      // The car drives on; the windscreen stays as the results show it.
      round.step(STEP);
      hands.held = null;
    }
    const { action, aim, direction } = tools.state;
    const running = index < recording.steps;
    hands.wiping = running && action === 'wipe' && aim !== null;
    hands.squirting = running && action === 'spray';
    if (hands.wiping) hands.cloth = aim;
    if (hands.squirting) hands.bottle = aim;
    hands.direction = direction;
    index++;
    return true;
  }

  restart();
  return {
    grid,
    tools: tools.state,
    /** What it plays. */
    recording,
    hands,
    step,
    restart,
    /** Puts its windscreen into `target`, the one that is drawn: for a player that was run ahead for a cut. */
    show(target: DirtGrid): void {
      for (const field of [...FIELDS, 'strokeX', 'strokeY'] as const) target[field].set(grid[field]);
      target.startDirt = grid.startDirt;
      target.version++;
    },
    /**
     * On to the step `target` (backwards it starts afresh), at most `budget` steps now. True once there: call again
     * with the same target until then, to spread the work over frames.
     */
    seek(target: number, budget = Infinity): boolean {
      const goal = Math.min(total, Math.max(0, Math.round(target)));
      if (goal < index) restart();
      for (let n = 0; n < budget && index < goal; n++) if (!step()) break;
      return index === goal;
    },
    /** Steps played. */
    get index() {
      return index;
    },
    /** Seconds since the car began to drive in. */
    get time() {
      return index * STEP;
    },
    get moment() {
      return round.moment;
    },
    get stance() {
      return round.stance;
    },
    get record() {
      return round.record;
    },
  };
}
export type Player = ReturnType<typeof createPlayer>;
