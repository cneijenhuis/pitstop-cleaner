/* A player with a finger on the screen, for the tests of the lean. */
import { screenToGlass } from '../tools/glass-hit.ts';
import type { GlassPoint, ScreenPoint, ScreenView } from '../tools/glass-hit.ts';
import { CameraController, fovFor } from './controller.ts';
import type { Glass } from './controller.ts';
import { project } from './framing.ts';
import { glassPlace } from './lean.ts';
import type { Pose } from './pose.ts';

const DT = 1 / 60;

/** The cell nearest to a place given as shares of the glass, a little in from the edge. */
export function glassSpot(cells: readonly GlassPoint[], u: number, v: number): GlassPoint {
  const [w, h] = [Math.max(...cells.map((c) => c.x)), Math.max(...cells.map((c) => c.y))];
  const [x, y] = [u * w, v * h];
  return cells.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
}

/** A player on the hood, whose finger is at `finger` and whose tool is where `tool` says, or under the finger. */
export function player(glass: Glass, width: number, height: number, { side = 1, calm = false }: { side?: 1 | -1; calm?: boolean } = {}) {
  const camera = new CameraController(glass);
  camera.side = side;
  camera.calm = calm;
  camera.setAspect(width / height);
  camera.follow({ at: 'hood' });
  camera.update(DT);
  const size = { width, height, fovY: fovFor(width / height) };
  const tan = Math.tan((size.fovY * Math.PI) / 360);
  const view = (pose: Readonly<Pose> = camera.still): ScreenView => ({ pose, ...size });
  const rest: Pose = structuredClone(camera.still) as Pose;
  return {
    camera, size, rest, view,
    pixel(at: GlassPoint, pose: Readonly<Pose> = camera.still): ScreenPoint {
      const q = project({ ...pose, fovY: size.fovY, aspect: width / height }, glassPlace(at, { x: 0, y: 0, z: 0 }))!;
      return { x: ((q.x + 1) / 2) * width, y: ((1 - q.y) / 2) * height };
    },
    step(action: 'wipe' | 'spray' | null, finger: ScreenPoint | null, tool?: GlassPoint, dt = DT) {
      camera.update(dt);
      const under = finger && screenToGlass(view(), finger);
      camera.work({
        action, aim: tool ?? under, under,
        finger: finger && action !== 'spray' ? { x: ((finger.x * 2 - width) / height) * tan, y: (1 - (finger.y / height) * 2) * tan } : null,
      });
      return under;
    },
  };
}
