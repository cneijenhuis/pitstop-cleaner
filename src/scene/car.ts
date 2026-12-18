import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Uint16BufferAttribute,
} from 'three';
import { box, colored, cylinderX, loft, merge, withPlanUv } from './geo.ts';
import type { Section } from './geo.ts';
import { CAR_PLAN, createLiveryTexture, createRoundelTexture } from './textures.ts';
import { buildWindscreen, glassNormal } from './windscreen.ts';

const TEAL_DARK = 0x0a4048;
const YELLOW = 0xe0a410;
const GREY = 0x202629;
const TYRE = 0x0d0e0f;
const RIM = 0x8a9498;

// Top surface of the canopy follows the glass line (30 degrees from horizontal) plus a small margin.
const glassY = (z: number) => 0.575 + (z + 0.9) * Math.tan(Math.PI / 6) - 0.02;

const TUB: Section[] = [
  { z: -2.36, hw: 0.05, yb: 0.15, yt: 0.24, n: 2.5 },
  { z: -2.2, hw: 0.22, yb: 0.12, yt: 0.31, n: 2.8 },
  { z: -1.9, hw: 0.42, yb: 0.11, yt: 0.38, n: 3 },
  { z: -1.4, hw: 0.62, yb: 0.11, yt: 0.46, n: 3.2 },
  { z: -0.9, hw: 0.8, yb: 0.12, yt: 0.56, n: 3.5 },
  { z: -0.2, hw: 0.9, yb: 0.13, yt: 0.62, n: 3.5 },
  { z: 0.6, hw: 0.93, yb: 0.13, yt: 0.64, n: 3.5 },
  { z: 1.4, hw: 0.9, yb: 0.14, yt: 0.66, n: 3.2 },
  { z: 2.0, hw: 0.74, yb: 0.16, yt: 0.66, n: 3 },
  { z: 2.36, hw: 0.2, yb: 0.2, yt: 0.58, n: 2.6 },
];

const CANOPY: Section[] = [
  { z: -0.92, hw: 0.7, yb: 0.5, yt: glassY(-0.92), n: 4 },
  { z: -0.25, hw: 0.72, yb: 0.5, yt: glassY(-0.25), n: 4 },
  { z: 0.25, hw: 0.7, yb: 0.5, yt: 1.03, n: 3.5 },
  { z: 0.8, hw: 0.6, yb: 0.5, yt: 0.99, n: 3 },
  { z: 1.3, hw: 0.44, yb: 0.5, yt: 0.84, n: 2.8 },
  { z: 1.75, hw: 0.28, yb: 0.5, yt: 0.7, n: 2.6 },
  { z: 2.0, hw: 0.08, yb: 0.55, yt: 0.66, n: 2.4 },
];

const FRONT_FENDER: Section[] = [
  { z: -2.0, hw: 0.06, yb: 0.3, yt: 0.4, n: 2.5 },
  { z: -1.8, hw: 0.19, yb: 0.27, yt: 0.62, n: 2.8 },
  { z: -1.35, hw: 0.22, yb: 0.25, yt: 0.78, n: 3 },
  { z: -0.95, hw: 0.21, yb: 0.27, yt: 0.74, n: 3 },
  { z: -0.55, hw: 0.12, yb: 0.33, yt: 0.58, n: 2.6 },
  { z: -0.4, hw: 0.02, yb: 0.4, yt: 0.5, n: 2.4 },
];

const REAR_FENDER: Section[] = [
  { z: 0.7, hw: 0.02, yb: 0.4, yt: 0.5, n: 2.4 },
  { z: 0.9, hw: 0.2, yb: 0.3, yt: 0.78, n: 2.8 },
  { z: 1.45, hw: 0.27, yb: 0.26, yt: 0.9, n: 3 },
  { z: 2.0, hw: 0.25, yb: 0.28, yt: 0.84, n: 3 },
  { z: 2.3, hw: 0.14, yb: 0.34, yt: 0.7, n: 2.6 },
  { z: 2.37, hw: 0.02, yb: 0.4, yt: 0.6, n: 2.4 },
];

const FIN: Section[] = [
  { z: 0.5, hw: 0.012, yb: 0.9, yt: 1.0, n: 2 },
  { z: 1.2, hw: 0.018, yb: 0.75, yt: 1.05, n: 2 },
  { z: 2.0, hw: 0.018, yb: 0.6, yt: 1.1, n: 2 },
  { z: 2.3, hw: 0.012, yb: 0.6, yt: 1.12, n: 2 },
];

export interface Car {
  group: Group;
  windscreen: Mesh;
}

