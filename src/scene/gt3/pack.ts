/*
 * Reads the packed mesh of the car's body, `body.bin`, written by `tools/pack-car.py` (which describes the format).
 * Pure: no Three.js.
 */

export interface PackedPart {
  /** Positions (metres, the car's axes) and normals, three numbers for each vertex. */
  positions: Float32Array;
  normals: Float32Array;
  /** How much sky each vertex sees, 0 to 1. */
  light: Float32Array;
  indices: Uint16Array;
}

export interface Pack {
  /** By name; both halves of a mirrored part. */
  parts: ReadonlyMap<string, PackedPart>;
  /** The edge of the opening for the windscreen in the car's left half, from the hood round to the roof. */
  opening: readonly (readonly [x: number, y: number, z: number])[];
}

interface Header {
  unit: number;
  parts: { name: string; mirror: boolean; vertices: number; triangles: number }[];
  opening: [number, number, number][];
}

export function unpack(file: ArrayBuffer): Pack {
  const view = new DataView(file);
  if (view.byteLength < 8 || view.getUint32(0) !== 0x50434d31) throw new Error('not a packed mesh');
  const start = 8 + view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, start - 8))) as Header;
  const count = head.parts.reduce((sum, p) => sum + p.vertices, 0);
  const bytes = new Uint8Array(file);
  let pos = start;
  let nor = start + count * 6;
  let sky = nor + count * 2;
  let at = sky + count;
  const parts = new Map<string, PackedPart>();
  for (const { name, mirror, vertices: n, triangles } of head.parts) {
    const both = mirror ? 2 : 1;
    const positions = new Float32Array(n * 3 * both);
    const normals = new Float32Array(n * 3 * both);
    const light = new Float32Array(n * both);
    const indices = new Uint16Array(triangles * 3 * both);
    for (let i = 0; i < n; i++, pos += 6, nor += 2) {
      for (let k = 0; k < 3; k++) positions[i * 3 + k] = view.getInt16(pos + k * 2, true) / head.unit;
      let x = view.getInt8(nor) / 127;
      let y = view.getInt8(nor + 1) / 127;
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) [x, y] = [(1 - Math.abs(y)) * Math.sign(x || 1), (1 - Math.abs(x)) * Math.sign(y || 1)];
      const l = Math.hypot(x, y, z);
      normals.set([x / l, y / l, z / l], i * 3);
      light[i] = bytes[sky++]! / 255;
    }
    for (let i = 0, next = 0; i < triangles * 3; i++) {
      let back = 0;
      for (let shift = 0, byte = 128; byte & 128; shift += 7) {
        byte = bytes[at++]!;
        back |= (byte & 127) << shift;
      }
      indices[i] = back ? next - back : next++;
    }
    if (mirror) {
      for (let i = 0; i < n; i++) {
        for (const a of [positions, normals]) a.set([-a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!], (n + i) * 3);
        light[n + i] = light[i]!;
      }
      // The other way round, or it would be seen from the inside.
      for (let i = 0; i < triangles * 3; i += 3) indices.set([indices[i]! + n, indices[i + 2]! + n, indices[i + 1]! + n], (triangles * 3) + i);
    }
    parts.set(name, { positions, normals, light, indices });
  }
  return { parts, opening: head.opening };
}
