import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three';
import { GARAGE } from '../sides.ts';
import { buildGarages } from './pit/garages.ts';
import { buildEnds } from './pit/ends.ts';
import { buildGround } from './pit/ground.ts';
import { Paint } from './pit/paint.ts';
import type { Spot } from './pit/paint.ts';
import { createSignTexture } from './pit/signs.ts';
import { buildTrackSide } from './pit/track.ts';
import { buildWorkplaces } from './pit/workplace.ts';

export interface PitScene {
  group: Group;
  /** The faces the player cannot see: shown only while the replay's cameras look. */
  backs: Group;
  lampMaterial: MeshBasicMaterial;
}

/** Darkness below what stands on the ground, which throws no shadow of its own: soft discs in one mesh. */
function shade(spots: readonly Spot[]): Mesh {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const SEG = 12;
  for (const [x, z, rx, rz] of spots) {
    const first = position.length / 3;
    for (const [r, dark] of [[0, 0.62], [0.5, 0.5], [1, 0]] as const) {
      for (let k = 0; k < SEG; k++) {
        const a = (k / SEG) * Math.PI * 2;
        position.push(GARAGE * (x + Math.cos(a) * rx * r), 0.008, z + Math.sin(a) * rz * r);
        color.push(0.02, 0.018, 0.015, dark);
      }
    }
    for (let ring = 0; ring < 2; ring++) {
      for (let k = 0; k < SEG; k++) {
        const [a, b] = [first + ring * SEG + k, first + ring * SEG + ((k + 1) % SEG)];
        if (ring) index.push(a, b, a + SEG);
        index.push(b, b + SEG, a + SEG);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('color', new Float32BufferAttribute(color, 4));
  g.setIndex(index);
  const mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide, forceSinglePass: true }));
  mesh.name = 'shade';
  mesh.renderOrder = -1;
  return mesh;
}

/** Soft light around the lamps, and the haze in which the bright lane fades: discs across the lane, one mesh. */
function glow(): Mesh {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const SEG = 14;
  const disc = (x: number, y: number, z: number, rx: number, ry: number, strength: number) => {
    const first = position.length / 3;
    for (const [r, light] of [[0, 1], [0.22, 0.52], [0.5, 0.16], [1, 0]] as const) {
      for (let k = 0; k < SEG; k++) {
        const a = (k / SEG) * Math.PI * 2;
        position.push(GARAGE * (x + Math.cos(a) * rx * r), y + Math.sin(a) * ry * r, z);
        color.push(strength * light, strength * light * 0.86, strength * light * 0.62);
      }
    }
    for (let ring = 0; ring < 3; ring++) {
      for (let k = 0; k < SEG; k++) {
        const [a, b] = [first + ring * SEG + k, first + ring * SEG + ((k + 1) % SEG)];
        if (ring) index.push(a, a + SEG, b);
        index.push(b, a + SEG, b + SEG);
      }
    }
  };
  for (let z = 6; z < 50; z += 5) for (const x of [3.45, -0.8]) disc(x, 3.18, z, 0.5, 0.36, 0.08 + 0.001 * z);
  for (const [z, strength] of [[60, 0.03], [84, 0.03]] as const) disc(1.4, 1.6, z, 7, 4, strength);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  g.setIndex(index);
  const mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: DoubleSide, forceSinglePass: true }));
  mesh.name = 'glow';
  return mesh;
}

/** What `mesh` leaves out, from the same corners and with the same material: no copy and no new shader. */
function behind(mesh: Mesh): Mesh {
  const g = new BufferGeometry();
  for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) g.setAttribute(name, attribute);
  g.setIndex(mesh.geometry.userData.backs as number[]);
  // The index holds them now.
  delete mesh.geometry.userData.backs;
  const back = new Mesh(g, mesh.material);
  back.name = `${mesh.name}-backs`;
  back.matrixAutoUpdate = false;
  return back;
}

/**
 * The pit lane: the ground, which takes the real light and shadows of our box; everything around it in one mesh whose
 * light is worked out beforehand; the lamps; and their glow. Nothing in it moves.
 */
export function buildPit(): PitScene {
  const group = new Group();
  group.name = 'pit';
  const around = new Paint();
  const lamps = new Paint();
  buildGarages(around, lamps);
  buildTrackSide(around, lamps);
  buildWorkplaces(around, lamps);
  buildEnds(around);

  const surroundings = new Mesh(around.geometry(), new MeshBasicMaterial({ map: createSignTexture(), vertexColors: true, toneMapped: false }));
  surroundings.name = 'surroundings';
  const lampMaterial = new MeshBasicMaterial({ vertexColors: true });
  const lampMesh = new Mesh(lamps.geometry(), lampMaterial);
  lampMesh.name = 'lamps';
  group.add(buildGround(), surroundings, lampMesh, shade(around.spots), glow());
  for (const mesh of group.children) mesh.matrixAutoUpdate = false;
  const backs = new Group();
  backs.name = 'backs';
  backs.visible = false;
  backs.add(behind(surroundings), behind(lampMesh));
  group.add(backs);
  return { group, backs, lampMaterial };
}
