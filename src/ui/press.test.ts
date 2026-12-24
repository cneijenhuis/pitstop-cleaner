import { describe, expect, it, vi } from 'vitest';
import { onPress } from './press.ts';

function setup() {
  const target = Object.assign(new EventTarget(), { getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 50 }) });
  const press = vi.fn();
  onPress(target, press);
  const send = (type: string, more: object = {}) => target.dispatchEvent(Object.assign(new Event(type), more));
  return { press, send };
}

const finger = { pointerType: 'touch', clientX: 10, clientY: 10 };
const mouse = { pointerType: 'mouse', clientX: 10, clientY: 10 };

describe('a button of the screens', () => {
  it('presses on a finger’s release, once', () => {
    const { press, send } = setup();
    send('pointerdown', finger);
    send('pointerup', finger);
    send('click', { detail: 1 });
    expect(press).toHaveBeenCalledOnce();
  });

  it('presses on a mouse click and on the keyboard', () => {
    const { press, send } = setup();
    send('pointerdown', mouse);
    send('pointerup', mouse);
    send('click', { detail: 1 });
    send('click', { detail: 0 });
    expect(press).toHaveBeenCalledTimes(2);
  });

  it('takes nothing that began elsewhere: the click that falls through from the screen before', () => {
    const { press, send } = setup();
    send('click', { detail: 1 });
    send('pointerup', finger);
    expect(press).not.toHaveBeenCalled();
  });

  it('is not pressed by a finger that leaves it or is taken away', () => {
    const { press, send } = setup();
    send('pointerdown', finger);
    send('pointerup', { ...finger, clientY: 80 });
    send('pointerdown', finger);
    send('pointercancel', finger);
    send('pointerup', finger);
    expect(press).not.toHaveBeenCalled();
  });
});
