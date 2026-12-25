import { CylinderGeometry, Group, PlaneGeometry } from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { boneMesh, setBone } from './bones.ts';
import { CLOTH_BONES, CLOTH_REACH } from './cleaner-pose.ts';
import { litCloth, markUnderside } from './cloth-light.ts';
import type { Recording } from '../replay/recording.ts';
import { cleanerTrack } from './cleaner-track.ts';
import type { CleanerMoves } from './cleaner-moves.ts';
import { cleanerMoves, newFigure, settle } from './cleaner-moves.ts';
import { BODY_BONES, BODY_ORIGINS, poseBody } from './crew-body.ts';
import { Shape, addBody } from './crew-shape.ts';
import type { Person } from './crew-shape.ts';
import { box, colored, cylinderY, limb } from './geo.ts';
import { newSurface, surfaceAt } from './glass-surface.ts';
import { TRIGGER_PIVOT, triggerTurn } from './hand-bottle.ts';
import { MIST_BURST, MIST_FLIGHT, createMist } from './mist.ts';
import { STEP } from '../engine/loop.ts';
import { SPRAY_RADIUS } from '../tools/values.ts';

/*
 * The cleaner as others see him, for the replay: a body like those of the crew, in their clothes and helmet, with
 * light shoulders, the bottle and the yellow cloth. One mesh; it is not visible unless a replay shows it.
 */

export const CLEANER: Person = { kit: 0, large: 1, broad: 1, helmet: 'full', shell: 2, cape: true, flatThumb: true };
export const BOTTLE = BODY_BONES;
export const TRIGGER = BOTTLE + 1;
export const CLOTH = TRIGGER + 1;

const WHITE = 0xe9edec;
const BLUE = 0x2f86c9;
const PALE = 0x8fcbe8;
const ACCENT = 0xf4b81c;


/** The bottle as in the player's hand, seen from further away (m, its base at 0, spraying along +x). */
function bottleGeometry(): BufferGeometry[] {
  const ring = (r0: number, y0: number, r1: number, y1: number, hex: number) => colored(cylinderY(r1, r0, y1 - y0, 0, (y0 + y1) / 2, 0, 12).scale(1.06, 1, 0.94), hex);
  return [
    ring(0.034, 0, 0.0365, 0.008, BLUE), ring(0.0365, 0.008, 0.0365, 0.1, BLUE), ring(0.0365, 0.1, 0.034, 0.124, PALE), ring(0.034, 0.124, 0.021, 0.152, PALE),
    ring(0.021, 0.152, 0.0168, 0.18, PALE), ring(0.0168, 0.18, 0.0168, 0.206, PALE), ring(0.0186, 0.205, 0.0186, 0.221, ACCENT), ring(0.015, 0.221, 0.015, 0.236, WHITE),
    colored(box(0.08, 0.026, 0.029, -0.002, 0.249, 0), WHITE), colored(limb([0.036, 0.255, 0], [0.058, 0.257, 0], 0.0085, 8), ACCENT),
  ];
}
/** Around its pivot, hanging down from it. */
const triggerGeometry = (): BufferGeometry[] => [
  colored(limb([0, 0.003, 0], [0.0065, -0.02, 0], 0.0065, 6), ACCENT),
  colored(limb([0.0065, -0.02, 0], [0.02, -0.0405, 0], 0.006, 6), ACCENT),
  colored(limb([0.02, -0.0405, 0], [0.0385, -0.048, 0], 0.005, 6), ACCENT),
];

/** Half the width of the cloth (m). */
const HALF = 0.096;

