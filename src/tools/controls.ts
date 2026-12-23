import { TAP_MAX_MS } from '../camera/pointer.ts';
import type { ScreenPoint } from './glass-hit.ts';
import type { Action } from './tools.ts';

export type Tool = 'spray' | 'cloth';

type Button = 'left' | 'right' | 'space';

const BITS: [Button, number][] = [
  ['left', 1],
  ['right', 2],
];

/**
 * What the player's fingers, mouse and keys ask of the tools. Pure: the DOM layer reports events in canvas
 * pixels, `take` hands out what happened since the last step. A press or button that `release` has
 * forgotten does nothing until it is made anew.
 */
export class Controls {
  /** The tool a finger on the glass uses. */
  active: Tool = 'cloth';
  private finger: { id: number; at: ScreenPoint } | null = null;
  private bottle: { id: number; since: number; used: boolean } | null = null;
  /** Mouse buttons and Space that are down and count, in the order they were pressed. */
  private pressed: Button[] = [];
  private mouseButtons = 0;
  private cursor: ScreenPoint | null = null;
  private moves: { action: Action; from: ScreenPoint; to: ScreenPoint }[] = [];

  /** A finger or pen went down on the canvas. Only one at a time uses a tool. */
  press(id: number, at: ScreenPoint): void {
    if (this.finger) return;
    this.finger = { id, at };
    this.dab(at);
  }

  /** A press that does not move still cleans: a move of no length. */
  private dab(at: ScreenPoint): void {
    if (this.use()?.action === 'wipe') this.moves.push({ action: 'wipe', from: at, to: at });
  }

  move(id: number, at: ScreenPoint): void {
    if (this.finger?.id !== id) return;
    const from = this.finger.at;
    this.finger.at = at;
    this.track(from, at);
  }

  /** A finger went up or was cancelled, on the canvas or on the bottle. */
  lift(id: number, time = 0, cancelled = false): void {
    if (this.finger?.id === id) {
      this.finger = null;
      // A cancelled press was no press: drop its dab.
      if (cancelled) this.moves = this.moves.filter((m) => m.from !== m.to);
    }
    const bottle = this.bottle;
    if (bottle?.id !== id) return;
    this.bottle = null;
    // A tap switches to the spray; a hold that was used returns to the tool before.
    if (!cancelled && !bottle.used && time - bottle.since < TAP_MAX_MS) this.active = 'spray';
  }

  /** A finger went down on the bottle: it sprays for as long as it is held. */
  holdBottle(id: number, time: number): void {
    this.bottle ??= { id, since: time, used: false };
  }

  select(tool: Tool): void {
    this.active = tool;
  }

  /** Any mouse event: where the cursor is and which buttons are down (the event's `buttons` bit mask). */
  mouse(at: ScreenPoint, buttons: number): void {
    const from = this.cursor;
    this.cursor = at;
    if (from) this.track(from, at, true);
    for (const [button, bit] of BITS) {
      if (buttons & bit && !(this.mouseButtons & bit)) {
        this.pressed.push(button);
        if (!this.finger) this.dab(at);
      }
      else if (!(buttons & bit)) this.pressed = this.pressed.filter((b) => b !== button);
    }
    this.mouseButtons = buttons;
  }

  space(down: boolean): void {
    if (!down) this.pressed = this.pressed.filter((b) => b !== 'space');
    else if (!this.pressed.includes('space')) this.pressed.push('space');
  }

  /** Forget everything that is held: on a jump, when the window loses focus and when the page is hidden. */
  release(): void {
    this.finger = null;
    this.bottle = null;
    this.pressed = [];
    this.moves = [];
  }

  /** The window lost focus: the buttons' release may never be reported. */
  blur(): void {
    this.release();
    this.mouseButtons = 0;
  }

  get bottleHeld(): boolean {
    return this.bottle !== null;
  }

  /** The tool in use right now and where, or null. A finger goes before the mouse and keys. */
  private use(): { action: Action; at: ScreenPoint } | null {
    if (this.finger) {
      return { action: this.bottle || this.active === 'spray' ? 'spray' : 'wipe', at: this.finger.at };
    }
    const last = this.pressed[this.pressed.length - 1];
    return last && this.cursor ? { action: last === 'left' ? 'wipe' : 'spray', at: this.cursor } : null;
  }

  private track(from: ScreenPoint, to: ScreenPoint, mouse = false): void {
    if ((mouse && this.finger) || (from.x === to.x && from.y === to.y)) return;
    const use = this.use();
    if (use) this.moves.push({ action: use.action, from, to });
  }

  /** What the tools should do in this step, and the moves made with them since the last one. */
  take(): { action: Action | null; at: ScreenPoint | null; moves: [ScreenPoint, ScreenPoint][] } {
    const use = this.use();
    if (use && this.bottle) this.bottle.used = true;
    const moves = this.moves.filter((m) => m.action === use?.action || !use);
    this.moves = [];
    // A stroke that ended since the last step still counts.
    const action = use?.action ?? moves[0]?.action ?? null;
    return { action, at: use?.at ?? null, moves: moves.filter((m) => m.action === action).map((m) => [m.from, m.to]) };
  }
}
