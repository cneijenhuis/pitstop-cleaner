/*
 * The replay in the scene: it puts car, crew, cleaner and windscreen where the recorded stop had them, and looks
 * at them through its own camera. While it plays, `play` is fed from it instead of from the round.
 */
import { PerspectiveCamera } from 'three';
import type { Mesh, MeshStandardMaterial, Scene } from 'three';
import type { DirtGrid } from '../dirt/grid.ts';
import { STEP } from '../engine/loop.ts';
import type { PitScene } from '../scene/pit.ts';
import type { Play } from '../scene/play.ts';
import type { Recording } from './recording.ts';
import { createShow } from './show.ts';
import { CAMERAS } from './angles.ts';
import type { Show } from './show.ts';
import { createCleaner } from '../scene/cleaner.ts';
import type { Cleaner } from '../scene/cleaner.ts';

/** Cameras inside the car, which is not mirrored: they stay on their side of it, away from the driver. */
const INSIDE = new Set(CAMERAS.filter((c) => c.inside).map((c) => c.id));

export function createStage(scene: Scene, pit: PitScene, play: Play, grid: DirtGrid, now: () => number = () => performance.now()) {
  const camera = new PerspectiveCamera(60, 1, 0.1, 400);
  let show: Show | null = null;
  let figure: Cleaner | null = null;
  /** A replay that is asked for and not yet made: working it out is spread over two steps. */
  let wanted: { recording: Recording; seed: number; prepared: boolean } | null = null;
  /** The windscreen that is in `grid`: whose, and how it stood. */
  let drawn: unknown = null;
  let version = -1;
  /** Where the camera is and looks, for the sounds. */
  const ear = { x: 0, z: 0 };
  let yaw = 0;

  function look(alpha: number, aspect: number, still: boolean): void {
    const view = show!.view(alpha, aspect, still);
    // The shot is planned with the box on the right; where it is on the left the camera is mirrored with all of it.
    const side = pit.mirrored ? -1 : 1;
    camera.position.set(INSIDE.has(show!.shot.angle) ? view.x : side * view.x, view.y, view.z);
    camera.lookAt(side * view.tx, view.ty, view.tz);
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
      return show !== null || wanted !== null;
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
        figure = createCleaner(crew?.material as MeshStandardMaterial);
        scene.add(figure.group);
      }
      wanted = { recording, seed, prepared: false };
      show = null;
      drawn = null;
    },
    /** Nothing of it is left: the next step of the round places all anew. */
    stop(): void {
      show = null;
      wanted = null;
      if (figure) figure.visible = false;
      if (pit.backs) pit.backs.visible = false;
    },
    /** One fixed step. True if it has moved car and crew. */
    step(dt: number): boolean {
      if (wanted) {
        const { recording, seed, prepared } = wanted;
        if (!recording.current) wanted = null;
        else if (!prepared) {
          // All the cleaner's moves at once (tens of milliseconds), while nothing on the screen depends on it.
          // The figure is mirrored with the box, what it does on the glass is not: it is planned for the mirrored places.
          figure!.group.scale.x = pit.mirrored ? -1 : 1;
          figure!.prepare(recording, !!pit.mirrored);
          wanted.prepared = true;
        } else {
          show = createShow(recording, seed, now, figure!.moves!);
          wanted = null;
        }
      }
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
