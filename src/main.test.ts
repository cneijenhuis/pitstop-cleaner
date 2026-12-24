import { expect, it, vi } from 'vitest';

const game = vi.hoisted(() => ({ calm: undefined as boolean | undefined, resize() {}, update() {}, render() {} }));
vi.mock('./style.css', () => ({}));
vi.mock('./scene.ts', () => ({ createScene: () => game }));
vi.mock('./audio/sound.ts', () => ({ createSound: () => ({ update() {} }) }));
vi.mock('./app/app.ts', () => ({ createApp: () => ({ attach() {}, follow() {} }) }));
vi.mock('./pwa/standalone.ts', () => ({ watchStandalone() {} }));

it('tells the game whether the device asks for less motion, from the start and when that changes', async () => {
  const queries = new Map<string, EventTarget & { matches: boolean }>();
  const box = { getBoundingClientRect: () => ({ width: 390, height: 844 }) };
  vi.stubGlobal('document', Object.assign(new EventTarget(), { getElementById: () => box, hidden: false }));
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('ResizeObserver', class { observe() {} });
  vi.stubGlobal('matchMedia', (q: string) => {
    if (!queries.has(q)) queries.set(q, Object.assign(new EventTarget(), { matches: q.includes('reduce') }));
    return queries.get(q);
  });
  await import('./main.ts');
  expect(game.calm).toBe(true);
  const motion = queries.get('(prefers-reduced-motion: reduce)')!;
  motion.matches = false;
  motion.dispatchEvent(new Event('change'));
  expect(game.calm).toBe(false);
  vi.unstubAllGlobals();
});
