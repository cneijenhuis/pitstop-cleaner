/* Nobody of the crew steps before the cameras that are on the cleaner: no hand, arm or helmet fills a shot. */
import { PerspectiveCamera, SkinnedMesh, Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { STEP } from '../engine/loop.ts';
import { cleanerMoves } from '../scene/cleaner-moves.ts';
import { cleanerTrack } from '../scene/cleaner-track.ts';
import { BODY_BONES, FOREARM, HEAD, PALM } from '../scene/crew-body.ts';
import { FIGURES } from '../scene/crew.ts';
import { buildCurrentCar } from '../scene/current-car.ts';
import { buildPit } from '../scene/pit.ts';
import { createPlay } from '../scene/play.ts';
import { lons } from '../scene/tracks/lons/index.ts';
import { CAMERAS, createAngles, newView } from './angles.ts';
import { planReplay } from './cut.ts';
import { createPlayer } from './player.ts';
import { playStop } from './stops.ts';
import { summarize } from './summary.ts';

// Drawn on a canvas, which does not exist here.
vi.mock('../scene/hand-textures.ts', () => ({ clothTextures: () => ({}), gloveTextures: () => ({}) }));
vi.mock('../scene/textures.ts', async (original) => ({
  ...(await original<typeof import('../scene/textures.ts')>()),
  createLiveryTexture: () => new Texture(),
  createRoughnessTexture: () => new Texture(),
}));
vi.mock('../scene/pit/signs.ts', async (original) => ({ ...(await original<typeof import('../scene/pit/signs.ts')>()), createSignTexture: () => new Texture() }));
vi.mock('../scene/crew-kit.ts', async (original) => ({ ...(await original<typeof import('../scene/crew-kit.ts')>()), createCrewSheet: () => ({}) }));
vi.mock('../scene/tracks/lons/ground.ts', async (original) => ({ ...(await original<typeof import('../scene/tracks/lons/ground.ts')>()), createLaneTexture: () => new Texture() }));

vi.setConfig({ testTimeout: 240_000 });

/** Parts of a body: from which bone to which, and how long the part is that is seen (m). */
const PARTS: readonly [string, number, number, number][] = [
  ['hand', PALM, PALM, 0.2], ['hand', PALM + 1, PALM + 1, 0.2],
  ['arm', FOREARM, PALM, 0.2], ['arm', FOREARM + 1, PALM + 1, 0.2],
  ['helmet', HEAD, HEAD, 0.28],
];

interface Big {
  size: number;
  at: string;
}

/** The largest each part of the crew gets in the picture of each camera, as a share of its shorter side. */
function survey(stop: number, seed: number, worst: Map<string, Big>): void {
  const live = playStop({ stop, seed, jumps: [5], hands: 'busy' });
  const summary = summarize(live.recording);
  const angles = createAngles(summary, cleanerMoves(cleanerTrack(live.recording)));
  const car = buildCurrentCar();
  const pit = buildPit(lons);
  const play = createPlay(car, pit);
  const crew = pit.group.getObjectByName('crew') as SkinnedMesh;
  const player = createPlayer(live.recording);
  const cameras = CAMERAS.filter((c) => c.subject === 'cleaner' && !c.inside);
  const camera = new PerspectiveCamera();
  const view = newView();
  const [a, b] = [new Vector3(), new Vector3()];
  for (let n = 0; player.step(); n++) {
    play.step(STEP, player.moment);
    const time = n * STEP;
    if (n % 15 || time < summary.arrived || time > summary.release) continue;
    play.apply(1);
    pit.group.updateMatrixWorld(true);
    for (const c of cameras) {
      const kinds = c.kinds.filter((k) => (k === 'overrun' ? time >= summary.done - 0.4 : k === 'clean' ? summary.hood.some((h) => time >= h.from && time <= h.to) : k === 'jump' && Math.abs(time - summary.jumps[0]! - 0.7) < 1.2));
      if (!kinds.length || !angles.angles.find((x) => x.id === c.id)!.usable(time)) continue;
      for (const aspect of [390 / 844, 844 / 390]) {
        play.upright = aspect < 1;
        angles.view(c, time - 1, time + 1, time, 0.5, aspect, view);
        camera.position.set(view.x, view.y, view.z);
        camera.lookAt(view.tx, view.ty, view.tz);
        camera.fov = view.fov;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        for (let f = 0; f < FIGURES; f++) for (const [name, from, to, long] of PARTS) {
          a.setFromMatrixPosition(crew.skeleton.bones[f * BODY_BONES + from]!.matrixWorld);
          b.setFromMatrixPosition(crew.skeleton.bones[f * BODY_BONES + to]!.matrixWorld);
          for (const u of from === to ? [0] : [0, 0.5]) {
            const p = a.clone().lerp(b, u);
            const far = p.distanceTo(camera.position);
            p.project(camera);
            // Half a part over the edge is still to be seen.
            if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1) continue;
            const size = long / (2 * far * Math.tan((view.fov * Math.PI) / 360) * Math.min(1, aspect));
            const key = `${c.id} ${name}`;
            if (size > (worst.get(key)?.size ?? 0)) worst.set(key, { size, at: `figure ${f}, ${far.toFixed(2)} m off, at ${time.toFixed(1)} (done ${summary.done.toFixed(1)}), stop ${stop} seed ${seed}, ${aspect < 1 ? 'upright' : 'wide'}` });
          }
        }
      }
    }
  }
}

describe('the cameras on the cleaner', () => {
  it('have nobody of the crew close before them', () => {
    const worst = new Map<string, Big>();
    for (const [stop, seed] of [[20, 7], [20, 5], [30, 3]] as const) survey(stop, seed, worst);
    const list = [...worst].sort((x, y) => y[1].size - x[1].size);
    console.log(list.map(([key, { size, at }]) => `${key}: ${size.toFixed(2)} ${at}`).join('\n'));
    expect(list.length).toBeGreaterThan(20);
    expect(list.filter(([key, { size }]) => size > (key.endsWith('helmet') ? 0.27 : 0.2))).toEqual([]);
  });

  it('show once how the one who stays too long is waved off, and still come from the side and from near', () => {
    for (const stop of [20, 30]) {
      const { recording } = playStop({ stop, jumps: [5], hands: 'none' });
      const summary = summarize(recording);
      const { angles } = createAngles(summary, cleanerMoves(cleanerTrack(recording)));
      const used = new Map<string, number>();
      for (let seed = 1; seed <= 60; seed++) {
        const shots = planReplay(summary, angles, seed);
        const waved = shots.filter((s) => s.angle === 'waved-off');
        expect(waved.length, `stop ${stop}, seed ${seed}`).toBe(1);
        expect(waved[0]!.to).toBeGreaterThan(summary.done + 2);
        for (const { angle } of shots) used.set(angle, (used.get(angle) ?? 0) + 1);
      }
      console.log(stop, JSON.stringify([...used]));
      for (const id of ['side', 'near']) expect(used.get(id) ?? 0, id).toBeGreaterThan(5);
    }
  });
});
