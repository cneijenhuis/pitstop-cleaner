import { BufferGeometry, ClampToEdgeWrapping, DataTexture, Float32BufferAttribute, LinearFilter, Mesh, MeshStandardMaterial } from 'three';
import type { Texture } from 'three';
import { GARAGE } from '../../sides.ts';
import { around } from '../../round/bends.ts';
import { riseOf } from '../../track/lane.ts';
import type { Track } from '../tracks/track.ts';
import { EDGE, PLACE } from './layout.ts';
import { lampLight } from './paint.ts';

/*
 * The ground from the garages to the pit wall, and the lane beyond them, around both turns. Each track says which pieces
 * it is laid of, and draws the picture on them: 15 m along the lane, which is one team's place, that repeat themselves.
 */

/**
 * Lays a piece of the ground between two distances from the car and two places along the lane. `row`: all of it in the
 * colours at this place of the picture, instead of the picture itself; `like`: as the picture is between these two
 * places across it.
 */
export type Piece = (x0: number, x1: number, z0: number, z1: number, row?: number, like?: readonly [number, number]) => void;

/** Light of the lamps on the ground, worked out once: they hang all along the lane and need no lights of their own. */
function createLampMap({ reach: [from, to], garages, flood = 0 }: Track): DataTexture {
  const [w, h] = [32, 512];
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const z = from + ((j + 0.5) / h) * (to - from);
    // No lamps beyond the garages.
    const row = 1 / (1 + Math.exp((garages[0] - z) / 3)) / (1 + Math.exp((z - garages[1]) / 3));
    // Our own box has its real lamp: there the map only fills up, so that shadows stay.
    const own = Math.exp(-((z / 6.5) ** 4));
    for (let i = 0; i < w; i++) {
      const x = EDGE.wall + ((GARAGE > 0 ? i + 0.5 : w - i - 0.5) / w) * (EDGE.garage - EDGE.wall);
      const lamps = row * lampLight(x) * (1 - 0.8 * own) * (0.92 + 0.08 * Math.cos((z / 5) * Math.PI * 2)) + flood * (1 - (0.8 * own) / (1 + Math.exp((EDGE.bandIn - 1.2 - x) / 0.5)));
      const rgb = [0.1 + 0.88 * lamps, 0.1 + 0.76 * lamps, 0.1 + 0.47 * lamps];
      rgb.forEach((v, n) => (data[(j * w + i) * 4 + n] = Math.min(255, Math.round(255 * v))));
      data[(j * w + i) * 4 + 3] = 255;
    }
  }
  const t = new DataTexture(data, w, h);
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  // The second set of texture coordinates.
  t.channel = 1;
  t.needsUpdate = true;
  return t;
}

/** Shape of the ground, and what it is covered with. */
export function groundOf(track: Track): { geometry: BufferGeometry; map: Texture; lightMap: Texture } {
  const { entry, exit } = track.lane;
  const rise = riseOf(track.lane);
  const [from, to] = track.reach;
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const all: number[] = [];
  const index: number[] = [];
  const piece: Piece = (x0, x1, z0, z1, row, like = [x0, x1]) => {
    const n = position.length / 3;
    const u = (x: number) => (GARAGE > 0 ? x - EDGE.wall : EDGE.garage - x) / (EDGE.garage - EDGE.wall);
    for (const [x, z, as] of [[x0, z0, like[0]], [x0, z1, like[0]], [x1, z1, like[1]], [x1, z0, like[1]]] as const) {
      const [px, pz] = around(z < 0 ? exit : entry, x, z);
      position.push(GARAGE * px, rise ? rise.height(z) : 0, pz);
      normal.push(0, 1, 0);
      uv.push(u(as), 1 - (row ?? z + 3 * PLACE) / PLACE);
      all.push(u(x), (z - from) / (to - from));
    }
    index.push(...(GARAGE > 0 ? [n, n + 1, n + 2, n, n + 2, n + 3] : [n, n + 2, n + 1, n, n + 3, n + 2]));
  };
  track.layGround(piece);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('uv1', new Float32BufferAttribute(all, 2));
  g.setIndex(index);
  return { geometry: g, map: track.lanePicture(track.mirrored), lightMap: createLampMap(track) };
}

/** How the ground shines, unless its track is matt. */
export const GROUND = { roughness: 0.8, envMapIntensity: 0.4 } as const;

export function createGround(): Mesh<BufferGeometry, MeshStandardMaterial> {
  const mesh = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ ...GROUND, metalness: 0, color: 0xa2a2a2, lightMapIntensity: 14 }));
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}
