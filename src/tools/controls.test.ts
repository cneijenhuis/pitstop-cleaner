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
    expect(c.take()).toMatchObject({ action: 'wipe', at: a, moves: [[a, a]] });
    c.move(1, b);
    expect(c.take()).toMatchObject({ action: 'wipe', at: b, moves: [[a, b]] });
    expect(c.take().moves).toEqual([]);
    c.lift(1);
    expect(c.take()).toMatchObject({ action: null, at: null, moves: [], squirts: [] });
  });

  it('keeps the last piece of a stroke that ends before the next step', () => {
    const c = new Controls();
    c.press(1, a);
    c.move(1, b);
    c.lift(1);
    expect(c.take()).toMatchObject({ action: 'wipe', at: null, moves: [[a, a], [a, b]] });
  });

  it('sprays once for each press after a tap on the bottle, until the cloth is tapped', () => {
    const c = new Controls();
    c.holdBottle(5);
    c.lift(5);
    expect(c.active).toBe('spray');
    expect(drag(c)).toMatchObject({ action: null, moves: [], squirts: [a] });
    expect(drag(c).squirts).toEqual([a]);
    c.select('cloth');
    expect(drag(c)).toMatchObject({ action: 'wipe', squirts: [] });
  });

  it('ignores a second finger on the glass', () => {
    const c = new Controls();
    c.press(1, a);
    c.press(2, b);
    c.move(2, a);
    // Only the first finger's dab.
    expect(c.take()).toMatchObject({ action: 'wipe', at: a, moves: [[a, a]] });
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
    c.lift(1);
    expect(c.take()).toMatchObject({ action: 'wipe', at: null, moves: [[a, a]] });
    c.mouse(b, 1);
    c.mouse(b, 0);
    expect(c.take()).toMatchObject({ action: 'wipe', at: null, moves: [[b, b]] });
  });

  it('gives nothing for a cancelled press', () => {
    const c = new Controls();
    c.press(1, a);
    c.lift(1, true);
    expect(c.take()).toMatchObject({ action: null, moves: [] });
    c.select('spray');
    c.press(1, a);
    c.lift(1, true);
    expect(c.take().squirts).toEqual([]);
  });
});

describe('pump', () => {
  const spray = () => {
    const c = new Controls();
    c.select('spray');
    return c;
  };

  it('counts a press that starts and ends between two steps, also when capture is lost after it', () => {
    const c = spray();
    c.press(1, a);
    c.lift(1);
    c.lift(1, true);
    c.press(2, b);
    c.lift(2);
    expect(c.take().squirts).toEqual([a, b]);
    expect(c.take().squirts).toEqual([]);
  });

  it('adds nothing while held or dragged, and keeps the point of the press', () => {
    const c = spray();
    c.press(1, a);
    c.move(1, b);
    expect(c.take()).toMatchObject({ action: null, moves: [], squirts: [a] });
    c.move(1, a);
    expect(c.take().squirts).toEqual([]);
  });

  it('counts every new finger, also with others still down', () => {
    const c = spray();
    c.press(1, a);
    c.press(2, b);
    c.take();
    c.press(3, a);
    expect(c.take().squirts).toEqual([a]);
  });
});

describe('two thumbs', () => {
  it('sprays each tap while the bottle is held and wipes again afterwards', () => {
    const c = new Controls();
    c.holdBottle(5);
    expect(c.bottleHeld).toBe(true);
    expect(drag(c).squirts).toEqual([a]);
    expect(drag(c, 2).squirts).toEqual([a]);
    // Used while held: no selection.
    c.lift(5);
    expect(c.active).toBe('cloth');
    expect(drag(c).action).toBe('wipe');
  });

  it('stops a finger that was wiping when the bottle is taken, until a new tap', () => {
    const c = new Controls();
    c.press(1, a);
    c.move(1, b);
    expect(c.take().action).toBe('wipe');
    c.holdBottle(5);
    c.move(1, a);
    expect(c.take()).toMatchObject({ action: null, moves: [], squirts: [] });
    c.press(2, b);
    expect(c.take().squirts).toEqual([b]);
    // The first finger stays without a tool after the bottle too.
    c.lift(5);
    c.move(1, b);
    expect(c.take().action).toBeNull();
  });

  it('selects the spray after a press without use, but not after a cancelled one', () => {
    const c = new Controls();
    c.holdBottle(6);
    c.lift(6, true);
    expect(c.active).toBe('cloth');
    c.holdBottle(5);
    c.lift(5);
    expect(c.active).toBe('spray');
  });
});

describe('mouse and keyboard', () => {
  it('wipes with the left button and pumps once for each right click, whatever the active tool', () => {
    const c = new Controls();
    c.select('spray');
    c.mouse(a, 1);
    c.mouse(b, 1);
    expect(c.take()).toMatchObject({ action: 'wipe', at: b, moves: [[a, a], [a, b]], squirts: [] });
    c.mouse(b, 0);
    c.select('cloth');
    c.mouse(b, 2);
    expect(c.take()).toMatchObject({ action: null, squirts: [b] });
    c.mouse(a, 2);
    expect(c.take().squirts).toEqual([]);
    c.mouse(a, 0);
    c.mouse(a, 2);
    c.mouse(a, 0);
    expect(c.take().squirts).toEqual([a]);
  });

  it('goes on wiping with the left button held through a right click', () => {
    const c = new Controls();
    c.mouse(a, 1);
    c.take();
    c.mouse(a, 3);
    c.mouse(b, 3);
    expect(c.take()).toMatchObject({ action: 'wipe', moves: [[a, b]], squirts: [a] });
    c.mouse(b, 1);
    expect(c.take().action).toBe('wipe');
  });

  it('pumps once for each press of Space, at the cursor', () => {
    const c = new Controls();
    c.space(true);
    c.space(false);
    expect(c.take().squirts).toEqual([]);
    c.mouse(a, 0);
    c.space(true);
    c.space(true);
    expect(c.take()).toMatchObject({ action: null, squirts: [a] });
    expect(c.take().squirts).toEqual([]);
    c.space(false);
    c.mouse(b, 0);
    c.space(true);
    expect(c.take().squirts).toEqual([b]);
  });
});

describe('nothing stays stuck', () => {
  const everything = () => {
    const c = new Controls();
    c.mouse(a, 1);
    c.space(true);
    c.holdBottle(5);
    c.press(1, a);
    return c;
  };

  it('release forgets fingers, buttons, keys and squirts, says so once, and only new presses count', () => {
    const c = everything();
    c.release();
    expect(c.take().reset).toBe(true);
    expect(c.take().reset).toBe(false);
    expect(c.bottleHeld).toBe(false);
    expect(c.take()).toMatchObject({ action: null, at: null, moves: [], squirts: [] });
    // The finger and the mouse button are still down and move: nothing happens.
    c.move(1, b);
    c.mouse(b, 1);
    c.lift(5);
    expect(c.take()).toMatchObject({ action: null, at: null, moves: [], squirts: [] });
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
    c.lift(1, true);
    expect(c.take().action).toBeNull();
    c.press(2, b);
    expect(c.take().action).toBe('wipe');
  });
});
