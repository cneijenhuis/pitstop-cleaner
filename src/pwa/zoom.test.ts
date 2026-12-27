import { describe, expect, it } from 'vitest';
import { fitted, watchZoom } from './zoom.ts';

const usual = { scale: 1, width: 393, height: 660, pageLeft: 0, pageTop: 0 };

describe('a page enlarged by accident', () => {
  it('has the game fitted into what is seen, and left alone otherwise', () => {
    expect([fitted(null), fitted(usual), fitted({ ...usual, scale: 1.004 })]).toEqual([null, null, null]);
    expect(fitted({ scale: 1.11, width: 354, height: 595, pageLeft: 12, pageTop: 3 })).toEqual({ left: 12, top: 3, width: 354, height: 595 });
  });

  it('follows the zoom there and back, and refuses two fingers but not one', () => {
    const seen = Object.assign(new EventTarget(), usual);
    const document = new EventTarget();
    const win = Object.assign(new EventTarget(), { document, visualViewport: seen });
    const box = { style: {} as Record<string, string> };
    watchZoom(box as unknown as HTMLElement, win as unknown as Window);
    Object.assign(seen, { scale: 1.11, width: 354, height: 595, pageLeft: 12 });
    seen.dispatchEvent(new Event('resize'));
    expect(box.style).toEqual({ left: '12px', top: '0px', right: 'auto', width: '354px', height: '595px' });
    Object.assign(seen, usual);
    seen.dispatchEvent(new Event('resize'));
    expect(box.style).toEqual({ left: '', top: '', right: '', width: '', height: '' });

    const refused = (type: string, fingers = 0) => {
      const e = Object.assign(new Event(type, { cancelable: true }), { touches: { length: fingers } });
      document.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect([refused('gesturestart'), refused('gesturechange'), refused('touchmove', 2), refused('touchmove', 1)]).toEqual([true, true, true, false]);
  });
});
