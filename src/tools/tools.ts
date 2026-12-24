import { CELL_MM, cellAt } from '../dirt/grid.ts';
import { LEVELS } from '../dirt/levels.ts';
import type { Grip } from '../dirt/levels.ts';
import type { DirtGrid } from '../dirt/grid.ts';
import type { GlassPoint } from './glass-hit.ts';
import { CLOTH_LENGTH, CLOTH_SPARE, CLOTH_SPEED, CLOTH_WIDTH, NEW_STROKE, PRESS_LENGTH, SQUIRT_GAP, SQUIRT_TIME } from './values.ts';
import { WetCells } from './soak.ts';
import { spray } from './spray.ts';
import { underCloth, wipe } from './wipe.ts';
import type { Met } from './wipe.ts';

export type Action = 'spray' | 'wipe';

/** What the tools are doing on the glass, for the look, the sound and the hands. */
export interface ToolState {
  /** Null while no tool touches the glass. */
  action: Action | null;
  /** Where the tool is: the point sprayed at, or the cloth, which may be behind the finger. Null beside the glass. */
  aim: GlassPoint | null;
  /** Unit direction of the latest stroke, kept while it rests. */
  direction: GlassPoint;
  /** Speed of the stroke over the last step, millimetres per second. */
  speed: number;
  /** 0 when the dirt the cloth last met was all loose, 1 when it was all dry. */
  dryness: number;
  /** Fluid on the glass ahead of the cloth in the last step, 0 to 1; 0 when not wiping. */
  wetness: number;
  /** Dirt the cloth met in the last step, weighted by how much it blocks: the mean amount per cell, 0 clean. */
  grime: number;
}

/** The effect of the tools on the dirt, stepped on the fixed update. Pure: no DOM, no Three.js. */
export class Tools {
  readonly state: ToolState = { action: null, aim: null, direction: { x: 1, y: 0 }, speed: 0, dryness: 0, wetness: 0, grime: 0 };
  private readonly wet: WetCells;
  /** Where the last wiped stroke ended: the cloth lies there, however rarely the pointer reports. */
  private cloth: GlassPoint | null = null;
  /** Where the finger wants the cloth: it follows as fast as the arm can. Null once it has been lifted. */
  private wanted: GlassPoint | null = null;
  /** Way it could have gone lately but did not have to (mm). */
  private spare = 0;
  /** The squirt under way or about to start, with the seconds of it still to come; and one waiting. */
  private squirting: { at: GlassPoint; left: number } | null = null;
  private waiting: GlassPoint | null = null;
  /** Seconds until the pump can be pressed again. */
  private recovering = 0;
  /** The cloth's way during a squirt, wiped when it is over. */
  private deferred: (readonly [GlassPoint, GlassPoint])[] = [];
  /** Seconds the squirt has held them up. */
  private deferredTime = 0;

  /** How the dirt of this round holds on. */
  grip: Readonly<Grip> = LEVELS.normal.grip;

  constructor(private readonly grid: DirtGrid) {
    this.wet = new WetCells(grid);
  }

  /**
   * The pump was pressed with `at` aimed at. It sprays when the one under way is over; only one waits, the
   * latest.
   */
  squirt(at: GlassPoint): void {
    if (this.squirting) this.waiting = at;
    else this.squirting = { at, left: SQUIRT_TIME };
  }

  /** Forget the squirts and what waits for them: the player let go of everything. */
  clear(): void {
    this.squirting = this.waiting = this.wanted = null;
    this.recovering = 0;
    this.deferred = [];
    this.deferredTime = 0;
  }

  /** As new, for the next windscreen. The state object stays the same one. */
  reset(): void {
    this.clear();
    this.wet.clear();
    this.cloth = null;
    Object.assign(this.state, { action: null, aim: null, direction: { x: 1, y: 0 }, speed: 0, dryness: 0, wetness: 0, grime: 0 });
  }

