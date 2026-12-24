/*
 * Buttons of the screens. A finger or pen presses on its release, since no click comes while another finger
 * is down. A press counts only if it began on the same element, so that the click that follows a release
 * cannot fall through to the screen that has just come up.
 */
export function onPress(target: EventTarget & { getBoundingClientRect(): { left: number; top: number; right: number; bottom: number } }, press: () => void): void {
  let down = false;
  target.addEventListener('pointerdown', () => {
    down = true;
  });
  target.addEventListener('pointercancel', () => {
    down = false;
  });
  target.addEventListener('pointerup', (event) => {
    const e = event as PointerEvent;
    if (e.pointerType === 'mouse' || !down) return;
    down = false;
    const r = target.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) press();
  });
  target.addEventListener('click', (event) => {
    // A click without a pointer comes from a keyboard or assistive technology.
    if (!down && (event as MouseEvent).detail !== 0) return;
    down = false;
    press();
  });
}

/** An element of the screens, appended to `parent`. */
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  if (text) e.textContent = text;
  parent.append(e);
  return e;
}

export function button(className: string, parent: HTMLElement, text: string, press: () => void): HTMLButtonElement {
  const b = element('button', className, parent, text);
  b.type = 'button';
  onPress(b, press);
  return b;
}