/** A folded cloth lying at y = 0, two sheets with a wavy edge between them; `n` faces along each side. */
function clothGeometry(n: number): BufferGeometry[] {
  const half = HALF;
  const sheet = (top: boolean): BufferGeometry => {
    const g = new PlaneGeometry(2 * half, 2 * half, n, n).rotateX(top ? -Math.PI / 2 : Math.PI / 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i) / half, p.getZ(i) / half];
      const edge = Math.max(Math.abs(x), Math.abs(z));
      // Rounded corners and an edge that is not straight.
      const pull = 1 - 0.09 * (x * z) ** 2 + 0.03 * Math.sin(7 * x + 2 * z) * edge ** 3 - 0.025 * Math.sin(6 * z - 3 * x) * edge ** 3;
      const fold = 0.0035 * Math.sin(5 * x + 3.5 * z) + 0.003 * Math.sin(8 * z - 4 * x + 1);
      p.setXYZ(i, x * pull * half, top ? (edge > 0.99 ? 0 : 0.013 + fold) : edge > 0.99 ? 0 : -0.004, z * pull * half);
    }
    g.computeVertexNormals();
    return colored(g, top ? ACCENT : 0xffd070);
  };
  return [sheet(true), sheet(false)];
}

/** What he needs of the player of a recorded stop. */
export interface Playing {
  /** Steps played. */
  readonly index: number;
  readonly recording: Recording;
}

