import type { ScreenPoint } from './glass-hit.ts';

export type Tool = 'spray' | 'cloth';

/** What happened since the last step, in canvas pixels. */
export interface Taken {
  /** 'wipe' while the cloth is on the glass, or was since the last step. */
  action: 'wipe' | null;
  at: ScreenPoint | null;
  moves: [ScreenPoint, ScreenPoint][];
  /** Where the pump was pressed, in order: one squirt each. */
  squirts: ScreenPoint[];
  /** Everything was released: squirts already handed over are off too. */
  reset: boolean;
}

/**
 * What the player's fingers, mouse and keys ask of the tools. Pure: the DOM layer reports events in canvas
 * pixels, `take` hands out what happened since the last step. A press or button that `release` has
 * forgotten does nothing until it is made anew. The cloth is used for as long as it is held; the bottle
 * has a pump, so each press sprays once and holding adds nothing.
 */
export class Controls {
  /** The tool a finger on the glass uses. */
  active: Tool = 'cloth';
  /** The finger that wipes. */
  private finger: { id: number; at: ScreenPoint } | null = null;
  private bottle: { id: number; used: boolean } | null = null;
  /** The left mouse button is down and counts. */
  private left = false;
  private spaceDown = false;
  private mouseButtons = 0;
  private cursor: ScreenPoint | null = null;
  private moves: [ScreenPoint, ScreenPoint][] = [];
  private squirts: { id: number; at: ScreenPoint }[] = [];
  /** Fingers that pumped and are still down. */
  private readonly pumping = new Set<number>();
  private cleared = false;

  /**
   * A finger or pen went down on the glass. With the spray in use every such press sprays once, whatever
   * other fingers do; with the cloth, only one finger at a time wipes.
   */
  press(id: number, at: ScreenPoint): void {
    if (this.bottle || this.active === 'spray') {
      this.pumping.add(id);
      this.squirts.push({ id, at });
      if (this.bottle) this.bottle.used = true;
    } else if (!this.finger) {
      this.finger = { id, at };
      this.dab(at);
    }
  }

  /** A press that does not move still cleans: a move of no length. */
  private dab(at: ScreenPoint): void {
    this.moves.push([at, at]);
  }

  move(id: number, at: ScreenPoint): void {
    if (this.finger?.id !== id) return;
    const from = this.finger.at;
    this.finger.at = at;
    this.track(from, at);
  }

  /** A finger went up or was cancelled, on the canvas or on the bottle. */
  lift(id: number, cancelled = false): void {
    if (this.finger?.id === id) {
      this.finger = null;
      // A cancelled press was no press: drop its dab.
      if (cancelled) this.moves = this.moves.filter(([from, to]) => from !== to);
    }
    // Likewise its squirt, if the tools have not had it.
    if (this.pumping.delete(id) && cancelled) this.squirts = this.squirts.filter((s) => s.id !== id);
    const bottle = this.bottle;
    if (bottle?.id !== id) return;
    this.bottle = null;
    // A press of any length switches to the spray, unless it was used to spray: then the tool before returns.
    if (!cancelled && !bottle.used) this.active = 'spray';
  }

  /** A finger went down on the bottle: while it is held, taps on the glass spray. */
  holdBottle(id: number): void {
    this.bottle ??= { id, used: false };
    // A finger that was wiping stops; it sprays only with a new tap.
    this.finger = null;
  }

  select(tool: Tool): void {
    this.active = tool;
    if (tool === 'spray') this.finger = null;
  }

  /** Any mouse event: where the cursor is and which buttons are down (the event's `buttons` bit mask). */
  mouse(at: ScreenPoint, buttons: number): void {
    const from = this.cursor;
    this.cursor = at;
    if (from && this.left && !this.finger) this.track(from, at);
    const pressed = buttons & ~this.mouseButtons;
    if (pressed & 1) {
      this.left = true;
      if (!this.finger) this.dab(at);
    } else if (!(buttons & 1)) this.left = false;
    if (pressed & 2) this.squirts.push({ id: -1, at });
    this.mouseButtons = buttons;
  }

  /** Space sprays once at the cursor for each press. */
  space(down: boolean): void {
    if (down && !this.spaceDown && this.cursor) this.squirts.push({ id: -1, at: this.cursor });
    this.spaceDown = down;
  }

  /** Forget everything that is held: on a jump, when the window loses focus and when the page is hidden. */
  release(): void {
    this.finger = null;
    this.bottle = null;
    this.left = false;
    this.moves = [];
    this.squirts = [];
    this.pumping.clear();
    this.cleared = true;
  }

  /** The window lost focus: the buttons' release may never be reported. */
  blur(): void {
    this.release();
    this.mouseButtons = 0;
    this.spaceDown = false;
  }

  get bottleHeld(): boolean {
    return this.bottle !== null;
  }

  private track(from: ScreenPoint, to: ScreenPoint): void {
    if (from.x !== to.x || from.y !== to.y) this.moves.push([from, to]);
  }

  /** What the tools should do in this step: everything since the last one. A finger goes before the mouse. */
  take(): Taken {
    const at = this.finger?.at ?? (this.left ? this.cursor : null);
    const moves = this.moves;
    const squirts = this.squirts.map((s) => s.at);
    const reset = this.cleared;
    this.moves = [];
    this.squirts = [];
    this.cleared = false;
    // A stroke that ended since the last step still counts.
    return { action: at || moves.length ? 'wipe' : null, at, moves, squirts, reset };
  }
}
