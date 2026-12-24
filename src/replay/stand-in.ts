/*
 * Stands in for the cleaner's figure until it is built (scene/cleaner.ts): a simple body where the player was.
 * To be replaced by `createCleaner` from there, which has the same shape.
 */
import { CapsuleGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { STAND_POSITION } from '../camera/pose.ts';
import { merge } from '../scene/geo.ts';
import type { Player } from './player.ts';

export interface Figure {
  group: Object3D;
  visible: boolean;
  /** After the shown player's step, or its seek. */
  step(dt: number, player: Player): void;
  apply(alpha: number): void;
  /** Takes the present pose at once, after a jump in time. */
  cut(): void;
}

function painted(g: BufferGeometry, hex: number): BufferGeometry {
  const { r, g: green, b } = new Color(hex);
  const colour = Array.from({ length: g.getAttribute('position').count }, () => [r, green, b]).flat();
  g.setAttribute('color', new Float32BufferAttribute(colour, 3));
  return g;
}

export function createCleaner(_crewMaterial?: Material): Figure {
  const mesh = new Mesh(
    merge([painted(new CapsuleGeometry(0.2, 0.75, 4, 10).translate(0, 0.62, 0), 0x2b4a7a), painted(new SphereGeometry(0.15, 12, 8).translate(0, 1.38, 0), 0xe8c020)]),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  );
  mesh.name = 'cleaner';
  mesh.castShadow = true;
  mesh.visible = false;
  const now = [0, 0, 0];
  const before = [0, 0, 0];
  return {
    group: mesh,
    get visible() {
      return mesh.visible;
    },
    set visible(value: boolean) {
      mesh.visible = value;
    },
    step(_dt, player) {
      const { stance } = player;
      const on = stance.at === 'hood' ? 1 : stance.at === 'jumping' ? (stance.to === 'hood' ? stance.progress : 1 - stance.progress) : 0;
      for (let i = 0; i < 3; i++) before[i] = now[i]!;
      now[0] = STAND_POSITION.x * (1 - on);
      now[1] = 0.75 * on + 0.4 * Math.sin(Math.PI * on);
      now[2] = STAND_POSITION.z * (1 - on) - 1.75 * on;
    },
    apply(alpha) {
      mesh.position.set(before[0]! + (now[0]! - before[0]!) * alpha, before[1]! + (now[1]! - before[1]!) * alpha, before[2]! + (now[2]! - before[2]!) * alpha);
    },
    cut() {
      for (let i = 0; i < 3; i++) before[i] = now[i]!;
    },
  };
}
