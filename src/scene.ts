import {
  AmbientLight,
  BoxGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import type { CanvasSize } from './engine/sizing.ts';

/** Placeholder scene: a lit, rotating cube that proves the pipeline end to end. */
export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 4);

  const cube = new Mesh(new BoxGeometry(1.5, 1.5, 1.5), new MeshStandardMaterial({ color: 0x4a90d9 }));
  scene.add(cube);
  const sun = new DirectionalLight(0xffffff, 2.5);
  sun.position.set(2, 3, 4);
  scene.add(sun, new AmbientLight(0xffffff, 0.5));

  let prev = 0;
  let curr = 0;

  return {
    update(dt: number) {
      prev = curr;
      curr += dt * 0.8;
    },
    render(alpha: number) {
      const angle = prev + (curr - prev) * alpha;
      cube.rotation.set(angle * 0.7, angle, 0);
      renderer.render(scene, camera);
    },
    resize(size: CanvasSize) {
      renderer.setPixelRatio(size.pixelRatio);
      renderer.setSize(size.width, size.height, false);
      camera.aspect = size.aspect;
      // Keep the cube fully visible in portrait by widening the vertical field of view.
      camera.fov = size.aspect < 1 ? 50 / Math.max(size.aspect, 0.5) : 50;
      camera.updateProjectionMatrix();
    },
  };
}
