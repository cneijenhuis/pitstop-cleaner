import type { Controls } from '../tools/controls.ts';
import { PressTracker } from './pointer.ts';
import type { Phase } from './controller.ts';

/** A press longer than this may be a thumb that only rested on the screen. */
const SLOW_MS = 300;

export interface InputTarget {
  readonly currentPhase: Phase;
  /** A tap, click or Space beside the car: starts the round, or jumps on. `slow`: the finger had rested there. */
  tap(slow?: boolean): void;
  /** E: jump back off the car. */
  hopOff(): void;
  /** Enter or Space where no tool is in use: the next stop, once the round is over. */
  confirm(): void;
  drag(dx: number, dy: number, screenWidth: number): void;
}

/**
 * Pointer and keyboard input on the canvas and the keys. Standing: drag turns the view, a tap or click
 * without dragging, or Space, starts the round or jumps on. On the hood pointers use the tools, each press of Space sprays once and E hops off.
 * The tool state ignores what happens outside the hood pose (the scene releases it). Returns a function
 * that removes the listeners.
 */
export function attachInput(canvas: HTMLElement, target: InputTarget, controls: Controls): () => void {
  const tracker = new PressTracker();
  /** The pointer that may turn the view or jump. */
  let looking: number | null = null;
  let since = 0;

  const point = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const tap = (slow = false) => {
    controls.release();
    target.tap(slow);
  };

  const down = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') controls.mouse(point(e), e.buttons);
    else if (target.currentPhase === 'hood') controls.press(e.pointerId, point(e));
    // The latest finger counts: one that rests on the screen must not block the jump.
    if (target.currentPhase !== 'standing' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    looking = e.pointerId;
    since = e.timeStamp;
    tracker.begin(e.clientX, e.clientY);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') controls.mouse(point(e), e.buttons);
    else controls.move(e.pointerId, point(e));
    if (e.pointerId !== looking) return;
    const d = tracker.move(e.clientX, e.clientY);
    if (d) target.drag(d.dx, d.dy, canvas.clientWidth);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') controls.mouse(point(e), e.type === 'pointerup' ? e.buttons : 0);
    else controls.lift(e.pointerId, e.type !== 'pointerup');
    if (e.pointerId !== looking) return;
    looking = null;
    if (e.type === 'pointerup' && tracker.end() === 'tap' && target.currentPhase === 'standing') tap(e.timeStamp - since > SLOW_MS);
  };
  const keydown = (e: KeyboardEvent) => {
    if (e.code === 'KeyE') {
      if (!e.repeat && target.currentPhase === 'hood') {
        controls.release();
        target.hopOff();
      }
      return;
    }
    const focused = (e.target as { tagName?: string } | null)?.tagName === 'BUTTON';
    if (e.code === 'Enter') {
      if (!e.repeat && !focused) target.confirm();
      return;
    }
    // Space on a focused button presses that button.
    if (e.code !== 'Space' || focused) return;
    e.preventDefault();
    if (e.repeat) return;
    if (target.currentPhase === 'standing') {
      tap();
      target.confirm();
    }
    else if (target.currentPhase === 'hood') controls.space(true);
  };
  const keyup = (e: KeyboardEvent) => {
    if (e.code !== 'Space') return;
    if ((e.target as { tagName?: string } | null)?.tagName !== 'BUTTON') e.preventDefault();
    controls.space(false);
  };
  const lost = () => {
    looking = null;
    controls.blur();
  };
  const hidden = () => {
    if (document.hidden) lost();
  };

  const onCanvas = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, lostpointercapture: up };
  for (const [type, listener] of Object.entries(onCanvas)) canvas.addEventListener(type, listener as EventListener);
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', lost);
  document.addEventListener('visibilitychange', hidden);
  return () => {
    for (const [type, listener] of Object.entries(onCanvas)) canvas.removeEventListener(type, listener as EventListener);
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', lost);
    document.removeEventListener('visibilitychange', hidden);
  };
}
