import { PressTracker } from './pointer.ts';

export interface InputTarget {
  toggle(): void;
  drag(dx: number, dy: number, screenWidth: number): void;
}

/**
 * Pointer and keyboard input: drag turns the view (the controller ignores it on the hood), a tap or
 * click without dragging, or the Space key, toggles the pose. Returns a function that removes it.
 */
export function attachInput(canvas: HTMLElement, target: InputTarget): () => void {
  const tracker = new PressTracker();
  let active: number | null = null;

  const down = (e: PointerEvent) => {
    if (active !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    active = e.pointerId;
    tracker.begin(e.clientX, e.clientY, e.timeStamp);
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    const d = tracker.move(e.clientX, e.clientY);
    if (d) target.drag(d.dx, d.dy, canvas.clientWidth);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    active = null;
    if (e.type === 'pointerup' && tracker.end(e.timeStamp) === 'tap') target.toggle();
  };
  const key = (e: KeyboardEvent) => {
    if (e.code !== 'Space') return;
    e.preventDefault();
    if (!e.repeat) target.toggle();
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  window.addEventListener('keydown', key);
  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    window.removeEventListener('keydown', key);
  };
}
