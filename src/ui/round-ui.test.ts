import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_GUARD, Round } from '../round/round.ts';
import { createRoundUi } from './round-ui.ts';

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
}

describe('the round on screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the hint and the gauge in turn, then the card, whose button takes a finger on its release', () => {
    vi.stubGlobal('document', { createElement: () => new Fake() });
    const overlay = new Fake();
    const round = new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => ({ coverage: 0.5, quality: 0.9 }));
    const onNext = vi.fn();
    const ui = createRoundUi(overlay as unknown as HTMLElement, round, onNext);
    const [hint, gauge, card] = overlay.children as [Fake, Fake, Fake];
    const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) round.step(1 / 60);
      ui.update();
    };
    run(0);
    expect([hint.textContent, gauge.hidden, card.hidden]).toEqual(['Tap to start', true, true]);
    round.start();
    run(4);
    expect([hint.textContent, gauge.hidden, card.hidden]).toEqual(['Tap to jump on', false, true]);
    run(10 + 3);
    expect([gauge.hidden, card.hidden]).toEqual([true, false]);
    const [list, next] = card.children as [Fake, Fake];
    expect(list.children.map((c) => c.textContent)).toContain('50%');
    expect(next.attributes['aria-disabled']).toBe('true');
    run(CARD_GUARD + 0.05);
    expect(next.attributes['aria-disabled']).toBe('false');
    const release = (pointerType: string, clientX: number) =>
      next.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType, clientX, clientY: 10 }));
    release('mouse', 10);
    release('touch', 300);
    expect(onNext).not.toHaveBeenCalled();
    release('touch', 10);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('says so when the player jumps too early', () => {
    vi.stubGlobal('document', { createElement: () => new Fake() });
    const overlay = new Fake();
    const round = new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => ({ coverage: 0, quality: 1 }));
    const ui = createRoundUi(overlay as unknown as HTMLElement, round, () => {});
    const hint = overlay.children[0]!;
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
    vi.stubGlobal('document', { createElement: () => new Fake() });
    const overlay = new Fake();
    const ui = createRoundUi(overlay as unknown as HTMLElement, new Round({ stop: 10, dirtiness: 0.6, seed: 1 }, () => ({ coverage: 0, quality: 1 })), () => {});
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
