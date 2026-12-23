import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Controls } from '../tools/controls.ts';
import type { Phase } from './controller.ts';
import { attachInput } from './input.ts';

/** A canvas, window and document that only dispatch events. */
function setup(phase: Phase) {
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 400,
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  });
  const window = new EventTarget();
  const document = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', document);
  const target = { currentPhase: phase, tap: vi.fn(), hopOff: vi.fn(), confirm: vi.fn(), drag: vi.fn() };
  const controls = new Controls();
  const detach = attachInput(canvas as unknown as HTMLElement, target, controls);
  const fire = (to: EventTarget, type: string, props: object = {}) => {
    const e = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries(props)) Object.defineProperty(e, key, { value });
    to.dispatchEvent(e);
    return e;
  };
  const pointer = (type: string, x: number, pointerType = 'touch', buttons = 0, id = 1) =>
    fire(canvas, type, { pointerId: id, pointerType, button: 0, buttons, clientX: x, clientY: 100 });
  const key = (type: string, code: string) => fire(window, type, { code, repeat: false });
  return { target, controls, pointer, key, fire, window, document, detach };
}

describe('input', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('jumps on a tap or Space when standing, and turns on a drag', () => {
    const s = setup('standing');
    s.pointer('pointerdown', 100);
    s.pointer('pointerup', 100);
    s.key('keydown', 'Space');
    expect(s.target.tap).toHaveBeenCalledTimes(2);
    s.pointer('pointerdown', 100);
    s.pointer('pointermove', 130);
    s.pointer('pointermove', 160);
    s.pointer('pointerup', 160);
    expect(s.target.tap).toHaveBeenCalledTimes(2);
    expect(s.target.drag).toHaveBeenCalledWith(30, 0, 400);
    // E does nothing beside the car.
    s.key('keydown', 'KeyE');
    expect(s.target.tap).toHaveBeenCalledTimes(2);
  });

  it('lets the latest finger jump while another one rests, and marks a long press', () => {
    const s = setup('standing');
    s.pointer('pointerdown', 20, 'touch', 0, 1);
    s.pointer('pointerdown', 200, 'touch', 0, 2);
    s.pointer('pointerup', 200, 'touch', 0, 2);
    expect(s.target.tap).toHaveBeenLastCalledWith(false);
    s.pointer('pointerup', 20, 'touch', 0, 1);
    expect(s.target.tap).toHaveBeenCalledTimes(1);
    const down = s.pointer('pointerdown', 100);
    vi.spyOn(Event.prototype, 'timeStamp', 'get').mockReturnValue(down.timeStamp + 400);
    s.pointer('pointerup', 100);
    vi.restoreAllMocks();
    expect(s.target.tap).toHaveBeenLastCalledWith(true);
  });

  it('uses a tool, not a jump, for a tap or Space on the hood; E hops off', () => {
    const s = setup('hood');
    s.pointer('pointerdown', 100);
    expect(s.controls.take().action).toBe('wipe');
    s.pointer('pointerup', 100);
    s.pointer('pointerdown', 100, 'mouse', 1);
    s.pointer('pointerup', 100, 'mouse', 0);
    s.pointer('pointermove', 120, 'mouse', 0);
    s.key('keydown', 'Space');
    expect(s.controls.take().squirts).toHaveLength(1);
    s.fire(s.window, 'keydown', { code: 'Space', repeat: true });
    expect(s.controls.take().squirts).toEqual([]);
    s.key('keyup', 'Space');
    expect(s.controls.take().action).toBeNull();
    expect(s.target.tap).not.toHaveBeenCalled();
    s.key('keydown', 'KeyE');
    expect(s.target.hopOff).toHaveBeenCalledTimes(1);
  });

  it('confirms with Enter or Space where no tool is in use, never with a tap', () => {
    const s = setup('standing');
    s.pointer('pointerdown', 100);
    s.pointer('pointerup', 100);
    expect(s.target.confirm).not.toHaveBeenCalled();
    s.key('keydown', 'Enter');
    s.key('keydown', 'Space');
    expect(s.target.confirm).toHaveBeenCalledTimes(2);
    // A focused button takes the key itself, and a held key confirms nothing more.
    s.fire(s.window, 'keydown', { code: 'Enter', repeat: false, target: { tagName: 'BUTTON' } });
    s.fire(s.window, 'keydown', { code: 'Enter', repeat: true });
    s.target.currentPhase = 'hood';
    s.key('keydown', 'Space');
    expect(s.target.confirm).toHaveBeenCalledTimes(2);
  });

  it('leaves Space on a focused button to the button', () => {
    for (const phase of ['standing', 'hood'] as const) {
      const s = setup(phase);
      s.pointer('pointermove', 100, 'mouse');
      const button = { tagName: 'BUTTON' };
      const down = s.fire(s.window, 'keydown', { code: 'Space', repeat: false, target: button });
      const up = s.fire(s.window, 'keyup', { code: 'Space', target: button });
      expect([down.defaultPrevented, up.defaultPrevented]).toEqual([false, false]);
      expect(s.target.tap).not.toHaveBeenCalled();
      expect(s.controls.take().squirts).toEqual([]);
    }
  });

  it('keeps nothing held after a hop, blur, a hidden page or a cancel', () => {
    for (const end of ['KeyE', 'blur', 'hidden', 'pointercancel']) {
      const s = setup('hood');
      s.pointer('pointerdown', 100);
      if (end === 'KeyE') s.key('keydown', 'KeyE');
      else if (end === 'blur') s.fire(s.window, 'blur');
      else if (end === 'hidden') {
        s.document.hidden = true;
        s.fire(s.document, 'visibilitychange');
      } else s.pointer('pointercancel', 100);
      s.pointer('pointermove', 200);
      expect(s.controls.take(), end).toMatchObject({ action: null, at: null, moves: [], squirts: [] });
    }
  });

  it('gives no tool to a press made during a jump', () => {
    const s = setup('jumping');
    s.pointer('pointerdown', 100);
    s.target.currentPhase = 'hood';
    s.pointer('pointermove', 200);
    expect(s.controls.take().action).toBeNull();
  });
});
