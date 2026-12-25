import { Bone, DetachedBindMode, Matrix4, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';

/*
 * Many moving parts in one mesh, and so in one draw call: every vertex follows a bone (or two), and the bones
 * are placed directly in the world, without a tree of nodes. A mirrored parent of the mesh mirrors the whole of it.
 */

export interface BoneMesh {
  mesh: SkinnedMesh;
  /** Matrix elements of each bone (column by column). Write the first three rows. */
  bones: ArrayLike<number[]>;
}

/** `origins`: where each bone lies while the geometry is as built (without a turn). */
export function boneMesh(name: string, geometry: BufferGeometry, material: MeshStandardMaterial, origins: readonly (readonly [number, number, number])[]): BoneMesh {
  const bones = origins.map(([x, y, z]) => {
    const b = new Bone();
    b.matrixAutoUpdate = false;
    b.matrixWorldAutoUpdate = false;
    b.matrixWorld.makeTranslation(x, y, z);
    return b;
  });
  const mesh = new SkinnedMesh(geometry, material);
  mesh.name = name;
  mesh.bind(new Skeleton(bones, origins.map(([x, y, z]) => new Matrix4().makeTranslation(-x, -y, -z))), new Matrix4());
  // Otherwise the mesh's own place, and so its parents', would be taken out of the bones' again.
  mesh.bindMode = DetachedBindMode;
  // The parts are spread over the whole box and beyond.
  mesh.frustumCulled = false;
  mesh.boundingSphere = new Sphere(new Vector3(), Infinity);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, bones: bones.map((b) => b.matrixWorld.elements as unknown as number[]) };
}

/** Places a bone: origin `o`, and its axes x, y and z as columns. */
export function setBone(m: number[], ox: number, oy: number, oz: number, xx: number, xy: number, xz: number, yx: number, yy: number, yz: number, zx: number, zy: number, zz: number): void {
  m[0] = xx; m[1] = xy; m[2] = xz;
  m[4] = yx; m[5] = yy; m[6] = yz;
  m[8] = zx; m[9] = zy; m[10] = zz;
  m[12] = ox; m[13] = oy; m[14] = oz;
}

/** Shrinks a bone to a point: its parts disappear. */
export function hideBone(m: number[]): void {
  setBone(m, 0, -5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
}
