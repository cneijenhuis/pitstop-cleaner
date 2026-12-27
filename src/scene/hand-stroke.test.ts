import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { fovFor, hoodPoseFor } from '../camera/controller.ts';
import { Lean } from '../camera/lean.ts';
import { CameraRig } from '../camera/rig.ts';
import { CLOTH_SPEED } from '../tools/values.ts';
import { Glove } from './hand-glove.ts';
import { WIPE_CENTRE, WIPE_POSE, WIPE_WRIST } from './hand-poses.ts';
import { newHandPose, wipingHand } from './hand-reach.ts';
import { glassCenter, glassOutline, isOnVisibleGlass, GLASS_UV_SIZE } from './windscreen.ts';

const glass = { outline: glassOutline(), center: glassCenter() };
const DT = 1 / 60;
const [WIDTH, TOP] = [GLASS_UV_SIZE.u * 1000, GLASS_UV_SIZE.v * 1000];
const soft = (u: number) => {
  const c = Math.min(1, Math.max(0, u));
  return c * c * (3 - 2 * c);
};

it.each([[390, 844], [393, 660], [844, 390]])('the wiping arm follows a stroke from side to side without a jump, its end never seen: %i x %i', (width, height) => {
  const aspect = width / height;
  const fovY = fovFor(aspect);
  const tan = Math.tan((fovY * Math.PI) / 360);
  const rest = hoodPoseFor(glass, aspect);
  const arm = new Glove(WIPE_POSE, WIPE_WRIST, true);
  const out = newHandPose();
  const { camera } = new CameraRig(glass);
  let most = 0;
  let worst = '';
  for (const row of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
    const y = TOP * row;
    // From edge to edge of what a finger can touch there.
    const xs = Array.from({ length: 200 }, (_, i) => (i / 199) * WIDTH).filter((x) => isOnVisibleGlass(x / WIDTH, row));
    const [low, high] = [Math.min(...xs) + 15, Math.max(...xs) - 15];
    const lean = new Lean();
    lean.reset(rest);
    const way = (1.5 * (high - low)) / CLOTH_SPEED;
    const path: Vector3[][] = [];
    for (let i = 0; i < (2 * way + 2) / DT; i++) {
      const t = i * DT - 1;
      const x = high + (low - high) * (soft(t / way) - soft((t - way - 0.5) / way));
      lean.step(DT, rest, aspect >= 1, false);
      lean.work({ action: 'wipe', aim: { x, y }, finger: null, under: null }, tan);
      const { position, yaw, pitch } = lean.pose;
      camera.position.set(position.x, position.y, position.z);
      camera.rotation.set(pitch, Math.PI - yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
      wipingHand(camera.matrixWorldInverse, x, y, 0.4, { tan, aspect }, out);
      arm.bendArm(out);
      const m = new Matrix4().compose(out.position, out.turn, new Vector3().setScalar(out.scale));
      const first = arm.position.length / 3 - 16 * 19;
      const rings = Array.from({ length: 16 }, (_, r) => {
        const middle = new Vector3();
        for (let k = 0; k < 19; k++) {
          const n = (first + r * 19 + k) * 3;
          const p = new Vector3(arm.position[n]!, arm.position[n + 1]! - WIPE_CENTRE, arm.position[n + 2]!).multiplyScalar(0.001).applyMatrix4(m);
          middle.add(p);
          if (r === 15 && p.z < -0.05) expect(Math.abs(p.y) < -p.z * tan && Math.abs(p.x) < -p.z * tan * aspect).toBe(false);
        }
        return middle.divideScalar(19);
      });
      path.push(rings);
      const [a, b] = [path.at(-3), path.at(-2)];
      if (!a) continue;
      // What a ring in the picture moves more or less than in the step before (pixels).
      const pixel = (p: Vector3) => ({ x: ((p.x / (-p.z * tan * aspect) + 1) / 2) * width, y: ((1 - p.y / (-p.z * tan)) / 2) * height });
      rings.forEach((p, r) => {
        const [now, before, first] = [pixel(p), pixel(b![r]!), pixel(a[r]!)];
        if (p.z > -0.05 || now.y > height + 20 || now.x > width + 20) return;
        const jerk = Math.hypot(now.x - 2 * before.x + first.x, now.y - 2 * before.y + first.y);
        if (jerk > most) [most, worst] = [jerk, `row ${row} step ${i} ring ${r} at ${now.x | 0},${now.y | 0}`];
      });
    }
  }
  // A jump at the hand's own pace would be 20 and more.
  expect(most, worst).toBeLessThan(aspect < 1 ? 6 : 12);
});
