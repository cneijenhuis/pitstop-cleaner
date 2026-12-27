import { describe, expect, it } from 'vitest';
import { carShape } from '../cars/current.ts';
import { generate } from '../dirt/generate.ts';
import { coverage, quality } from '../dirt/measure.ts';
import { driverZone } from '../dirt/sight-zone.ts';
import { score } from '../score/score.ts';
import { glassCenter, glassOutline } from '../scene/windscreen.ts';
import { glassSegments, screenToGlass } from '../tools/glass-hit.ts';
import type { GlassPoint, ScreenPoint, ScreenView } from '../tools/glass-hit.ts';
import { BRISK_SPEED, PUMP_PERIOD, briskStop, goodStop } from '../tools/scripted-stop.ts';
import type { Pass } from '../tools/scripted-stop.ts';
import { Tools } from '../tools/tools.ts';
import { CameraController, fovFor } from './controller.ts';
import { project } from './framing.ts';
import { glassPlace } from './lean.ts';

const DT = 1 / 60;
const [W, H] = [390, 844];
const SECONDS = 25;
/** Steps between what the player sees and where the finger is: he aims with a picture that is a little old. */
const LATE = 3;

/** The scripts of `scripted-stop.ts` played with a finger on the screen: it goes to where the glass is seen. */
function played(seed: number, passes: Pass[], speed: number, leans: boolean): number {
  const dirt = carShape().dirt;
  const grid = generate(seed, 0.6, driverZone(), dirt.bugs);
  const tools = new Tools(grid);
  tools.grip = dirt.grip;
  const camera = new CameraController({ outline: glassOutline(), center: glassCenter() });
  camera.setAspect(W / H);
  camera.follow({ at: 'hood' });
  camera.update(DT);
  const size = { width: W, height: H, fovY: fovFor(W / H) };
  const tan = Math.tan((size.fovY * Math.PI) / 360);
  const seen = Array.from({ length: LATE }, () => camera.view);
  const pixel = (at: GlassPoint): ScreenPoint => {
    const q = project({ ...seen[0]!, fovY: size.fovY, aspect: W / H }, glassPlace(at, { x: 0, y: 0, z: 0 }))!;
    return { x: ((q.x + 1) / 2) * W, y: ((1 - q.y) / 2) * H };
  };
  let time = 0;
  let last: ScreenPoint | null = null;
  const step = (wiping: boolean, to: GlassPoint | null, tap: GlassPoint | null = null) => {
    camera.update(DT);
    const view: ScreenView = { pose: camera.view, ...size };
    const finger = to && pixel(to);
    if (tap) {
      const hit = screenToGlass(view, pixel(tap));
      if (hit) tools.squirt(hit);
    }
    tools.step(DT, wiping, finger && screenToGlass(view, finger), finger ? glassSegments(view, last ?? finger, finger) : []);
    last = finger;
    const { action, aim } = tools.state;
    if (leans) {
      camera.work({ action, aim, under: finger && screenToGlass({ ...view, pose: camera.still }, finger), finger: finger && { x: ((finger.x * 2 - W) / H) * tan, y: (1 - (finger.y / H) * 2) * tan } });
    }
    seen.push(camera.view);
    seen.shift();
    time += DT;
  };
  for (let n = 0; time < SECONDS; n++) {
    const { action, path } = passes[n % passes.length]!;
    const way = Math.floor(n / passes.length) % 2 ? [...path].reverse() : path;
    if (action === 'spray') {
      for (const spot of way) for (let k = 0; k < PUMP_PERIOD / DT && time < SECONDS; k++) step(false, null, k ? null : spot);
      continue;
    }
    let at = way[0]!;
    for (const corner of way) while (time < SECONDS) {
      const d = Math.hypot(corner.x - at.x, corner.y - at.y);
      if (d < 1e-6) break;
      const k = Math.min(1, (speed * DT) / d);
      at = { x: at.x + (corner.x - at.x) * k, y: at.y + (corner.y - at.y) * k };
      step(true, at);
    }
    step(false, null);
  }
  return score({ coverage: coverage(grid), quality: quality(grid), overrun: 0 }).total;
}

describe('points with the lean', () => {
  it('are those without it, within 1 on the mean over six windscreens', { timeout: 240000 }, () => {
    for (const [passes, speed] of [[goodStop(), 500], [briskStop(), BRISK_SPEED]] as const) {
      const mean = (leans: boolean) => Array.from({ length: 6 }, (_, seed) => played(seed + 1, passes, speed, leans)).reduce((a, b) => a + b) / 6;
      const difference = mean(true) - mean(false);
      expect(Math.abs(difference)).toBeLessThanOrEqual(1);
    }
  });
});
