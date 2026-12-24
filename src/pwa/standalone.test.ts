import { describe, expect, it } from 'vitest';
import { fovFor } from '../camera/controller.ts';
import { toolButtons } from '../tools/hud-layout.ts';
import { canvasHeight, watchStandalone } from './standalone.ts';

const phone = { innerWidth: 393, innerHeight: 793, outerHeight: 852, screenWidth: 393, screenHeight: 852, standalone: true };

describe('the height in home-screen mode', () => {
  it('is that of the screen where the viewport is short, and stays so', () => {
    expect(canvasHeight(phone)).toBe(852);
    expect(canvasHeight({ ...phone, innerHeight: 852 })).toBe(852);
    expect(canvasHeight({ ...phone, innerWidth: 852, innerHeight: 393, outerHeight: 393 })).toBe(393);
  });

  it('is left alone in the browser and where the gap is no bar', () => {
    expect(canvasHeight({ ...phone, standalone: false })).toBeNull();
    expect(canvasHeight({ ...phone, innerHeight: 500 })).toBeNull();
  });
});

function phoneWindow(standalone = true) {
  const properties = new Map<string, string>();
  const classes = new Set<string>();
  const timers: (() => void)[] = [];
  const delays: number[] = [];
  const events = new EventTarget();
  const win = {
    innerWidth: 393,
    innerHeight: 852,
    outerHeight: 852,
    screen: { width: 393, height: 852 },
    navigator: { standalone },
    document: Object.assign(new EventTarget(), {
      documentElement: {
        style: { setProperty: (k: string, v: string) => void properties.set(k, v), removeProperty: (k: string) => void properties.delete(k) },
        classList: { toggle: (c: string, on: boolean) => void (on ? classes.add(c) : classes.delete(c)) },
      },
    }),
    setTimeout: (fn: () => void, ms: number) => void (timers.push(fn), delays.push(ms)),
    addEventListener: events.addEventListener.bind(events),
    visualViewport: new EventTarget(),
  };
  watchStandalone(win as unknown as Window);
  return { win, properties, classes, timers, delays, events };
}

describe('watching the height', () => {
  it('looks again later, without an event, and on events', () => {
    const { win, properties, classes, timers, delays, events } = phoneWindow();
    // The viewport shrinks some time after launch: it looks several times, for a few seconds.
    expect(delays.filter((ms) => ms > 0).length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...delays)).toBeGreaterThanOrEqual(2000);
    win.innerHeight = 500;
    timers.forEach((t) => t());
    expect([properties.get('--canvas-h'), classes.has('ios-home')]).toEqual([undefined, false]);
    win.innerHeight = 793;
    timers.at(-1)!();
    expect([properties.get('--canvas-h'), properties.get('--gap'), classes.has('ios-home')]).toEqual(['852px', '59px', true]);
    // Stretched, iOS may report the whole height: the strip is remembered.
    win.innerHeight = 852;
    events.dispatchEvent(new Event('resize'));
    expect(properties.get('--gap')).toBe('59px');
    win.innerHeight = 500;
    events.dispatchEvent(new Event('pageshow'));
    expect(properties.has('--canvas-h')).toBe(false);
  });

  it('does nothing outside iOS home-screen mode', () => {
    const { properties, classes, timers } = phoneWindow(false);
    timers.forEach((t) => t());
    expect([properties.size, classes.size]).toEqual([0, 0]);
  });

  it('leaves enough of both hands above the strip to tap', () => {
    for (const active of ['spray', 'cloth'] as const) {
      const hands = toolButtons(393, 852, fovFor(393 / 852), active);
      for (const hand of [hands.bottle, hands.cloth]) expect(852 - 59 - hand.top).toBeGreaterThanOrEqual(44);
    }
  });
});
