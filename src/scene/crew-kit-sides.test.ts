import { afterAll, expect, it, vi } from 'vitest';
import { createCrewSheet } from './crew-kit.ts';

/** A canvas that only notes, for every word written on it, whether it went down backwards. */
const words: { text: string; backwards: boolean }[] = [];
function canvas() {
  let sign = 1;
  const saved: number[] = [];
  const known: Record<string, unknown> = {
    save: () => saved.push(sign),
    restore: () => (sign = saved.pop() ?? 1),
    scale: (x: number) => (sign *= Math.sign(x)),
    setTransform: (a = 1) => (sign = Math.sign(a) || 1),
    resetTransform: () => (sign = 1),
    fillText: (text: string) => words.push({ text, backwards: sign < 0 }),
    measureText: () => ({ width: 10 }),
    getImageData: (_: number, __: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const ctx = new Proxy(known, { get: (t, name: string) => (name in t ? t[name] : () => {}), set: () => true });
  return { width: 0, height: 0, getContext: () => ctx };
}

vi.stubGlobal('document', { createElement: canvas });
afterAll(() => vi.unstubAllGlobals());

it('writes every word on suits and board backwards for a crew that is seen in a mirror', () => {
  const sheet = createCrewSheet();
  const usual = words.splice(0);
  expect(usual.length).toBeGreaterThan(4);
  expect(usual.filter((w) => w.backwards)).toEqual([]);
  sheet.turn(true);
  const left = words.splice(0);
  expect(left).toEqual(usual.map((w) => ({ ...w, backwards: true })));
  sheet.turn(false);
  expect(words).toEqual(usual);
});