  /**
   * One step of `dt` seconds. `wiping`: the cloth is on the glass, at `aim` (null beside it), and `strokes`
   * are the pieces of glass it travelled over since the last step. A squirt under way goes first: the state
   * reports it, and the cloth's way is wiped afterwards. The cloth goes the finger's way as far as the arm is
   * fast enough; once behind, it takes the straight way to where the finger is. Lifted, it stops where it is.
   */
  step(dt: number, wiping: boolean, aim: GlassPoint | null = null, strokes: readonly (readonly [GlassPoint, GlassPoint])[] = []): void {
    const squirt = this.recovering > 1e-9 ? null : this.squirting;
    this.recovering = Math.max(0, this.recovering - dt);
    /** What the strokes took, for the speed. */
    let time = dt;
    const action: Action | null = squirt ? 'spray' : wiping ? 'wipe' : null;
    if (squirt) {
      if (wiping) this.deferred.push(...strokes);
      this.deferredTime += dt;
      strokes = [];
    } else if (this.deferred.length) {
      strokes = [...this.deferred, ...strokes];
      this.deferred = [];
      time += this.deferredTime;
    }
    if (!squirt) this.deferredTime = 0;
    // Lifted: the rest of the way is off.
    if (!wiping && !strokes.length && !this.deferred.length) this.wanted = null;
    const state = this.state;
    state.action = action;
    let travelled = 0;
    const met: Met = { dry: 0, all: 0 };
    /** Path the cloth cleaned in this step, dabs included, and the fluid it ran into. */
    let cleaned = 0;
    let wetness = 0;
    // Strokes deferred by a squirt are wiped even if the cloth has been lifted since.
    if (!squirt) {
      for (const [from, to] of this.follow(strokes, CLOTH_SPEED * time)) {
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        if (length <= 0) {
          const half = PRESS_LENGTH / 2;
          const { x, y } = state.direction;
          wetness = Math.max(wetness, this.fluidAhead(from, state.direction));
          cleaned += PRESS_LENGTH;
          wipe(this.grid, { x: from.x - x * half, y: from.y - y * half }, { x: from.x + x * half, y: from.y + y * half }, met, this.grip);
          this.cloth = from;
          continue;
        }
        travelled += length;
        state.direction = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
        cleaned += length;
        wetness = Math.max(wetness, this.fluidAhead(to, state.direction));
        wipe(this.grid, from, to, met, this.grip);
        this.cloth = to;
      }
    } else {
      // The whole squirt is the same however long the steps are.
      const part = Math.min(dt, squirt.left);
      spray(this.grid, squirt.at, part / SQUIRT_TIME, this.wet.add);
      squirt.left -= part;
      if (squirt.left < 1e-9) {
        this.squirting = this.waiting && { at: this.waiting, left: SQUIRT_TIME };
        this.waiting = null;
        this.recovering = SQUIRT_GAP;
      }
    }
    // Beside the glass the cloth is nowhere, once it has gone the rest of its way.
    const behind = this.wanted !== null && this.cloth !== null && this.cloth !== this.wanted;
    state.aim = squirt ? squirt.at : action && (aim || behind) ? (this.cloth ?? aim) : null;
    state.speed = time > 0 ? travelled / time : 0;
    // A resting cloth keeps what it lies on: nothing.
    state.wetness = wetness;
    // `met` counts cloth lengths per cell; over all cells that is the swept area divided by one cell's.
    state.grime = cleaned > 0 ? met.all / ((cleaned * CLOTH_WIDTH) / (CELL_MM.u * CELL_MM.v)) : 0;
    if (met.all > 0) state.dryness = met.dry / met.all;

    // It lies on the glass only while it wipes; during a squirt its place is kept, to go on from there.
    if (!action) this.cloth = null;
    const cloth = action === 'wipe' ? this.cloth : null;
    this.wet.soak(this.grid, dt, cloth && ((x, y) => underCloth(cloth, state.direction, x, y)));
  }

  /** The pieces the cloth really goes for these strokes of the finger, at most `reach` mm; dabs as they are. */
  private follow(strokes: readonly (readonly [GlassPoint, GlassPoint])[], reach: number): (readonly [GlassPoint, GlassPoint])[] {
    const way: (readonly [GlassPoint, GlassPoint])[] = [];
    let at = this.wanted && this.cloth;
    // Already behind, it goes straight to the finger, not along all its turns.
    let behind = at !== null && at !== this.wanted;
    let ahead: GlassPoint[] = behind ? [this.wanted!] : [];
    for (const [from, to] of strokes) {
      const dab = from.x === to.x && from.y === to.y;
      if (dab || !at || !this.wanted || Math.hypot(from.x - this.wanted.x, from.y - this.wanted.y) > NEW_STROKE) {
        // Put down anew.
        at = from;
        ahead = [];
        behind = false;
        this.spare = 0;
        if (dab) way.push([from, from]);
      }
      if (!dab) {
        if (behind) ahead = [to];
        else ahead.push(to);
      }
      this.wanted = to;
    }
    reach += this.spare;
    for (const to of ahead) {
      if (!at || reach <= 0) break;
      const length = Math.hypot(to.x - at.x, to.y - at.y);
      if (length <= 0) {
        at = to;
        continue;
      }
      const k = reach / length;
      const next: GlassPoint = k >= 1 ? to : { x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k };
      way.push([at, next]);
      at = next;
      reach -= length;
    }
    this.spare = Math.min(CLOTH_SPARE, Math.max(0, reach));
    return way;
  }

  /** The most fluid at three places along the leading edge of a cloth at `at`. */
  private fluidAhead(at: GlassPoint, direction: GlassPoint): number {
    let most = 0;
    for (const across of [-CLOTH_WIDTH / 3, 0, CLOTH_WIDTH / 3]) {
      const x = at.x + (direction.x * CLOTH_LENGTH) / 2 - direction.y * across;
      const y = at.y + (direction.y * CLOTH_LENGTH) / 2 + direction.x * across;
      const cell = cellAt(x, y);
      if (cell >= 0) most = Math.max(most, this.grid.fluid[cell]!);
    }
    return most;
  }
}
