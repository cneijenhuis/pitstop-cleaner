import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_GUARD, Round } from '../round/round.ts';
import { radioLine } from '../score/radio.ts';
import { score } from '../score/score.ts';
import { PICTURE_H, PICTURE_W, glassPixels } from './glass-picture.ts';
import { createRoundUi, resultParts } from './round-ui.ts';
import type { Results } from './round-ui.ts';

/** Just enough of a DOM element for the round's display. */
class Fake extends EventTarget {
  className = '';
  textContent = '';
  type = '';
  hidden = false;
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  children: Fake[] = [];
  private inner = new Map<string, Fake>();
  set innerHTML(_: string) {}
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  append(child: Fake) {
    this.children.push(child);
  }
  replaceChildren() {
    this.children = [];
  }
  querySelector(selector: string) {
    if (!this.inner.has(selector)) this.inner.set(selector, new Fake());
    return this.inner.get(selector)!;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 100, bottom: 50 };
  }
  remove() {}
  width = 0;
  height = 0;
  /** Set by a test that watches what is drawn. */
  context: object | null = null;
  getContext() {
    return this.context;
  }
}

const cells = () => ({ dust: new Float32Array(176 * 106), bugs: new Float32Array(176 * 106), rubber: new Float32Array(176 * 106) });
const results = (): Results => ({ before: cells(), after: cells(), zone: { u: 0.5, v: 0.5, radiusU: 200, radiusV: 150, outline: [[0.2, 0.2], [0.8, 0.8]] }, next: vi.fn(), same: vi.fn(), menu: vi.fn(), best: vi.fn(() => false) });
const measured = { coverage: 0.5, quality: 0.9, zoneCoverage: 0.5, restCoverage: 0.5 };

/** The overlay with its display, and the parts of the results screen. */
function setup(round: Round) {
  vi.stubGlobal('document', { createElement: () => new Fake() });
  const overlay = new Fake();
  const actions = results();
  const ui = createRoundUi(overlay as unknown as HTMLElement, round, actions);
  const [hint, screen] = overlay.children as [Fake, Fake];
  const [panel] = screen.children as [Fake];
  const [head, radio, figure, list, buttons] = panel.children as [Fake, Fake, Fake, Fake, Fake];
  const [total] = head.children as [Fake];
  const [canvas, views] = figure.children as [Fake, Fake];
  const [before, after] = views.children as [Fake, Fake];
  const [same, next] = buttons.children as [Fake, Fake];
  return { overlay, ui, actions, hint, screen, total, radio, list, canvas, before, after, same, next };
}

const release = (to: Fake, pointerType: string, clientX = 10) => {
  to.dispatchEvent(new Event('pointerdown'));
  to.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType, clientX, clientY: 10 }));
};
/** As a keyboard clicks: without a pointer. */
const keyed = () => Object.assign(new Event('click'), { detail: 0 });

