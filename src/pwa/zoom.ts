/*
 * The page is not to be zoomed: Safari ignores `user-scalable=no`, and a pinch, a double tap or a turn of the phone
 * can leave it enlarged, with the right and lower edges out of the picture. So the gestures are refused, and if the
 * page is enlarged all the same, the game is fitted into the part that is seen.
 */
export interface Seen {
  scale: number;
  width: number;
  height: number;
  pageLeft: number;
  pageTop: number;
}
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where the game has to be so that all of it is seen, or null while the page is as large as it should be. */
export function fitted(seen: Seen | null | undefined): Box | null {
  // Smaller by less than this is rounding.
  if (!seen || !(seen.scale > 1.01)) return null;
  return { left: seen.pageLeft, top: seen.pageTop, width: seen.width, height: seen.height };
}

/** Refuses the gestures that enlarge the page, and keeps `box` in the part of it that is seen. */
export function watchZoom(box: HTMLElement, win: Window = window): void {
  const { document } = win;
  const seen = win.visualViewport;
  // Safari's own events for two fingers; not to be passive, or they cannot be refused.
  for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault());

  const fit = () => {
    const at = fitted(seen);
    const style = box.style;
    style.left = at ? `${at.left}px` : '';
    style.top = at ? `${at.top}px` : '';
    style.right = at ? 'auto' : '';
    style.width = at ? `${at.width}px` : '';
    style.height = at ? `${at.height}px` : '';
  };
  for (const type of ['resize', 'scroll']) seen?.addEventListener(type, fit);
  // Turned or come back: Safari does not always say that the scale is another one.
  for (const type of ['orientationchange', 'pageshow', 'pointerdown']) win.addEventListener(type, fit, { passive: true });
  fit();
}
