import { BufferGeometry, ClampToEdgeWrapping, DataTexture, Float32BufferAttribute, LinearFilter, Mesh, MeshStandardMaterial } from 'three';
import { GARAGE } from '../../sides.ts';
import { createLaneTexture } from './ground-picture.ts';
import { BLUE, EDGE, LANE_FROM, LANE_TO, PLACE } from './layout.ts';
import { lampLight } from './paint.ts';

/*
 * The ground from the garages to the pit wall: concrete with the marks of the boxes, the painted band, and the
 * dark lane. One picture of 15 m along the lane, which is one team's place, repeats itself.
 */

/** From here on the band has no lettering; a place begins there. */
const BAND_FAR = 60;

/** Light of the lamps on the ground, worked out once: they hang all along the lane and need no lights of their own. */
function createLampMap(): DataTexture {
  const [w, h] = [32, 256];
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const z = LANE_FROM + ((j + 0.5) / h) * (LANE_TO - LANE_FROM);
    // Our own box has its real lamp: there the map only fills up, so that shadows stay.
    const own = Math.exp(-((z / 6.5) ** 4));
    for (let i = 0; i < w; i++) {
      const x = EDGE.wall + ((GARAGE > 0 ? i + 0.5 : w - i - 0.5) / w) * (EDGE.garage - EDGE.wall);
      const lamps = lampLight(x) * (1 - 0.8 * own) * (0.92 + 0.08 * Math.cos((z / 5) * Math.PI * 2));
      const rgb = [0.1 + 0.88 * lamps, 0.1 + 0.76 * lamps, 0.1 + 0.47 * lamps];
      rgb.forEach((v, n) => (data[(j * w + i) * 4 + n] = Math.round(255 * v)));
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

export function buildGround(): Mesh {
  const length = LANE_TO - LANE_FROM;
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const all: number[] = [];
  const index: number[] = [];
  /** A piece of the ground; `row`: all of it in the colours at this place of the picture, instead of the picture itself. */
  const piece = (x0: number, x1: number, z0: number, z1: number, row?: number) => {
    const n = position.length / 3;
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x1, z0]] as const) {
      const u = (x - EDGE.wall) / (EDGE.garage - EDGE.wall);
      const across = GARAGE > 0 ? u : 1 - u;
      position.push(GARAGE * x, 0, z);
      normal.push(0, 1, 0);
      uv.push(across, 1 - (row ?? z - LANE_FROM) / PLACE);
      all.push(across, (z - LANE_FROM) / length);
    }
    index.push(...(GARAGE > 0 ? [n, n + 1, n + 2, n, n + 2, n + 3] : [n, n + 2, n + 1, n, n + 3, n + 2]));
  };
  piece(EDGE.bandIn, EDGE.garage, LANE_FROM, LANE_TO);
  piece(EDGE.wall, EDGE.bandOut, LANE_FROM, LANE_TO);
  piece(EDGE.bandOut, EDGE.bandIn, LANE_FROM, BAND_FAR);
  // From afar the lettering on the band would only flicker: there it is plain yellow and blue.
  for (let z = BAND_FAR; z < LANE_TO; z += PLACE) {
    piece(EDGE.bandOut, EDGE.bandIn, z, z + BLUE.from, BLUE.from - 0.5);
    piece(EDGE.bandOut, EDGE.bandIn, z + BLUE.from, z + BLUE.to, BLUE.from + 0.4);
    piece(EDGE.bandOut, EDGE.bandIn, z + BLUE.to, z + PLACE, BLUE.from - 0.5);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('uv1', new Float32BufferAttribute(all, 2));
  g.setIndex(index);
  const mesh = new Mesh(g, new MeshStandardMaterial({ map: createLaneTexture(), roughness: 0.8, metalness: 0, color: 0xa2a2a2, lightMap: createLampMap(), lightMapIntensity: 14, envMapIntensity: 0.4 }));
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}
