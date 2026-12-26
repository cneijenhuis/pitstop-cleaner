import { Mesh, SkinnedMesh, Texture } from 'three';
import type { MeshStandardMaterial, Object3D } from 'three';
import { GT3 } from '../cars/gt3.ts';
import { HYPERCAR } from '../cars/hypercar.ts';
import { LMP2 } from '../cars/lmp2.ts';
import type { CarShape, ClassId } from '../cars/shape.ts';
import { buildCar } from './car.ts';
import type { Car } from './car.ts';
import { buildGt3 } from './gt3/car.ts';
import { loadGt3 } from './gt3/data.ts';
import { buildHypercar } from './hypercar/car.ts';

/*
 * The classes: the measures of each car and what builds it. Crew, player, replay and round read the measures and
 * know no class by name.
 */
export interface CarClass {
  shape: CarShape;
  /** The car with all it shows. Only to be called while its shape is the current one (see `cars/current.ts`). */
  build(): Car;
  /** Fetches what `build` needs besides the code, if it needs anything: a car is built at once. Null when it is there. */
  load?(): Promise<void> | null;
}

/** The classes that are offered, in the order of the menu: GT3, LMP2, Hypercar. One is here once its car is built. */
export const CLASSES: readonly CarClass[] = [
  { shape: GT3, build: buildGt3, load: loadGt3 },
  { shape: LMP2, build: buildCar },
  { shape: HYPERCAR, build: buildHypercar },
];

export function classOf(id: ClassId, classes: readonly CarClass[] = CLASSES): CarClass {
  const found = classes.find((c) => c.shape.id === id);
  if (!found) throw new Error(`no car of the class ${id}`);
  return found;
}

/**
 * Frees all that a car has on the graphics chip. The reflection maps (`envMap`) stay: they are the scene's, and serve
 * the next car too.
 */
export function disposeCar(car: Car): void {
  const free = (root: Object3D): void => {
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      if (o instanceof SkinnedMesh) o.skeleton.dispose();
      o.geometry.dispose();
      for (const material of [o.material].flat() as MeshStandardMaterial[]) {
        for (const [name, value] of Object.entries(material)) if (name !== 'envMap' && value instanceof Texture) value.dispose();
        material.dispose();
      }
    });
  };
  free(car.group);
  // The wheels are placed in the world, outside the car's group.
  free(car.wheels.mesh);
}