export function buildCar(): Car {
  const plan = CAR_PLAN;
  const group = new Group();
  group.name = 'car';

  // Body paint: one mesh, textured with the top-down livery.
  const bodyParts: BufferGeometry[] = [loft(TUB, plan, 24), loft(CANOPY, plan, 24), loft(FIN, plan, 8)];
  for (const s of [-1, 1]) {
    bodyParts.push(loft(FRONT_FENDER.map((q) => ({ ...q, cx: s * 0.84 })), plan, 16));
    bodyParts.push(loft(REAR_FENDER.map((q) => ({ ...q, cx: s * 0.8 })), plan, 16));
  }
  bodyParts.push(withPlanUv(box(1.7, 0.035, 0.34, 0, 1.1, 2.2), plan));
  const body = new Mesh(
    merge(bodyParts),
    new MeshStandardMaterial({ map: createLiveryTexture(), roughness: 0.36, metalness: 0.12 }),
  );
  body.castShadow = true;
  body.receiveShadow = true;
  body.name = 'car-body';

  // Dark trim, yellow accents and wheels share one vertex-coloured mesh.
  const details: BufferGeometry[] = [
    colored(box(1.5, 0.05, 4.3, 0, 0.1, 0), GREY),
    colored(box(1.3, 0.1, 0.4, 0, 0.26, 2.3), GREY),
    colored(box(0.7, 0.025, 0.22, 0, 0.13, -2.25), YELLOW),
    colored(box(0.04, 0.2, 0.12, -0.35, 0.95, 2.22), GREY),
    colored(box(0.04, 0.2, 0.12, 0.35, 0.95, 2.22), GREY),
  ];
  for (const s of [-1, 1]) {
    details.push(
      colored(box(0.04, 0.07, 2.3, s * 0.9, 0.17, 0.55), YELLOW),
      colored(box(0.03, 0.36, 0.52, s * 0.86, 1.06, 2.2), YELLOW),
      colored(box(0.13, 0.07, 0.1, s * 0.82, 0.93, -0.5), TEAL_DARK),
      colored(box(0.5, 0.03, 0.08, s * 0.84, 0.13, -1.95), YELLOW),
      // Front and rear tyres with rims and a yellow hub nut.
      colored(cylinderX(0.34, 0.32, s * 0.84, 0.34, -1.35), TYRE),
      colored(cylinderX(0.2, 0.34, s * 0.84, 0.34, -1.35), RIM),
      colored(cylinderX(0.05, 0.36, s * 0.84, 0.34, -1.35, 10), YELLOW),
      colored(cylinderX(0.36, 0.42, s * 0.8, 0.36, 1.45), TYRE),
      colored(cylinderX(0.21, 0.44, s * 0.8, 0.36, 1.45), RIM),
      colored(cylinderX(0.05, 0.46, s * 0.8, 0.36, 1.45, 10), YELLOW),
    );
  }
  const detailGeo = merge(details);
  const detailMesh = new Mesh(detailGeo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 }));
  detailMesh.castShadow = true;
  detailMesh.receiveShadow = true;
  detailMesh.name = 'car-details';

  // Lights are unlit so they glow at dusk: white-warm headlights, cool DRLs, amber tail lights.
  const lamps: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    lamps.push(
      colored(box(0.2, 0.04, 0.05, s * 0.84, 0.5, -1.93), 0xfff3d2),
      colored(box(0.12, 0.02, 0.04, s * 0.84, 0.445, -1.95), 0xbfe9ff),
      colored(box(0.3, 0.05, 0.04, s * 0.38, 0.5, 2.34), 0xffb347),
    );
  }
  const lampMesh = new Mesh(merge(lamps), new MeshBasicMaterial({ vertexColors: true }));
  lampMesh.name = 'car-lamps';

  // Race number roundels on the doors.
  const decalTex = createRoundelTexture();
  const decalMat = new MeshBasicMaterial({ map: decalTex, transparent: true, alphaTest: 0.5 });
  decalMat.polygonOffset = true;
  decalMat.polygonOffsetFactor = -2;
  const decalGeo = new PlaneGeometry(0.4, 0.4);
  const decals: Mesh[] = [];
  for (const s of [-1, 1]) {
    const d = new Mesh(decalGeo, decalMat);
    d.position.set(s * 0.93, 0.4, 0.15);
    d.rotation.y = s * Math.PI * 0.5;
    d.name = 'car-decal';
    decals.push(d);
  }

  // The windscreen: its own mesh with arc-length UVs, ready for a dirt texture.
  const wd = buildWindscreen();
  const wg = new BufferGeometry();
  wg.setAttribute('position', new Float32BufferAttribute(wd.positions, 3));
  wg.setAttribute('uv', new Float32BufferAttribute(wd.uvs, 2));
  wg.setIndex(new Uint16BufferAttribute(wd.indices, 1));
  wg.computeVertexNormals();
  const windscreen = new Mesh(
    wg,
    new MeshStandardMaterial({
      color: 0x050d10,
      roughness: 0.1,
      metalness: 0,
      transparent: true,
      opacity: 0.8,
      envMapIntensity: 1.1,
    }),
  );
  windscreen.name = 'windscreen';
  windscreen.renderOrder = 2;

  // Dark cockpit interior just under the glass: unlit, so only the glass reflections show on it.
  const n = glassNormal();
  const dashPos = Float32Array.from(wd.positions, (v, i) => v - [n.x, n.y, n.z][i % 3]! * 0.012);
  const dashCol = new Float32Array((dashPos.length / 3) * 3);
  for (let i = 0; i < dashPos.length / 3; i++) {
    const v = wd.uvs[i * 2 + 1] as number; // 0 at the base of the glass, 1 at the roof
    dashCol.set([0.012 + 0.03 * (1 - v), 0.02 + 0.04 * (1 - v), 0.024 + 0.045 * (1 - v)], i * 3);
  }
  const dashGeo = new BufferGeometry();
  dashGeo.setAttribute('position', new Float32BufferAttribute(dashPos, 3));
  dashGeo.setAttribute('color', new Float32BufferAttribute(dashCol, 3));
  dashGeo.setIndex(new Uint16BufferAttribute(wd.indices, 1));
  const dash = new Mesh(dashGeo, new MeshBasicMaterial({ vertexColors: true }));
  dash.name = 'cockpit-interior';

  group.add(body, detailMesh, lampMesh, ...decals, dash, windscreen);
  return { group, windscreen };
}
