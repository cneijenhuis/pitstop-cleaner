import { describe, expect, it } from 'vitest';
import { Controls } from './controls.ts';

const a = { x: 100, y: 100 };
const b = { x: 140, y: 100 };

/** One finger pressing and dragging on the glass; returns what the tools get. */
function drag(controls: Controls, id = 1) {
  controls.press(id, a);
  controls.move(id, b);
  const got = controls.take();
  controls.lift(id);
  return got;
}

describe('one finger', () => {
  it('uses the cloth at first, at once, and drags it along', () => {
    const c = new Controls();
    c.press(1, a);
    expect(c.take()).toEqual({ action: 'wipe', at: a, moves: [[a, a]] });
    c.move(1, b);
    expect(c.take()).toEqual({ action: 'wipe', at: b, moves: [[a, b]] });
    expect(c.take().moves).toEqual([]);
    c.lift(1);
    expect(c.take()).toEqual({ action: null, at: null, moves: [] });
  });

  it('keeps the last piece of a stroke that ends before the next step', () => {
    const c = new Controls();
    c.press(1, a);
    c.move(1, b);
    c.lift(1);
    expect(c.take()).toEqual({ action: 'wipe', at: null, moves: [[a, a], [a, b]] });
  });

  it('sprays after a tap on the bottle, until the cloth is tapped', () => {
    const c = new Controls();
    c.holdBottle(5, 0);
    c.lift(5, 100);
    expect(c.active).toBe('spray');
    expect(drag(c).action).toBe('spray');
    expect(drag(c).action).toBe('spray');
    c.select('cloth');
    expect(drag(c).action).toBe('wipe');
  });

  it('ignores a second finger on the glass', () => {
    const c = new Controls();
    c.press(1, a);
    c.press(2, b);
    c.move(2, a);
    // Only the first finger's dab.
    expect(c.take()).toEqual({ action: 'wipe', at: a, moves: [[a, a]] });
    c.lift(2);
    expect(c.take().action).toBe('wipe');
  });
});

describe('dab', () => {
  it('cleans where a press does not move, once', () => {
    const c = new Controls();
    c.press(1, a);
    expect(c.take().moves).toEqual([[a, a]]);
    // Resting adds nothing, nor does a report of the same place.
    c.move(1, a);
    expect(c.take().moves).toEqual([]);
  });

  it('counts a tap that starts and ends between two steps, of a finger or the mouse', () => {
    const c = new Controls();
    c.press(1, a);
    c.lift(1, 5);
    expect(c.take()).toEqual({ action: 'wipe', at: null, moves: [[a, a]] });
    c.mouse(b, 1);
    c.mouse(b, 0);
    expect(c.take()).toEqual({ action: 'wipe', at: null, moves: [[b, b]] });
  });

  it('gives nothing for a cancelled press, the spray or Space', () => {
    const c = new Controls();
    c.press(1, a);
    c.lift(1, 5, true);
    expect(c.take()).toEqual({ action: null, at: null, moves: [] });
    c.mouse(a, 2);
    expect(c.take().moves).toEqual([]);
    c.mouse(a, 0);
    c.space(true);
    expect(c.take().moves).toEqual([]);
  });
});

describe('two thumbs', () => {
  it('sprays while the bottle is held and wipes again afterwards', () => {
    const c = new Controls();
    c.holdBottle(5, 0);
    expect(c.bottleHeld).toBe(true);
    expect(drag(c).action).toBe('spray');
    // Released soon after: still not a tap, since it was used.
    c.lift(5, 200);
    expect(c.active).toBe('cloth');
    expect(drag(c).action).toBe('wipe');
  });

  it('switches a running drag when the bottle is taken', () => {
    const c = new Controls();
    c.press(1, a);
    c.move(1, b);
    expect(c.take().action).toBe('wipe');
    c.holdBottle(5, 0);
    c.move(1, a);
    expect(c.take()).toEqual({ action: 'spray', at: a, moves: [[b, a]] });
  });

  it('a long hold without use, or a cancel, selects nothing', () => {
    const c = new Controls();
    c.holdBottle(5, 0);
    c.lift(5, 900);
    c.holdBottle(6, 0);
    c.lift(6, 100, true);
    expect(c.active).toBe('cloth');
  });
});

describe('mouse and keyboard', () => {
  it('wipes with the left button and sprays with the right, whatever the active tool', () => {
    const c = new Controls();
    c.select('spray');
    c.mouse(a, 1);
    c.mouse(b, 1);
    expect(c.take()).toEqual({ action: 'wipe', at: b, moves: [[a, a], [a, b]] });
    c.mouse(b, 0);
    c.select('cloth');
    c.mouse(b, 2);
    expect(c.take().action).toBe('spray');
  });

  it('sprays at the cursor while Space is held', () => {
    const c = new Controls();
    c.space(true);
    expect(c.take().action).toBeNull();
    c.mouse(a, 0);
    expect(c.take()).toEqual({ action: 'spray', at: a, moves: [] });
    c.space(false);
    expect(c.take().action).toBeNull();
  });

  it('uses whichever was pressed last, and falls back when that is released', () => {
    const c = new Controls();
    c.mouse(a, 1);
    c.mouse(a, 3);
    expect(c.take().action).toBe('spray');
    c.mouse(a, 1);
    expect(c.take().action).toBe('wipe');
    c.space(true);
    expect(c.take().action).toBe('spray');
    c.mouse(a, 0);
    c.mouse(a, 1);
    expect(c.take().action).toBe('wipe');
  });
});

describe('nothing stays stuck', () => {
  const everything = () => {
    const c = new Controls();
    c.mouse(a, 1);
    c.space(true);
    c.holdBottle(5, 0);
    c.press(1, a);
    return c;
  };

  it('release forgets fingers, buttons and keys, and only new presses count', () => {
    const c = everything();
    c.release();
    expect(c.bottleHeld).toBe(false);
    expect(c.take()).toEqual({ action: null, at: null, moves: [] });
    // The finger and the mouse button are still down and move: nothing happens.
    c.move(1, b);
    c.mouse(b, 1);
    c.lift(5, 10);
    expect(c.take()).toEqual({ action: null, at: null, moves: [] });
    expect(c.active).toBe('cloth');
    c.mouse(b, 0);
    c.mouse(b, 1);
    expect(c.take().action).toBe('wipe');
  });

  it('after losing focus, a button pressed anew works although its release was never seen', () => {
    const c = everything();
    c.blur();
    expect(c.take().action).toBeNull();
    c.mouse(a, 1);
    expect(c.take().action).toBe('wipe');
  });

  it('a cancelled pointer ends its stroke', () => {
    const c = new Controls();
    c.press(1, a);
    c.lift(1, 10, true);
    expect(c.take().action).toBeNull();
    c.press(2, b);
    expect(c.take().action).toBe('wipe');
  });
});
