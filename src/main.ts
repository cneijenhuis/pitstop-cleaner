import './style.css';
import { FpsMeter } from './engine/fps.ts';
import { GameLoop } from './engine/loop.ts';
import { computeSize } from './engine/sizing.ts';
import { parseDirtParams } from './dirt/params.ts';
import { createSound } from './audio/sound.ts';
import { createScene } from './scene.ts';
import { trophyPictures } from './scene/trophy.ts';
import { parseStop } from './round/round.ts';
import { createApp } from './app/app.ts';
import { watchStandalone } from './pwa/standalone.ts';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const overlay = document.getElementById('overlay') as HTMLElement;
// A new windscreen for every stop, unless the address fixes it.
const dirt = () => parseDirtParams(location.search, Math.floor(Math.random() * 2 ** 32));
const sound = createSound();
const app = createApp({
  overlay,
  sound,
  seed: () => dirt().seed,
  search: location.search,
  input: matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse',
  pictures: trophyPictures,
});
const game = createScene(canvas, dirt(), overlay, {
  stop: parseStop(location.search),
  nextSeed: () => dirt().seed,
  best: app.best,
  menu: app.menu,
  race: app.race,
  // `?mirror` swaps the sides of any track, for checks in the development server; no built game knows it.
  mirror: import.meta.env.DEV && new URLSearchParams(location.search).has('mirror'),
});
app.attach(game);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
game.calm = motion.matches;
motion.addEventListener('change', () => (game.calm = motion.matches));
watchStandalone();
document.addEventListener('contextmenu', (e) => e.preventDefault());

const box = document.getElementById('app') as HTMLElement;

// Size the drawing buffer from the element the canvas actually fills, not from the window: in iOS
// home-screen mode the reported viewport can differ from the painted area, which would stretch the image.
function resize(): void {
  const r = box.getBoundingClientRect();
  game.resize(computeSize({ innerWidth: r.width, innerHeight: r.height, devicePixelRatio }));
}
resize();
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
window.visualViewport?.addEventListener('resize', resize);
new ResizeObserver(resize).observe(box);

let fpsText: HTMLElement | null = null;
const fps = new FpsMeter();
if (new URLSearchParams(location.search).has('debug')) {
  // For browser checks: the dirt and what the tools do.
  Object.assign(window, { pitstop: game });
  fpsText = document.createElement('div');
  fpsText.className = 'fps';
  fpsText.textContent = '-- fps';
  overlay.append(fpsText);
}

const loop = new GameLoop({
  now: () => performance.now(),
  update: (dt) => {
    if (app.frozen) return;
    game.update(dt);
    const heard = game.heard;
    sound.mirrored = game.mirrored;
    sound.update(dt, heard.tools, heard.moment, heard.yaw, heard.ear, heard.level);
    app.follow(dt);
  },
  // A paused picture stands still.
  render: (alpha) => game.render(app.frozen ? 1 : alpha),
});

// What a class needs besides the code comes when the game already runs, so that nobody waits for it at the start.
setTimeout(() => void game.fetchClass(), 1500);

let raf = 0;
function tick(t: number): void {
  raf = requestAnimationFrame(tick);
  loop.frame();
  const v = fpsText ? fps.frame(t) : null;
  if (fpsText && v !== null) {
    const { calls, triangles } = game.stats();
    fpsText.textContent = `${Math.round(v)} fps · ${calls} calls · ${Math.round(triangles / 1000)}k tris\nsound ${sound.state}`;
  }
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
