/*
 * The trophies of the career: the player's spray bottle on a plinth between two branches of laurel, in three metals. They
 * are drawn as pictures by a renderer of their own. Not a part of the built game: `tools/draw-trophies.mjs` makes the files in
 * `src/ui/trophies/` with it.
 */
import { ACESFilmicToneMapping, AmbientLight, BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoToneMapping, PMREMGenerator, PerspectiveCamera, Scene, Shape, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer } from 'three';
import type { BufferGeometry } from 'three';
import type { Metal } from '../career/career.ts';
import type { Look } from '../ui/trophies.ts';

const METAL: Readonly<Record<Metal, number>> = { bronze: 0xc48c52, silver: 0xd3dadd, gold: 0xffc23a };

type Point = readonly [number, number];

/** A line with its corners rounded. */
function round(points: readonly Point[], radius: number): Point[] {
  const out: Point[] = [];
  points.forEach((p, i) => {
    const [a, b] = [points[i - 1], points[i + 1]];
    if (!a || !b) return void out.push(p);
    const cut = (q: Point): Point => {
      const k = Math.min(0.45, radius / Math.hypot(q[0] - p[0], q[1] - p[1]));
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    };
    const [from, to] = [cut(a), cut(b)];
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      const at = (c: 0 | 1) => (1 - t) ** 2 * from[c] + 2 * t * (1 - t) * p[c] + t * t * to[c];
      out.push([at(0), at(1)]);
    }
  });
  return out;
}

const vectors = (points: readonly Point[]) => points.map(([x, y]) => new Vector2(x, y));
const lathe = (points: readonly Point[], radius: number) => new LatheGeometry(vectors(round(points, radius)), 64);

/** A plate with rounded edges; `curved`: its outline runs smoothly through the points. */
function slab(points: readonly Point[], depth: number, bevel: number, curved = false): ExtrudeGeometry {
  const shape = new Shape();
  const first = points[0]!;
  if (curved) {
    shape.moveTo(...first);
    shape.splineThru(vectors([...points.slice(1), first]));
  } else shape.setFromPoints(vectors(round([points.at(-1)!, ...points, first], 0.05).slice(1, -1)));
  const inner = depth - 2 * bevel;
  return new ExtrudeGeometry(shape, { depth: inner, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 24 }).translate(0, 0, -inner / 2);
}

function drop(): ExtrudeGeometry {
  const r = 0.13;
  const points = Array.from({ length: 28 }, (_, i): Point => {
    const a = (i / 28) * Math.PI * 2;
    const up = Math.max(0, Math.cos(a));
    return [Math.sin(a) * r * (1 - 0.55 * up ** 1.5), Math.cos(a) * r + 0.75 * r * up ** 3];
  });
  return slab(points, 0.05, 0.015, true);
}

function leaf(length: number): ExtrudeGeometry {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(length * 0.38, length * 0.45, 0, length);
  shape.quadraticCurveTo(-length * 0.38, length * 0.45, 0, 0);
  return new ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 12 });
}

/** The laurels stay low, so that trigger and nozzle stand clear. A small picture has fewer and larger leaves. */
const LARGE = { rx: 0.68, ry: 0.72, from: 0.26, sweep: 1.35, leaves: 7, size: 0.29, spread: 0.6, twig: 0.018 };
const SMALL = { rx: 0.7, ry: 0.7, from: 0.45, sweep: 1.1, leaves: 4, size: 0.42, spread: 0.58, twig: 0.03 };

