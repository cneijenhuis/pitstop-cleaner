import { ClampToEdgeWrapping, DataTexture, Float32BufferAttribute, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { GARAGE } from '../../sides.ts';
import { createLaneTexture } from './ground-picture.ts';
import { EDGE, LANE_FROM, LANE_TO, PLACE } from './layout.ts';
import { lampLight } from './paint.ts';

/*
 * The ground from the garages to the pit wall: concrete with the marks of the boxes, the painted band, and the
 * dark lane. One picture of 15 m along the lane, which is one team's place, repeats itself.
 */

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
  const g = new PlaneGeometry(EDGE.garage - EDGE.wall, length).rotateX(-Math.PI / 2).translate((GARAGE * (EDGE.garage + EDGE.wall)) / 2, 0, (LANE_FROM + LANE_TO) / 2);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const all = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    all.set([uv.getX(i), (p.getZ(i) - LANE_FROM) / length], i * 2);
    uv.setY(i, 1 - (p.getZ(i) - LANE_FROM) / PLACE);
  }
  g.setAttribute('uv1', new Float32BufferAttribute(all, 2));
  const mesh = new Mesh(g, new MeshStandardMaterial({ map: createLaneTexture(), roughness: 0.8, metalness: 0, color: 0xa2a2a2, lightMap: createLampMap(), lightMapIntensity: 14, envMapIntensity: 0.4 }));
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}
