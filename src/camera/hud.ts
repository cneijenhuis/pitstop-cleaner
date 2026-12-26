import type { Controls, Tool } from '../tools/controls.ts';
import { carShape } from '../cars/current.ts';
import { HOP_OFF, toolButtons } from '../tools/hud-layout.ts';
import type { InputTarget } from './input.ts';
import { TAP_MAX_DISTANCE } from './pointer.ts';
import type { ScreenPoint } from '../tools/glass-hit.ts';

/**
 * The buttons over the canvas on the hood: the two hands (transparent; the active hand is held higher) and
 * hop off. `onGlass` says whether a canvas point is on the windscreen, where the mouse keeps working the
 * glass even over a hand.
 */
export function createHud(
  overlay: HTMLElement,
  controls: Controls,
  target: InputTarget,
  onGlass: (at: ScreenPoint) => boolean,
) {
  const button = (className: string, label: string, text = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.setAttribute('aria-label', label);
    b.textContent = text;
    b.hidden = true;
    // A mouse click must not leave the focus here: Space sprays.
    b.addEventListener('mousedown', (e) => e.preventDefault());
    overlay.append(b);
    return b;
  };
  const bottle = button('tool', 'Spray bottle');
  const cloth = button('tool', 'Cloth');
  const hop = button('hop-off', 'Hop off the car', 'Hop off');
  hop.style.width = `${HOP_OFF.width}px`;
  hop.style.height = `${HOP_OFF.height}px`;
  hop.style.top = `calc(env(safe-area-inset-top) + ${HOP_OFF.margin}px)`;
  hop.style.right = `calc(env(safe-area-inset-right) + ${HOP_OFF.margin}px)`;
  // A finger or pen hops off on its release, since no click comes while another finger is down; keyboard and
  // mouse click. The phase check keeps a tap that reports both from counting twice.
  const hopOff = () => {
    if (target.currentPhase !== 'hood') return;
    controls.release();
    target.hopOff();
  };
  hop.addEventListener('click', hopOff);
  hop.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    const r = hop.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) hopOff();
  });

  const point = (e: PointerEvent): ScreenPoint => {
    // The overlay covers the same area as the canvas.
    const r = overlay.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  for (const [element, tool] of [[bottle, 'spray'], [cloth, 'cloth']] as [HTMLButtonElement, Tool][]) {
    /** A click without a pointer press comes from a keyboard or assistive technology. */
    let pressed = false;
    /** The mouse pointer that went through to the glass. */
    let through: number | null = null;
    /** A finger on the hand that becomes a stroke once it moves. */
    let waiting: { id: number; at: ScreenPoint } | null = null;
    element.addEventListener('pointerdown', (e) => {
      pressed = true;
      element.setPointerCapture(e.pointerId);
      if (e.pointerType === 'mouse' && onGlass(point(e))) {
        through = e.pointerId;
        controls.mouse(point(e), e.buttons);
      } else if (e.pointerType === 'mouse') {
        if (e.button === 0) controls.select(tool);
      } else if (tool === 'spray') {
        // With the spray in use or the bottle held, the raised bottle must not shield the glass it hides: a tap
        // there pumps.
        if ((controls.active === 'spray' || controls.bottleHeld) && onGlass(point(e))) controls.press(e.pointerId, point(e));
        else controls.holdBottle(e.pointerId);
      } else {
        // A finger may start its stroke on the hand: the raised hand hides a corner of the glass, and one can
        // take the cloth and drag it there. Not before it moves: a tap that only selects must leave no mark.
        controls.select(tool);
        waiting = { id: e.pointerId, at: point(e) };
      }
    });
    element.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') controls.mouse(point(e), through === e.pointerId ? e.buttons : 0);
      else {
        const at = point(e);
        if (waiting?.id === e.pointerId && Math.hypot(at.x - waiting.at.x, at.y - waiting.at.y) >= TAP_MAX_DISTANCE) {
          controls.press(e.pointerId, waiting.at);
          waiting = null;
        }
        if (waiting?.id !== e.pointerId) controls.move(e.pointerId, at);
      }
    });
    const up = (e: PointerEvent) => {
      if (waiting?.id === e.pointerId) waiting = null;
      if (through === e.pointerId) {
        through = null;
        controls.mouse(point(e), e.type === 'pointerup' ? e.buttons : 0);
      } else if (e.pointerType !== 'mouse') controls.lift(e.pointerId, e.type !== 'pointerup');
    };
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('lostpointercapture', up);
    element.addEventListener('click', (e) => {
      if (!pressed || e.detail === 0) controls.select(tool);
      pressed = false;
    });
  }

  let shown = '';
  let size = '';
  return {
    /** Call once per frame; the DOM is only written when something changed. */
    update(width: number, height: number, fovY: number): void {
      const onHood = target.currentPhase === 'hood';
      const tool: Tool = controls.bottleHeld ? 'spray' : controls.active;
      const state = `${onHood} ${tool}`;
      if (state !== shown) {
        shown = state;
        bottle.hidden = cloth.hidden = hop.hidden = !onHood;
        bottle.setAttribute('aria-pressed', String(tool === 'spray'));
        cloth.setAttribute('aria-pressed', String(tool === 'cloth'));
      }
      const next = `${width} ${height} ${fovY} ${tool} ${carShape().id}`;
      if (next !== size) {
        size = next;
        const rects = toolButtons(width, height, fovY, tool);
        for (const [element, r] of [[bottle, rects.bottle], [cloth, rects.cloth]] as const) {
          Object.assign(element.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
        }
      }
    },
    dispose(): void {
      for (const element of [bottle, cloth, hop]) element.remove();
    },
  };
}
