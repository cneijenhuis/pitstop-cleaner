import './style.css';
import { FpsMeter } from './engine/fps.ts';
import { GameLoop } from './engine/loop.ts';
import { computeSize } from './engine/sizing.ts';
import { createScene } from './scene.ts';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const overlay = document.getElementById('overlay') as HTMLElement;
const game = createScene(canvas);
document.addEventListener('contextmenu', (e) => e.preventDefault());

function resize(): void {
  game.resize(computeSize(window));
}
resize();
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
window.visualViewport?.addEventListener('resize', resize);
new ResizeObserver(resize).observe(document.documentElement);

let fpsText: HTMLElement | null = null;
const fps = new FpsMeter();
if (new URLSearchParams(location.search).has('debug')) {
  fpsText = document.createElement('div');
  fpsText.className = 'fps';
  fpsText.textContent = '-- fps';
  overlay.append(fpsText);
}

const loop = new GameLoop({
  now: () => performance.now(),
  update: (dt) => game.update(dt),
  render: (alpha) => game.render(alpha),
});

let raf = 0;
function tick(t: number): void {
  raf = requestAnimationFrame(tick);
  loop.frame();
  const v = fpsText ? fps.frame(t) : null;
  if (fpsText && v !== null) fpsText.textContent = `${Math.round(v)} fps`;
}

function run(): void {
  if (document.hidden) {
    cancelAnimationFrame(raf);
    loop.stop();
    fps.reset();
  } else if (!loop.isRunning) {
    loop.start();
    raf = requestAnimationFrame(tick);
  }
}
document.addEventListener('visibilitychange', run);
run();
