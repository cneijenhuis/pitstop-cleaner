/*
 * The replay in the scene: it puts car, crew, cleaner and windscreen where the recorded stop had them, and looks
 * at them through its own camera. While it plays, `play` is fed from it instead of from the round.
 */
import { PerspectiveCamera } from 'three';
import type { Material, Mesh, Scene } from 'three';
import type { DirtGrid } from '../dirt/grid.ts';
import { STEP } from '../engine/loop.ts';
import type { PitScene } from '../scene/pit.ts';
import type { Play } from '../scene/play.ts';
import type { Recording } from './recording.ts';
import { createShow } from './show.ts';
import type { Show } from './show.ts';
import { createCleaner } from './stand-in.ts';
import type { Figure } from './stand-in.ts';

export function createStage(scene: Scene, pit: PitScene, play: Play, grid: DirtGrid, now: () => number = () => performance.now()) {
  const camera = new PerspectiveCamera(60, 1, 0.1, 400);
  let show: Show | null = null;
  let figure: Figure | null = null;
  /** The windscreen that is in `grid`: whose, and how it stood. */
  let drawn: unknown = null;
  let version = -1;
  /** Where the camera is and looks, for the sounds. */
  const ear = { x: 0, z: 0 };
  let yaw = 0;

  function look(alpha: number, aspect: number, still: boolean): void {
    const view = show!.view(alpha, aspect, still);
    camera.position.set(view.x, view.y, view.z);
    camera.lookAt(view.tx, view.ty, view.tz);
    ear.x = view.x;
    ear.z = view.z;
    yaw = Math.atan2(view.x - view.tx, view.tz - view.z);
    if (camera.fov !== view.fov || camera.aspect !== aspect) {
      camera.fov = view.fov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
  }

  return {
    camera,
    ear,
    get yaw() {
      return yaw;
    },
    /** Started and not stopped; its picture may still be on the way. */
    get running() {
      return show !== null;
    },
    /** The picture and the sound are the replay's. */
    get playing() {
      return show?.playing ?? false;
    },
    /** What is shown, while it plays. */
    get show() {
      return show;
    },
    /** A new replay of `recording` from its beginning, cut as `seed` says. */
    start(recording: Recording, seed: number): void {
      if (!figure) {
        const crew = pit.group.getObjectByName('crew') as Mesh | undefined;
        figure = createCleaner(crew?.material as Material | undefined);
        scene.add(figure.group);
      }
      show = createShow(recording, seed, now);
      drawn = null;
    },
    /** Nothing of it is left: the next step of the round places all anew. */
    stop(): void {
      show = null;
      if (figure) figure.visible = false;
      if (pit.backs) pit.backs.visible = false;
    },
    /** One fixed step. True if it has moved car and crew. */
    step(dt: number): boolean {
      if (!show) return false;
      show.step();
      if (!show.playing) return false;
      const { player } = show;
      play.step(dt, player.moment);
      figure!.visible = true;
      figure!.step(dt, player);
      if (show.jumped) figure!.cut();
      if (pit.backs) pit.backs.visible = true;
      if (drawn !== player || version !== player.grid.version) {
        player.show(grid);
        drawn = player;
        version = player.grid.version;
      }
      return true;
    },
    /** Places figure and camera for a picture; `play` has been placed. `still`: the cameras do not move. */
    apply(alpha: number, aspect: number, still: boolean): void {
      // Just after a jump there is nothing to come from.
      const between = show!.jumped ? 1 : alpha;
      figure!.apply(between);
      look(between, aspect, still);
    },
    /** Seconds into the replay's recording, for checks. */
    get time() {
      return (show?.player.index ?? 0) * STEP;
    },
  };
}
export type Stage = ReturnType<typeof createStage>;
