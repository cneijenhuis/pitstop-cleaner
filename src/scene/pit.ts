import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three';
import type { MeshStandardMaterial, Texture } from 'three';
import { GARAGE } from '../sides.ts';
import { keepSunOff, lightGlow, lightGround, lightSurroundings } from './daylight.ts';
import { createGround, GROUND, groundOf } from './pit/ground.ts';
import { Paint } from './pit/paint.ts';
import type { Spot } from './pit/paint.ts';
import { riseOf } from '../track/lane.ts';
import type { Rise } from '../track/lane.ts';
import type { Halo, Spark, Track } from './tracks/track.ts';

export interface PitScene {
  group: Group;
  /** The faces the player cannot see: shown only while the replay's cameras look. */
  backs: Group;
  lampMaterial: MeshBasicMaterial;
  ground: MeshStandardMaterial;
  /** The box of the track shown is on the left of the car: `group` is mirrored. */
  readonly mirrored: boolean;
  /** Another track in place of the one that is there, of which nothing is kept. Throws if it cannot be built; the old one stays then. */
  show(track: Track): void;
}

/** Darkness below what stands on the ground, which throws no shadow of its own: soft discs in one mesh. */
function shade(spots: readonly Spot[], rise: Rise | null): BufferGeometry {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const SEG = 12;
  for (const [x, z, rx, rz] of spots) {
    const first = position.length / 3;
    for (const [r, dark] of [[0, 0.62], [0.5, 0.5], [1, 0]] as const) {
      for (let k = 0; k < SEG; k++) {
        const a = (k / SEG) * Math.PI * 2;
        const along = z + Math.sin(a) * rz * r;
        position.push(GARAGE * (x + Math.cos(a) * rx * r), 0.008 + (rise ? rise.height(along) : 0), along);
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
  return g;
}

/** Soft light around the lamps, and the haze in which the bright lane fades: discs across the lane, one mesh. */
function glow(track: Track): BufferGeometry {
  const position: number[] = [];
  const color: number[] = [];
  const night: number[] = [];
  const index: number[] = [];
  const SEG = 14;
  const disc: Halo = (x, y, z, rx, ry, strength) => {
    const first = position.length / 3;
    for (const [r, light] of [[0, 1], [0.22, 0.52], [0.5, 0.16], [1, 0]] as const) {
      for (let k = 0; k < SEG; k++) {
        const a = (k / SEG) * Math.PI * 2;
        position.push(GARAGE * (x + Math.cos(a) * rx * r), y + Math.sin(a) * ry * r, z);
        color.push(strength * light, strength * light * 0.86, strength * light * 0.62);
        night.push(0);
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
  const spark: Spark = (x, y, z, r, bright, random) => {
    const first = position.length / 3;
    position.push(GARAGE * x, y + r, z, GARAGE * x, y, z + r, GARAGE * x, y - r, z, GARAGE * x, y, z - r);
    for (let c = 0; c < 4; c++) color.push(bright, 0.9 * bright, (random() < 0.5 ? 1 : 0.7) * bright), night.push(1);
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const rise = riseOf(track.lane);
  const up = (z: number) => (rise ? rise.height(z) : 0);
  track.glow(
    (x, y, z, rx, ry, strength) => disc(x, y + up(z), z, rx, ry, strength),
    (x, y, z, ...more) => spark(x, y + up(z), z, ...more),
  );
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  g.setAttribute('night', new Float32BufferAttribute(night, 1));
  g.setIndex(index);
  return g;
}

/** What `geometry` leaves out, from the same corners: no copy. */
function behind(geometry: BufferGeometry): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) g.setAttribute(name, attribute);
  g.setIndex(geometry.userData.backs as number[]);
  // The index holds them now.
  delete geometry.userData.backs;
  return g;
}

/**
 * The pit lane: the ground, which takes the real light and shadows of our box; everything around it in one mesh whose
 * light is worked out beforehand; the lamps; and their glow. Nothing in it moves. Meshes and materials stay when the
 * track changes, so that no shader is compiled again: only their shapes and pictures are replaced.
 */
export function buildPit(first: Track): PitScene {
  const group = new Group();
  group.name = 'pit';
  const ground = createGround();
  lightGround(ground.material);
  const surroundings = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  lightSurroundings(surroundings.material);
  surroundings.name = 'surroundings';
  const lampMaterial = new MeshBasicMaterial({ vertexColors: true });
  const lampMesh = new Mesh(new BufferGeometry(), lampMaterial);
  lampMesh.name = 'lamps';
  const shades = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide, forceSinglePass: true }));
  shades.name = 'shade';
  shades.renderOrder = -1;
  const glowing = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: DoubleSide, forceSinglePass: true }));
  lightGlow(glowing.material);
  glowing.name = 'glow';
  group.add(ground, surroundings, lampMesh, shades, glowing);
  const backs = new Group();
  backs.name = 'backs';
  backs.visible = false;
  // The same materials: no new shaders.
  for (const mesh of [surroundings, lampMesh]) {
    const back = new Mesh(new BufferGeometry(), mesh.material);
    back.name = `${mesh.name}-backs`;
    backs.add(back);
  }
  const meshes = [...group.children, ...backs.children] as Mesh<BufferGeometry>[];
  for (const mesh of meshes) mesh.matrixAutoUpdate = false;
  group.add(backs);

  let track: Track | null = null;
  function show(next: Track): void {
    if (next === track) return;
    // All of it first: if it fails, the track that is there stays, complete.
    const pictures: Texture[] = [];
    const shapes: BufferGeometry[] = [];
    try {
      const around = new Paint();
      const lamps = new Paint(true);
      const rise = riseOf(next.lane);
      around.rise = lamps.rise = rise;
      around.mirrored = lamps.mirrored = !!next.mirrored;
      next.build(around, lamps);
      const floor = groundOf(next);
      shapes.push(floor.geometry);
      pictures.push(floor.map, floor.lightMap);
      pictures.push(next.signs());
      const [seen, shining] = [around.geometry(), lamps.geometry()];
      shapes.push(seen, shining);
      shapes.push(shade(around.spots, rise), glow(next), behind(seen), behind(shining));
    } catch (error) {
      for (const thing of [...shapes, ...pictures]) thing.dispose();
      throw error;
    }
    for (const texture of [ground.material.map, ground.material.lightMap, surroundings.material.map]) texture?.dispose();
    [ground.material.map, ground.material.lightMap, surroundings.material.map] = pictures as [Texture, Texture, Texture];
    meshes.forEach((mesh, i) => {
      mesh.geometry.dispose();
      mesh.geometry = shapes[i]!;
    });
    ground.material.roughness = next.matt ? 1 : GROUND.roughness;
    ground.material.envMapIntensity = next.matt ? 0.2 : GROUND.envMapIntensity;
    keepSunOff(next);
    // All that is in it, crew and wheels too.
    group.scale.x = next.mirrored ? -1 : 1;
    track = next;
  }
  show(first);
  return {
    group,
    backs,
    lampMaterial,
    ground: ground.material,
    get mirrored() {
      return !!track?.mirrored;
    },
    show,
  };
}
