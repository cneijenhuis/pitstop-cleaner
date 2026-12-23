import type { DirtGrid } from '../dirt/grid.ts';
import type { GlassPoint } from './glass-hit.ts';
import { PRESS_LENGTH } from './values.ts';
import { WetCells } from './soak.ts';
import { spray } from './spray.ts';
import { underCloth, wipe } from './wipe.ts';
import type { Met } from './wipe.ts';

export type Action = 'spray' | 'wipe';

/** What the tools are doing on the glass, for the look, the sound and the hands. */
export interface ToolState {
  /** Null while no tool touches the glass. */
  action: Action | null;
  /** The aimed point, or null beside the glass. */
  aim: GlassPoint | null;
  /** Unit direction of the latest stroke, kept while it rests. */
  direction: GlassPoint;
  /** Speed of the stroke over the last step, millimetres per second. */
  speed: number;
  /** 0 when the dirt the cloth last met was all loose, 1 when it was all dry. */
  dryness: number;
}

/** The effect of the tools on the dirt, stepped on the fixed update. Pure: no DOM, no Three.js. */
export class Tools {
  readonly state: ToolState = { action: null, aim: null, direction: { x: 1, y: 0 }, speed: 0, dryness: 0 };
  private readonly wet: WetCells;
  /** Where the last wiped stroke ended: the cloth lies there, however rarely the pointer reports. */
  private cloth: GlassPoint | null = null;

  constructor(private readonly grid: DirtGrid) {
    this.wet = new WetCells(grid);
  }

  /**
   * One step of `dt` seconds. `aim` is where the tool is now (null beside the glass or with no tool in
   * use), `strokes` the pieces of glass the pointer travelled over since the last step.
   */
  step(dt: number, action: Action | null, aim: GlassPoint | null, strokes: readonly [GlassPoint, GlassPoint][] = []): void {
    const state = this.state;
    state.action = action;
    state.aim = action ? aim : null;
    let travelled = 0;
    const met: Met = { dry: 0, all: 0 };
    if (action === 'wipe') {
      for (const [from, to] of strokes) {
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        if (length <= 0) {
          const half = PRESS_LENGTH / 2;
          const { x, y } = state.direction;
          wipe(this.grid, { x: from.x - x * half, y: from.y - y * half }, { x: from.x + x * half, y: from.y + y * half }, met);
          this.cloth = from;
          continue;
        }
        travelled += length;
        state.direction = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
        wipe(this.grid, from, to, met);
        this.cloth = to;
      }
    } else if (action === 'spray') {
      for (const [from, to] of strokes) travelled += Math.hypot(to.x - from.x, to.y - from.y);
      if (aim) spray(this.grid, aim, dt, this.wet.add);
    }
    state.speed = dt > 0 ? travelled / dt : 0;
    if (met.all > 0) state.dryness = met.dry / met.all;

    if (action !== 'wipe') this.cloth = null;
    const cloth = this.cloth;
    this.wet.soak(this.grid, dt, cloth && ((x, y) => underCloth(cloth, state.direction, x, y)));
  }
}
