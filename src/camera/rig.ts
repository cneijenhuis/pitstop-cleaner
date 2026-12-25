import { PerspectiveCamera } from 'three';
import { CameraController, FOV_Y, fovFor } from './controller.ts';
import type { Glass } from './controller.ts';

/** Owns the PerspectiveCamera and applies the controller's pose to it every frame. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(FOV_Y, 1, 0.05, 400);
  readonly controller: CameraController;
  /** -1 where the box is on the left of the car: the controller's pose is mirrored into the world. */
  get side(): 1 | -1 {
    return this.controller.side;
  }
  set side(side: 1 | -1) {
    this.controller.side = side;
  }

  constructor(glass: Glass) {
    this.controller = new CameraController(glass);
    this.camera.rotation.order = 'YXZ';
    this.apply(1);
  }

  /** See `CameraController.frame`. */
  frame(glass: Glass): void {
    this.controller.frame(glass);
    this.apply(1);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.fov = fovFor(aspect);
    this.camera.updateProjectionMatrix();
    this.controller.setAspect(aspect);
  }

  update(dt: number): void {
    this.controller.update(dt);
  }

  /**
   * Place the camera for drawing; `alpha` interpolates between the last two fixed steps. `lift` is how high
   * the car stands: the player on it is that much higher.
   */
  apply(alpha: number, lift = 0): void {
    const p = this.controller.sample(alpha);
    this.camera.position.set(this.side * p.position.x, p.position.y + lift * this.controller.boarding(alpha), p.position.z);
    // Yaw 0 looks along +z (camera default is -z), a positive yaw turns right.
    this.camera.rotation.set(p.pitch, Math.PI - this.side * p.yaw, 0, 'YXZ');
  }
}