/** `userData.id` tells the parts between which an outline has a line. */
export function buildTrophy(metal: Metal, small = false): Group {
  const trophy = new Group();
  const bottle = new Group();
  bottle.rotation.y = 0.32;
  trophy.add(bottle);
  const shiny = new MeshStandardMaterial({ color: METAL[metal], metalness: 1, roughness: 0.18 });
  const satin = new MeshStandardMaterial({ color: new Color(METAL[metal]).multiplyScalar(0.86), metalness: 1, roughness: 0.4 });
  const black = new MeshStandardMaterial({ color: 0x11181c, metalness: 0.1, roughness: 0.28 });
  const teal = new MeshStandardMaterial({ color: 0x0c8a90, metalness: 0.2, roughness: 0.25 });
  let id = 0;
  const add = (into: Group, geometry: BufferGeometry, material: MeshStandardMaterial, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.userData.id = ++id;
    into.add(mesh);
    return mesh;
  };

  const plinth = add(bottle, lathe([[0, 0], [0.5, 0], [0.5, 0.2], [0.42, 0.24], [0, 0.24]], 0.03), black);
  const band = add(bottle, new CylinderGeometry(0.508, 0.508, 0.05, 64), shiny, 0, 0.1);
  for (const part of [plinth, band]) part.scale.set(1.12, 1, 1.12);
  const body = add(bottle, lathe([[0, 0.24], [0.33, 0.24], [0.36, 0.3], [0.36, 0.8], [0.34, 0.95], [0.24, 1.12], [0.135, 1.22], [0.135, 1.3], [0, 1.3]], 0.07), shiny);
  body.scale.z = 0.72;
  for (const y of [0.42, 0.84]) {
    const ring = add(bottle, new TorusGeometry(0.361, 0.012, 10, 72), satin, 0, y);
    ring.rotation.x = Math.PI / 2;
    ring.scale.y = 0.72;
  }
  add(bottle, drop(), teal, 0, 0.6, 0.262);
  add(bottle, new CylinderGeometry(0.175, 0.185, 0.13, 20, 1), satin, 0, 1.32);
  // The head, seen from the side, the nozzle to the left, the trigger below it.
  add(bottle, slab([[0.15, 1.38], [0.26, 1.5], [0.4, 1.63], [0.42, 1.72], [0.3, 1.77], [-0.3, 1.77], [-0.36, 1.73], [-0.36, 1.6], [-0.3, 1.56], [-0.12, 1.55], [-0.1, 1.38]], 0.24, 0.05), shiny);
  add(bottle, new CylinderGeometry(0.075, 0.095, 0.14, 24), satin, -0.44, 1.665).rotation.z = Math.PI / 2;
  add(bottle, slab([[-0.13, 1.57], [-0.22, 1.57], [-0.25, 1.43], [-0.31, 1.3], [-0.4, 1.17], [-0.43, 1.12], [-0.37, 1.1], [-0.27, 1.2], [-0.19, 1.34], [-0.14, 1.46]], 0.13, 0.025, true), satin);

  const { rx, ry, from, sweep, leaves, size, spread, twig } = small ? SMALL : LARGE;
  const laurel = ++id;
  for (const side of [-1, 1]) {
    const at = (t: number) => {
      const a = -Math.PI / 2 + side * (from + t * sweep);
      return new Vector3(Math.cos(a) * rx, 0.98 + Math.sin(a) * ry, 0.06);
    };
    const heading = (t: number) => {
      const [p, q] = [at(t - 0.01), at(t + 0.01)];
      return Math.atan2(q.y - p.y, q.x - p.x) - Math.PI / 2;
    };
    const grow = (geometry: BufferGeometry, material: MeshStandardMaterial, x = 0, y = 0, z = 0) => {
      const mesh = add(trophy, geometry, material, x, y, z);
      mesh.userData.id = laurel;
      return mesh;
    };
    grow(new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => at(i / 11))), 50, twig, 8), satin);
    for (let i = 0; i < leaves; i++) {
      for (const out of [-1, 1]) {
        const t = 0.04 + (i / leaves) * 0.94;
        const { x, y, z } = at(t);
        const mesh = grow(leaf(size * (1 - (0.3 * i) / leaves)), out > 0 ? shiny : satin, x, y, z + 0.01 * out);
        mesh.rotation.z = heading(t) + out * spread;
        mesh.rotateX(-0.22);
      }
    }
    grow(leaf(size * 0.75), shiny, ...at(1).toArray()).rotation.z = heading(1);
  }
  return trophy;
}