describe('the round on screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the hints, no time and nothing of the result, then the results', () => {
    const round = new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => measured);
    const { ui, actions, hint, screen, total, radio, list, same, next } = setup(round);
    const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) round.step(1 / 60);
      ui.update();
    };
    run(0);
    expect([hint.textContent, screen.hidden]).toEqual(['', true]);
    round.start();
    run(4);
    expect([hint.textContent, screen.hidden]).toEqual(['Tap to jump on', true]);
    expect([total.textContent, list.children.length]).toEqual(['', 0]);
    run(10 + 3);
    expect(screen.hidden).toBe(false);
    const points = score({ ...measured, overrun: 0 });
    expect(total.textContent).toBe(String(points.total));
    expect(radio.textContent).toBe(`“${radioLine(measured, points, round.settings.seed)}”`);
    expect(list.children.map((c) => c.textContent)).toContain('50%');
    expect([same, next].map((b) => b.attributes['aria-disabled'])).toEqual(['true', 'true']);
    run(CARD_GUARD + 0.05);
    expect([same, next].map((b) => b.attributes['aria-disabled'])).toEqual(['false', 'false']);
    release(next, 'mouse');
    release(next, 'touch', 300);
    expect(actions.next).not.toHaveBeenCalled();
    release(next, 'touch');
    expect(actions.next).toHaveBeenCalledTimes(1);
    expect(actions.same).not.toHaveBeenCalled();
    release(same, 'touch');
    expect(actions.same).toHaveBeenCalledTimes(1);
  });

  it('names the stop of a race, offers it no second time, and leads to its result after the last', () => {
    for (const last of [false, true]) {
      const round = new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => measured);
      const { ui, actions, total, same, next } = setup(round);
      actions.race = () => ({ title: 'Stop 5 of 5 \u00b7 12:30', last });
      round.start();
      for (let i = 0; i < 18 * 60; i++) round.step(1 / 60);
      ui.update();
      expect([same.hidden, next.textContent]).toEqual([true, last ? 'Result of the race' : 'Next stop']);
      expect(total.textContent).not.toBe('');
      vi.unstubAllGlobals();
    }
  });

  it('draws the glass once when the results open, and once per switch', () => {
    vi.stubGlobal('ImageData', class {
      constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
    });
    const round = new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => measured);
    const { ui, actions, canvas, before, after } = setup(round);
    // Dirt before and none after: the two pictures differ.
    actions.before.dust.fill(0.5);
    const drawn = () => (putImageData.mock.calls.at(-1)![0] as ImageData).data;
    const putImageData = vi.fn();
    const ignore = () => {};
    canvas.context = { putImageData, setLineDash: ignore, beginPath: ignore, ellipse: ignore, lineTo: ignore, closePath: ignore, stroke: ignore, strokeText: ignore, fillText: ignore };
    expect([canvas.width, canvas.height]).toEqual([PICTURE_W, PICTURE_H]);
    round.start();
    for (let i = 0; i < 18 * 60; i++) {
      round.step(1 / 60);
      ui.update();
    }
    expect(putImageData).toHaveBeenCalledTimes(1);
    expect(after.attributes['aria-pressed']).toBe('true');
    release(before, 'touch');
    before.dispatchEvent(new Event('click'));
    expect(putImageData).toHaveBeenCalledTimes(2);
    expect(drawn()).toEqual(glassPixels(actions.before));
    expect([before.attributes['aria-pressed'], canvas.attributes['aria-label']]).toEqual(['true', expect.stringContaining('before')]);
    after.dispatchEvent(keyed());
    expect(putImageData).toHaveBeenCalledTimes(3);
    expect(drawn()).toEqual(glassPixels(actions.after));
  });

  it('hides the results while the replay is watched, and a tap or a key brings them back', () => {
    const round = new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => measured);
    vi.stubGlobal('document', { createElement: () => new Fake() });
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    let full = false;
    const actions = { ...results(), watch: vi.fn(() => void (full = true)), watching: () => full, back: vi.fn(() => void (full = false)) };
    const overlay = new Fake();
    const ui = createRoundUi(overlay as unknown as HTMLElement, round, actions);
    const [, screen, watching] = overlay.children as [Fake, Fake, Fake];
    const [panel] = screen.children as [Fake];
    const buttons = panel.children[4]!;
    const watch = buttons.children[3]!;
    expect([watch.textContent, watch.hidden]).toEqual(['Watch replay', false]);
    round.start();
    for (let i = 0; i < 18 * 60; i++) round.step(1 / 60);
    ui.update();
    release(watch, 'touch');
    ui.update();
    expect([screen.hidden, watching.hidden]).toEqual([true, false]);
    release(watching, 'touch');
    ui.update();
    expect([screen.hidden, watching.hidden, actions.back.mock.calls.length]).toEqual([false, true, 1]);
    const escape = (repeat: boolean) => window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape', repeat }));
    escape(false);
    expect(actions.back).toHaveBeenCalledTimes(2);
    // Held down it counts once, and after the screens are gone not at all.
    escape(true);
    ui.dispose();
    escape(false);
    expect(actions.back).toHaveBeenCalledTimes(2);
    expect(actions.next).not.toHaveBeenCalled();
  });

  it('says so when the player jumps too early', () => {
    const round = new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => measured);
    const { ui, hint } = setup(round);
    const words: string[] = [];
    round.start();
    for (let i = 0; i < 300; i++) {
      if (i === 120) round.jump();
      round.step(1 / 60);
      ui.update();
      if (words[words.length - 1] !== hint.textContent) words.push(hint.textContent);
    }
    expect(words).toEqual(['', 'Too early!', '']);
  });

  it('covers the change to the next stop for a moment, except with reduced motion', () => {
    const { overlay, ui } = setup(new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => measured));
    const animate = vi.fn();
    Object.assign(overlay.children.find((c) => c.className === 'dark')!, { animate });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    ui.cover();
    expect(animate).not.toHaveBeenCalled();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    ui.cover();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]![0].at(-1)).toEqual({ opacity: 0 });
  });
});

describe('the parts of a result', () => {
  const parts = (coverage: number, quality: number, overrun: number) => {
    const record = { coverage, quality, overrun, zoneCoverage: coverage, restCoverage: coverage, stumbles: 0, hoodTime: 1 };
    return resultParts(record, score(record));
  };

  it('says what happened and what it gave or took', () => {
    expect(parts(0.96, 1, 1.2)).toEqual([
      ['Cleaned', '96%', '75'],
      ['Smeared', '0%', '0'],
      ['Overrun', '1.2 s', '−20'],
    ]);
    expect(parts(0.96, 1, 0)[2]).toEqual(['Overrun', 'none', '0']);
  });

  it('never shows 100% beside less than 100 points, nor a second begun as none', () => {
    expect(parts(0.997, 1, 0)[0]).toEqual(['Cleaned', '99%', '99']);
    expect(parts(0.999, 1, 0)[0]).toEqual(['Cleaned', '100%', '100']);
    expect(parts(1, 1, 1.02)[2]).toEqual(['Overrun', '1.1 s', '−20']);
    expect(parts(0.96, 0.997, 0)[1]).toEqual(['Smeared', '<1%', '−2']);
  });
});
