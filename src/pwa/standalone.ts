/*
 * iOS in home-screen mode reports a layout viewport shorter than the screen (793 of 852 points on an iPhone
 * 15 Pro): fixed layers stop at the short edge, while the page itself paints the whole screen. There the root
 * element, and with it the game, is made as tall as the screen. Learned in Sudoku Vibes.
 */
export interface CanvasEnv {
  innerWidth: number;
  innerHeight: number;
  outerHeight: number;
  screenWidth: number;
  screenHeight: number;
  standalone: boolean;
}

/** The height the root element should have, or null to keep that of the viewport. */
export function canvasHeight(env: CanvasEnv): number | null {
  if (!env.standalone) return null;
  // iOS gives the screen's sides as if upright.
  const landscape = env.innerWidth > env.innerHeight;
  const long = Math.max(env.screenWidth, env.screenHeight);
  const short = Math.min(env.screenWidth, env.screenHeight);
  const target = Math.max(env.outerHeight, landscape ? short : long);
  // `>= 0`, not `> 0`: once the root is that tall, iOS may report the full height as the viewport; both
  // states must decide the same or the height flips back and forth.
  const extra = target - env.innerHeight;
  return extra >= 0 && extra <= 120 ? target : null;
}

/**
 * Keeps `--canvas-h` right: the viewport shrinks some time after launch, without saying so. What the screen
 * has below the viewport may not receive taps: `ios-home` on the root and `--gap` keep the controls above it
 * (see style.css). Once the root is stretched the gap may no longer show, so the largest seen is kept.
 */
export function watchStandalone(win: Window = window): void {
  const root = win.document.documentElement;
  const gap = { portrait: 0, landscape: 0 };
  const sync = () => {
    const height = canvasHeight({
      innerWidth: win.innerWidth,
      innerHeight: win.innerHeight,
      outerHeight: win.outerHeight,
      screenWidth: win.screen.width,
      screenHeight: win.screen.height,
      // iOS only: elsewhere an installed game's viewport is short because of system bars.
      standalone: (win.navigator as { standalone?: boolean }).standalone === true,
    });
    root.classList.toggle('ios-home', height !== null);
    if (height === null) {
      root.style.removeProperty('--canvas-h');
      return;
    }
    const side = win.innerWidth > win.innerHeight ? 'landscape' : 'portrait';
    gap[side] = Math.max(gap[side], height - win.innerHeight);
    root.style.setProperty('--canvas-h', `${height}px`);
    root.style.setProperty('--gap', `${gap[side]}px`);
  };
  for (const ms of [0, 50, 150, 400, 1000, 2500]) win.setTimeout(sync, ms);
  for (const type of ['resize', 'orientationchange', 'pageshow', 'focus', 'load']) win.addEventListener(type, sync);
  win.document.addEventListener('visibilitychange', sync);
  win.addEventListener('pointerdown', sync, { passive: true });
  win.visualViewport?.addEventListener('resize', sync);
}
