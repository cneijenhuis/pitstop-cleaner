import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Controls } from '../tools/controls.ts';
import type { Phase } from './controller.ts';
import { createHud } from './hud.ts';

/** A button that only holds what the HUD sets and dispatches events. */
class FakeButton extends EventTarget {
  type = '';
  className = '';
  textContent = '';
  hidden = false;
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  setPointerCapture() {}
  getBoundingClientRect() {
    return { left: 300, right: 376, top: 8, bottom: 52 };
  }
  remove() {}
}

function setup(phase: Phase = 'hood') {
  const buttons: FakeButton[] = [];
  vi.stubGlobal('document', {
    createElement: () => {
      const b = new FakeButton();
      buttons.push(b);
      return b;
    },
  });
  const overlay = { append() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const target = {
    currentPhase: phase,
    tap: vi.fn(),
    hopOff: vi.fn(() => {
      target.currentPhase = 'jumping';
    }),
    confirm: vi.fn(),
    drag: vi.fn(),
  };
  const controls = new Controls();
  const onGlass = vi.fn(() => false);
  const hud = createHud(overlay as unknown as HTMLElement, controls, target, onGlass);
  const update = () => hud.update(390, 844, 90);
  update();
  const [bottle, cloth, hop] = buttons as [FakeButton, FakeButton, FakeButton];
  const fire = (to: FakeButton, type: string, props: object = {}) => {
    const e = new Event(type, { cancelable: true });
    const all = { pointerId: 7, pointerType: 'touch', clientX: 320, clientY: 20, button: 0, buttons: 0, detail: 1, ...props };
    for (const [key, value] of Object.entries(all)) Object.defineProperty(e, key, { value });
    to.dispatchEvent(e);
    return e;
  };
  return { bottle, cloth, hop, controls, target, fire, update, onGlass };
}

describe('hud', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('shows its buttons on the hood only', () => {
    for (const [phase, hidden] of [['standing', true], ['jumping', true], ['hood', false]] as const) {
      const s = setup(phase);
      expect([s.bottle.hidden, s.cloth.hidden, s.hop.hidden]).toEqual([hidden, hidden, hidden]);
    }
    const s = setup();
    s.target.currentPhase = 'standing';
    s.update();
    expect([s.bottle.hidden, s.cloth.hidden, s.hop.hidden]).toEqual([true, true, true]);
  });

  it('holds the bottle while a finger is on it, and lets go on its release', () => {
    const s = setup();
    s.fire(s.bottle, 'pointerdown');
    expect(s.controls.bottleHeld).toBe(true);
    s.fire(s.bottle, 'pointerup', { timeStamp: 100 });
    expect(s.controls.bottleHeld).toBe(false);
    s.fire(s.bottle, 'pointerdown');
    s.fire(s.bottle, 'pointercancel');
    expect(s.controls.bottleHeld).toBe(false);
  });

  it('lets a finger start its stroke on the cloth, and on the chosen bottle where it hides the glass', () => {
    const s = setup();
    const tap = (to: typeof s.cloth) => {
      s.fire(to, 'pointerdown');
      const { squirts } = s.controls.take();
      s.fire(to, 'pointerup');
      s.fire(to, 'lostpointercapture');
      return squirts;
    };
    const drag = (to: typeof s.cloth) => {
      s.fire(to, 'pointerdown');
      s.fire(to, 'pointermove', { clientX: 200 });
      const { action, at } = s.controls.take();
      s.fire(to, 'pointerup');
      s.controls.take();
      return [action, at?.x];
    };
    expect(drag(s.cloth)).toEqual(['wipe', 200]);
    expect(drag(s.bottle)[0]).toBeNull();
    s.controls.select('spray');
    s.onGlass.mockReturnValue(true);
    // A tap there pumps at once, at the touched point; a drag adds nothing.
    expect(tap(s.bottle)).toEqual([{ x: 320, y: 20 }]);
    expect(tap(s.bottle)).toHaveLength(1);
    expect(s.controls.bottleHeld).toBe(false);
    expect(drag(s.bottle)[0]).toBeNull();
  });

  it('lets the other thumb pump through the raised bottle while one holds it', () => {
    const s = setup();
    s.onGlass.mockReturnValue(true);
    s.fire(s.bottle, 'pointerdown', { pointerId: 1 });
    s.fire(s.bottle, 'pointerdown', { pointerId: 2 });
    expect(s.controls.take().squirts).toHaveLength(1);
  });

  it('selects without touching the glass when a finger only taps a hand', () => {
    const s = setup();
    s.onGlass.mockReturnValue(true);
    for (const hand of [s.bottle, s.cloth, s.cloth]) {
      s.fire(hand, 'pointerdown');
      s.fire(hand, 'pointerup');
      expect(s.controls.take()).toMatchObject({ moves: [], squirts: [] });
    }
    s.fire(s.cloth, 'pointerdown');
    expect(s.controls.take()).toMatchObject({ action: null });
    expect(s.controls.active).toBe('cloth');
  });

  it('tells which tool is in use through aria-pressed', () => {
    const s = setup();
    const pressed = () => [s.bottle.attributes['aria-pressed'], s.cloth.attributes['aria-pressed']];
    expect(pressed()).toEqual(['false', 'true']);
    s.fire(s.bottle, 'pointerdown');
    s.update();
    expect(pressed()).toEqual(['true', 'false']);
    s.fire(s.bottle, 'pointercancel');
    s.update();
    expect(pressed()).toEqual(['false', 'true']);
    s.controls.select('spray');
    s.update();
    expect(pressed()).toEqual(['true', 'false']);
    s.fire(s.cloth, 'click', { detail: 0 });
    s.update();
    expect(pressed()).toEqual(['false', 'true']);
  });

  it('hops off once, by a finger even without a click, by mouse or keyboard with one', () => {
    for (const events of [
      [['pointerup', {}]],
      [['pointerup', {}], ['click', {}]],
      [['pointerup', { pointerType: 'mouse' }], ['click', {}]],
      [['click', { detail: 0 }]],
    ] as [string, object][][]) {
      const s = setup();
      s.controls.press(1, { x: 1, y: 1 });
      for (const [type, props] of events) s.fire(s.hop, type, props);
      expect(s.target.hopOff).toHaveBeenCalledTimes(1);
      expect(s.controls.take().action).toBeNull();
    }
  });

  it('does not hop when the finger slid off the button, or with a mouse release alone', () => {
    const s = setup();
    s.fire(s.hop, 'pointerup', { clientX: 100 });
    s.fire(s.hop, 'pointerup', { pointerType: 'mouse' });
    expect(s.target.hopOff).not.toHaveBeenCalled();
  });

  it('keeps the focus off the buttons on a mouse press', () => {
    const s = setup();
    for (const b of [s.bottle, s.cloth, s.hop]) expect(s.fire(b, 'mousedown').defaultPrevented).toBe(true);
  });
});
