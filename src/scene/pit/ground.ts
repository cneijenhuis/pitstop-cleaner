import { BufferGeometry, ClampToEdgeWrapping, DataTexture, Float32BufferAttribute, LinearFilter, Mesh, MeshStandardMaterial } from 'three';
import { GARAGE } from '../../sides.ts';
import { createLaneTexture } from './ground-picture.ts';
import { ENTRY, EXIT, around } from '../../round/bends.ts';
import { BLUE, EDGE, ENTRY_TO, EXIT_TO, LANE_FROM, LANE_TO, PLACE } from './layout.ts';
import { lampLight } from './paint.ts';

/*
 * The ground from the garages to the pit wall, and the lane beyond them, around both turns: concrete with the marks
 * of the boxes, the painted band, and the dark lane. One picture of 15 m along the lane, which is one team's place, repeats itself.
 */

/** From here on the band has no lettering; a place begins there. */
const BAND_FAR = 60;

/** What the light of the lamps is kept for, along the lane. */
const LIT_FROM = -EXIT_TO;
const LIT = ENTRY_TO - LIT_FROM;
/** The edge of the lane on the garages' side where there are none, and stretches of the picture that have no marks: plain asphalt, and a white line. */
const VERGE = { north: 2.5, south: 1.1 } as const;
const PLAIN = [-11, -8.6] as const;
const WHITE = [-11.65, -11.15] as const;

/** Light of the lamps on the ground, worked out once: they hang all along the lane and need no lights of their own. */
function createLampMap(): DataTexture {
  const [w, h] = [32, 512];
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const z = LIT_FROM + ((j + 0.5) / h) * LIT;
    // No lamps beyond the garages.
    const row = 1 / (1 + Math.exp((LANE_FROM - z) / 3)) / (1 + Math.exp((z - LANE_TO) / 3));
    // Our own box has its real lamp: there the map only fills up, so that shadows stay.
    const own = Math.exp(-((z / 6.5) ** 4));
    for (let i = 0; i < w; i++) {
      const x = EDGE.wall + ((GARAGE > 0 ? i + 0.5 : w - i - 0.5) / w) * (EDGE.garage - EDGE.wall);
      const lamps = row * lampLight(x) * (1 - 0.8 * own) * (0.92 + 0.08 * Math.cos((z / 5) * Math.PI * 2));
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
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const all: number[] = [];
  const index: number[] = [];
  /**
   * A piece of the ground; `row`: all of it in the colours at this place of the picture, instead of the picture itself;
   * `like`: as the picture is between these two places across it.
   */
  const piece = (x0: number, x1: number, z0: number, z1: number, row?: number, like: readonly [number, number] = [x0, x1]) => {
    const n = position.length / 3;
    const u = (x: number) => (GARAGE > 0 ? x - EDGE.wall : EDGE.garage - x) / (EDGE.garage - EDGE.wall);
    for (const [x, z, as] of [[x0, z0, like[0]], [x0, z1, like[0]], [x1, z1, like[1]], [x1, z0, like[1]]] as const) {
      const [px, pz] = around(z < 0 ? EXIT : ENTRY, x, z);
      position.push(GARAGE * px, 0, pz);
      normal.push(0, 1, 0);
      uv.push(u(as), 1 - (row ?? z - LANE_FROM) / PLACE);
      all.push(u(x), (z - LIT_FROM) / LIT);
    }
    index.push(...(GARAGE > 0 ? [n, n + 1, n + 2, n, n + 2, n + 3] : [n, n + 2, n + 1, n, n + 3, n + 2]));
  };
  piece(EDGE.bandIn, EDGE.garage, LANE_FROM, LANE_TO);
  piece(EDGE.wall, EDGE.bandOut, LANE_FROM, LANE_TO);
  piece(EDGE.bandOut, EDGE.bandIn, LANE_FROM, BAND_FAR);
  // Beyond the garages the lane goes on alone, with asphalt instead of the boxes, in short pieces around the turns.
  for (const [from, to, step, verge] of [[LANE_TO, ENTRY_TO, 5, VERGE.south], [-EXIT_TO, LANE_FROM, 10, VERGE.north]] as const) {
    for (let z = from; z < to - 0.01; z += step) {
      const end = Math.min(to, z + step);
      piece(EDGE.wall, EDGE.bandOut, z, end);
      piece(EDGE.bandOut, EDGE.bandOut + 0.5, z, end, undefined, WHITE);
      piece(EDGE.bandOut + 0.5, verge, z, end, undefined, PLAIN);
    }
  }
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