/** Bright strips in a dark hall: what the metal shows. */
function studio(): Scene {
  const scene = new Scene();
  scene.background = new Color(0x1a2126);
  const lamp = (w: number, h: number, x: number, y: number, z: number, light: number, hex = 0xffffff) => {
    const mesh = new Mesh(new BoxGeometry(w, h, 0.1), new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(light) }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  lamp(2.4, 7, -5, 2, 3.5, 5);
  lamp(1, 7, 5.5, 1, 2.5, 7, 0xdff1ff);
  lamp(7, 3, 0, 7, 1, 4);
  lamp(3, 5, 3, 2, -6, 3);
  lamp(12, 2, 0, -1.5, 7, 0.5, 0xffe6c0);
  lamp(5, 3.4, 3.4, 2.6, 6.5, 1.1);
  lamp(3, 4, -1.8, 1.5, 7, 0.8);
  lamp(16, 3, 0, -6, 0, 0.35);
  return scene;
}

/** Frees what a scene of ours has on the graphics. */
function free(scene: Scene): void {
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    (o.geometry as BufferGeometry).dispose();
    (o.material as MeshStandardMaterial).dispose();
  });
}

function canvas(size: number) {
  const element = document.createElement('canvas');
  element.width = element.height = size;
  return { element, pen: element.getContext('2d', { willReadFrequently: true })! };
}

/** The lines between the parts and around them, out of a picture in which each part has a green of its own. */
function lines(source: HTMLCanvasElement, size: number, width: number): HTMLCanvasElement {
  const { element, pen } = canvas(size);
  pen.drawImage(source, 0, 0);
  const { data } = pen.getImageData(0, 0, size, size);
  pen.clearRect(0, 0, size, size);
  pen.fillStyle = '#fff';
  const part = (i: number) => (data[i * 4 + 3]! < 128 ? 0 : data[i * 4 + 1]!);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      const here = part(i);
      if (Math.abs(here - part(i + 1)) <= 3 && Math.abs(here - part(i + size)) <= 3) continue;
      pen.beginPath();
      pen.arc(x, y, width / 2, 0, 7);
      pen.fill();
    }
  }
  return element;
}

/** Pictures of the trophies, `size` pixels wide and high, as addresses for images. The colour picture is drawn larger and made smaller. */
export function trophyPictures(looks: readonly Look[], size: number): string[] {
  const small = size < 200;
  const drawn = Math.round(size * (small ? 3 : 1.5));
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(drawn, drawn, false);
    renderer.toneMappingExposure = 1.05;
    const hall = studio();
    const maps = new PMREMGenerator(renderer);
    const reflections = maps.fromScene(hall, 0.02);
    free(hall);
    const camera = new PerspectiveCamera(20, 1, 0.1, 50);
    camera.position.set(0, 1.65, 5.8);
    camera.lookAt(0, 0.85, 0);
    const pictures = looks.map((look) => {
      const outline = look === 'outline';
      const scene = new Scene();
      scene.environment = reflections.texture;
      const trophy = buildTrophy(outline ? 'silver' : look, small);
      trophy.rotation.y = 0.12;
      const key = new DirectionalLight(0xffffff, 1.6);
      key.position.set(-2, 4, 4);
      scene.add(trophy, key, new AmbientLight(0xffffff, 0.3));
      if (outline) {
        trophy.traverse((o) => {
          if (o instanceof Mesh) o.material = new MeshBasicMaterial({ color: new Color().setRGB(0, (((o.userData.id as number) * 37) % 251 + 5) / 255, 1, 'srgb') });
        });
      }
      renderer.toneMapping = outline ? NoToneMapping : ACESFilmicToneMapping;
      renderer.render(scene, camera);
      free(scene);
      const { element, pen } = canvas(size);
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(outline ? lines(renderer.domElement, drawn, (drawn / 52) * 1.3) : renderer.domElement, 0, 0, size, size);
      return element.toDataURL('image/webp', 0.88);
    });
    reflections.dispose();
    maps.dispose();
    return pictures;
  } finally {
    renderer.dispose();
    // The browser allows only so many of these at a time.
    renderer.forceContextLoss();
  }
}
