/*
 * The plain body of the rough GT3 (see `cars/gt3-rough.ts`): a few lofts and boxes, one colour. Imported by tests and
 * tools alone.
 */
import { DataTexture, SRGBColorSpace } from 'three';
import type { BufferGeometry } from 'three';
import { FRONT_AXLE, REAR_AXLE } from './wheels.ts';
import { CANOPY_START, canopyProfile, inGlass } from './canopy.ts';
import { CARBON, assembleCar, glassSeal, mergeAll, surface, trim } from './car.ts';
import type { Car } from './car.ts';
import { cutHole } from './cut.ts';
import { box } from './geo.ts';
import { hoodSection } from './hood.ts';
import { archBottom, loft, samples, sectionProfile } from './loft.ts';
import type { LoftStation, P2 } from './loft.ts';

const skin = (stations: LoftStation[]): BufferGeometry => {
  const d = loft(stations, { half: 18, capStart: true, capEnd: true });
  return surface(d.positions, d.uvs, d.indices);
};

/** A rounded rectangle in section, from `yb` to `yt`, `hw` to either side. */
const slab = (yb: number, yt: number, hw: number, n = 6): P2[] => sectionProfile({ hw, yt, yb, ym: (yt + yb) / 2, n, nb: n, cx: 0 }, 36);

export function buildGt3Rough(): Car {
  // The hood between the arches, ending just behind the foot of the glass.
  const hood = skin(samples(-2.375, -0.3, 0.08).map((z) => ({ z, cx: 0, profile: sectionProfile(hoodSection(z), 36) })));
  // The arches and flanks, one along each side.
  const front = archBottom(FRONT_AXLE.z, FRONT_AXLE.y, 0.4, 0.14);
  const rear = archBottom(REAR_AXLE.z, REAR_AXLE.y, 0.41, 0.14);
  const top = (z: number) => {
    const keys: P2[] = [[-2.375, 0.48], [-2.2, 0.66], [-1.75, 0.82], [-1.36, 0.86], [-0.8, 0.82], [0, 0.8], [0.8, 0.86], [1.31, 0.96], [1.9, 0.95], [2.375, 0.86]];
    const i = Math.max(1, keys.findIndex((k) => k[0] >= z));
    const [a, b] = [keys[i - 1]!, keys[i]!];
    return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
  };
  const flank = (side: 1 | -1) => skin(samples(-2.33, 2.36, 0.07).map((z) => ({ z, cx: side * 0.83, profile: slab(Math.max(front.at(z), rear.at(z)), top(z), 0.19) })));
  const floor = box(1.5, 0.08, 3.9, 0, 0.18, 0.15);
  const deck = skin(samples(1.55, 2.36, 0.1).map((z) => ({ z, cx: 0, profile: slab(0.3, 0.9, 0.68) })));
  const face = box(1.4, 0.24, 0.1, 0, 0.3, -2.31);
  // The cabin with the hole for the glass.
  const d = loft(samples(CANOPY_START, 1.9, 0.07).map((z) => ({ z, cx: 0, profile: canopyProfile(z) })), { half: 22, capStart: false, capEnd: true });
  const cabin = cutHole(cutHole(surface(d.positions, d.uvs, d.indices), [(_, y) => 0.8 - y]), inGlass);
  const body = [hood, flank(1), flank(-1), deck, cabin];
  const paint = new DataTexture(new Uint8Array([40, 160, 165, 255]), 1, 1);
  paint.colorSpace = SRGBColorSpace;
  paint.needsUpdate = true;
  const rough = new DataTexture(new Uint8Array([120, 120, 120, 255]), 1, 1);
  rough.needsUpdate = true;
  const carbon = (w: number, h: number, l: number, x: number, y: number, z: number) => trim(box(w, h, l, x, y, z), CARBON);
  return assembleCar({
    body: mergeAll(body),
    map: paint,
    roughnessMap: rough,
    trim: [
      trim(glassSeal(), CARBON),
      trim(floor, CARBON),
      trim(face, CARBON),
      carbon(2.0, 0.035, 0.3, 0, 0.11, -2.27),
      carbon(1.8, 0.035, 0.26, 0, 1.24, 2.14),
      carbon(0.04, 0.34, 0.12, 0.45, 1.07, 2.15),
      carbon(0.04, 0.34, 0.12, -0.45, 1.07, 2.15),
      carbon(0.1, 0.1, 0.14, 0.93, 1.0, -0.12),
      carbon(0.1, 0.1, 0.14, -0.93, 1.0, -0.12),
    ],
    lamps: [1, -1].flatMap((s) => [
      { geometry: box(0.3, 0.06, 0.03, s * 0.72, 0.6, -2.3), hex: 0xfff3dc },
      { geometry: box(0.3, 0.05, 0.02, s * 0.78, 0.82, 2.37), hex: 0xffb030 },
    ]),
  });
}