/** `material`: that of the crew, of which he gets a copy for the light through his cloth. */
export function createCleaner(material: MeshStandardMaterial) {
  const shape = new Shape();
  addBody(shape, 0, CLEANER);
  for (const g of bottleGeometry()) shape.part(g, BOTTLE);
  for (const g of triggerGeometry()) shape.part(g, TRIGGER, false);
  // Each point of the cloth hangs between the four bones around it.
  const follow = (x: number, z: number) => {
    const at = (v: number) => {
      const k = Math.min(1.9999, Math.max(0, v / CLOTH_REACH + 1));
      return [Math.floor(k), k - Math.floor(k)] as const;
    };
    const [[i, u], [j, v]] = [at(x), at(z)];
    const bone = CLOTH + j * 3 + i;
    return [[bone, (1 - u) * (1 - v)], [bone + 1, u * (1 - v)], [bone + 3, (1 - u) * v], [bone + 4, u * v]] as const;
  };
  for (const g of clothGeometry(10)) shape.sheet(g, follow);
  // Its shadow: a small lid.
  shape.part(colored(new CylinderGeometry(0.07, 0.07, 0.004, 8).translate(0, 0.006, 0), ACCENT), CLOTH + 4);
  const origins = [...BODY_ORIGINS, [0, 0, 0], [0, 0, 0], ...Array.from({ length: CLOTH_BONES }, (_, k) => [((k % 3) - 1) * CLOTH_REACH, 0, (Math.floor(k / 3) - 1) * CLOTH_REACH])] as (readonly [number, number, number])[];
  const { geometry, seen } = shape.build();
  markUnderside(geometry, CLOTH, HALF);
  const { mesh, bones } = boneMesh('cleaner', geometry, litCloth(material), origins);
  geometry.setDrawRange(0, seen);
  const all = geometry.index!.count;
  mesh.onBeforeShadow = () => geometry.setDrawRange(seen, all - seen);
  mesh.onAfterShadow = () => geometry.setDrawRange(0, seen);

  const mist = createMist();
  const group = new Group();
  group.name = 'cleaner-group';
  group.visible = false;
  group.add(mesh, mist.points);
  const figure = newFigure();
  const wet = newSurface();

  /** Places the bottle by its frame, with its lever pulled, and the cloth by its nine. */
  function tools(): void {
    const { bottle: f, cloth: c, lift } = figure;
    const put = (bone: number, x: number, y: number, turn: number) => {
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      setBone(bones[bone]!, f[0]! + f[3]! * x + f[6]! * y, f[1]! + f[4]! * x + f[7]! * y + lift, f[2]! + f[5]! * x + f[8]! * y,
        f[3]! * cos + f[6]! * sin, f[4]! * cos + f[7]! * sin, f[5]! * cos + f[8]! * sin, f[6]! * cos - f[3]! * sin, f[7]! * cos - f[4]! * sin, f[8]! * cos - f[5]! * sin, f[9]!, f[10]!, f[11]!);
    };
    put(BOTTLE, 0, 0, 0);
    put(TRIGGER, TRIGGER_PIVOT[0] / 1000, TRIGGER_PIVOT[1] / 1000, triggerTurn(figure.pull));
    for (let k = 0; k < CLOTH_BONES; k++) {
      const i = k * 12;
      setBone(bones[CLOTH + k]!, c[i]!, c[i + 1]! + lift, c[i + 2]!, c[i + 3]!, c[i + 4]!, c[i + 5]!, c[i + 6]!, c[i + 7]!, c[i + 8]!, c[i + 9]!, c[i + 10]!, c[i + 11]!);
    }
  }

  /** The puff of a squirt, from the nozzle to where the glass gets wet. */
  function puff(time: number): void {
    const { squirt, nozzle, lift } = figure;
    mist.points.visible = squirt < MIST_BURST + MIST_FLIGHT;
    if (!mist.points.visible) return;
    surfaceAt(figure.wet.x, figure.wet.y, 0, wet);
    const u = mist.uniforms;
    const r = SPRAY_RADIUS / 1000;
    // Seen from further off than by the player.
    u.strength.value = 2.4;
    u.age.value = squirt;
    u.time.value = time % 100;
    u.nozzle.value.set(nozzle.x, nozzle.y + lift, nozzle.z);
    u.target.value.set(wet.px, wet.py + lift, wet.pz);
    u.up.value.set(wet.ux, wet.uy, wet.uz).multiplyScalar(r);
    u.right.value.set(wet.uy * wet.nz - wet.uz * wet.ny, wet.uz * wet.nx - wet.ux * wet.nz, wet.ux * wet.ny - wet.uy * wet.nx).multiplyScalar(r);
  }

  /** Poses him `step` fixed steps into a replay, whole or between two. */
  function pose(m: CleanerMoves, step: number): void {
    m.poseAt(step, figure);
    poseBody(bones, 0, figure.channels, figure.x, figure.z, figure.yaw, CLEANER.large);
    settle(figure, bones);
    const up = figure.floor + figure.lift;
    for (let i = 0; i < BODY_BONES; i++) bones[i]![13] = bones[i]![13]! + up;
    tools();
    puff(step * STEP);
  }

  let recording: Recording | null = null;
  /** His moves are those for a mirrored box. */
  let inMirror = false;
  let moves: CleanerMoves | null = null;
  let [before, now] = [0, 0];

  /** Works out all his moves in a recorded stop. `step` does it if need be; ahead of time it holds up no picture. */
  function prepare(next: Recording, mirrored = inMirror): void {
    if (next === recording && mirrored === inMirror) return;
    recording = next;
    inMirror = mirrored;
    moves = cleanerMoves(cleanerTrack(next, mirrored));
  }

  return {
    /** For the scene; not visible, and without a shadow, until the replay. */
    group,
    mesh,
    bones,
    figure,
    pose,
    get visible() {
      return group.visible;
    },
    set visible(on: boolean) {
      group.visible = on;
    },
    prepare,
    /** His moves in the stop that is prepared, for who has to know where he is (the cameras). */
    get moves(): CleanerMoves | null {
      return moves;
    },
    /** After each step of the player, or a leap of it. */
    step(_dt: number, player: Playing): void {
      if (player.recording !== recording) {
        prepare(player.recording);
        now = player.index;
      }
      before = now;
      now = player.index;
    },
    /** Draws him `alpha` of the way from the step before to the last one. */
    apply(alpha: number): void {
      if (moves) pose(moves, before + (now - before) * alpha);
    },
    /** After a cut: from the present moment on, with nothing left of the one before. */
    cut(): void {
      before = now;
    },
  };
}
export type Cleaner = ReturnType<typeof createCleaner>;
