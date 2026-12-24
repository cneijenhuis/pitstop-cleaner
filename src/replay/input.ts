/* What the tools are given in one fixed step, the same while playing and in a replay. Pure. */
import type { GlassPoint } from '../tools/glass-hit.ts';
import type { Tools } from '../tools/tools.ts';

export interface StepInput {
  /** The player let go of everything since the last step. */
  reset: boolean;
  /** Where the pump was pressed, on the glass, in order. */
  squirts: GlassPoint[];
  wiping: boolean;
  aim: GlassPoint | null;
  strokes: [GlassPoint, GlassPoint][];
}

export function feed(tools: Tools, { reset, squirts, wiping, aim, strokes }: StepInput, dt: number): void {
  if (reset) tools.clear();
  for (const at of squirts) tools.squirt(at);
  tools.step(dt, wiping, aim, strokes);
}
