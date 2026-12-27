import { expect, it, vi } from 'vitest';

const game = vi.hoisted(() => ({ calm: undefined as boolean | undefined, mirrored: false, heard: {}, resize() {}, update() {}, render() {} }));
const sound = vi.hoisted(() => ({ mirrored: undefined as boolean | undefined, update() {} }));
vi.mock('./style.css', () => ({}));
vi.mock('./scene.ts', () => ({ createScene: () => game }));
vi.mock('./audio/sound.ts', () => ({ createSound: () => sound }));
vi.mock('./app/app.ts', () => ({ createApp: () => ({ attach() {}, follow() {} }) }));
vi.mock('./pwa/standalone.ts', () => ({ watchStandalone() {} }));
vi.mock('./pwa/zoom.ts', () => ({ watchZoom() {} }));

it('wires the game to the device: less motion when asked for, and the sides to the sound', async () => {
  let now = 0;
  let frame = (_: number) => {};
  vi.stubGlobal('performance', { now: () => now });
  const queries = new Map<string, EventTarget & { matches: boolean }>();
  const box = { getBoundingClientRect: () => ({ width: 390, height: 844 }) };
  vi.stubGlobal('document', Object.assign(new EventTarget(), { getElementById: () => box, hidden: false }));
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => ((frame = f), 0));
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
  for (const mirrored of [true, false]) {
    game.mirrored = mirrored;
    frame((now += 100));
    expect(sound.mirrored).toBe(mirrored);
  }
  vi.unstubAllGlobals();
});
