import type { BufferGeometry } from 'three';
import { WELL, WIPER, YELLOW, assembleCar, trim, wiper } from '../car.ts';
import type { Car, CarParts } from '../car.ts';
import { box, ribbon } from '../geo.ts';
import { FRONT_AXLE, REAR_AXLE, hub } from '../wheels.ts';
import { GLASS_LIFT, glassPoint, sealOutline } from '../windscreen.ts';
import { bodywork, shadows, unlit } from './body.ts';
import { createGt3Livery, createGt3Roughness } from './livery.ts';
import { piece, shape } from './pieces.ts';

/*
 * The GT3: a rear-engined coupe with a sloping hood between two raised lamps, a roof over an upright cabin, and a large
 * wing on two necks. Its body is a packed mesh of our own (`body.bin`); the windscreen, the driver and the tyres are
 * built in code as for every class.
 */

/** Bare carbon, bluish: the sun and the lamps give it a warm sheen. */
const CARBON = 0x0f171d;
const LAMP_BOWL = 0x2b3439;
const STEEL = 0x8fa0a6;

/** Under the edge of the glass, as on the other cars (`glassSeal`): a wall and a narrow black rim, so no pale line shows. */
function underGlass(): BufferGeometry[] {
  const row = (grow: number, lift: number) => sealOutline(grow).map(([s, t]) => {
    const p = glassPoint(s, t, lift);
    return [p.x, p.y, p.z] as [number, number, number];
  });
  return [ribbon(row(0, GLASS_LIFT + 0.002), row(0, GLASS_LIFT - 0.004)), ribbon(row(0, GLASS_LIFT - 0.004), row(-0.016, GLASS_LIFT - 0.004))].map((g) => {
    // Down, away from the lamps: their sheen would turn the black beige under the dirt.
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0);
    return trim(g, WIPER);
  });
}

function trimmings(): BufferGeometry[] {
  const parts = [
    ...['splitter', 'canard', 'skirt', 'diffuser', 'endplate', 'mount', 'handle', 'mirrorGlass'].map((name) => piece(name, name === 'mirrorGlass' ? STEEL : CARBON)),
    ...['duct', 'radiator', 'floor'].map((name) => unlit(piece(name, WELL))),
    ...['grille', 'louvre'].map((name) => piece(name, WELL)),
    // The wing: carbon with a yellow edge at the back.
    piece('wing', CARBON),
    piece('exhaust', 0x565d61),
    piece('filler', 0x2a3236),
    piece('pins', STEEL),
    piece('jack', STEEL),
    piece('aerial', WELL),
    piece('strap', YELLOW),
    piece('tailHousing', WELL),
    piece('lamp', LAMP_BOWL),
    shadows(),
    ...underGlass(),
    ...wiper(0.06),
  ];
  for (const side of [-1, 1] as const) parts.push(...hub(FRONT_AXLE, side), ...hub(REAR_AXLE, side));
  return parts;
}

/** What is seen of the cabin through the glass: walls, dashboard, cage, net and the box beside the driver. */
function cabin(): BufferGeometry[] {
  /** As dark as the prototypes' cockpits: the lamps of the box reach in here without shadows. */
  // The ends of the cage in the dashboard are as dark as that.
  const part = (name: string, hex: number) => piece(name, hex, (light, [, y, z]) => (name === 'cage' && y < 0.86 && z < -0.6 ? 0.04 : 0.38) * (0.12 + 0.88 * light) * (0.35 + 0.65 * Math.min(1, Math.max(0, (y - 0.2) / 0.6))));
  const parts = [part('cabin', 0x232a2f), part('dash', 0x171d20), part('cage', 0x9aa5a9), part('net', 0x5d686e), part('equipment', 0x6a7479)];
  // Below the dashboard, out to the doors: no ground beside it.
  parts.push(trim(box(1.8, 0.02, 0.42, 0, 0.7, -0.81), 0x07090a));
  // The bulkhead before the engine, up to the rear window.
  parts.push(trim(box(1.5, 0.6, 0.02, 0, 0.72, 0.98), 0x07090a));
  return parts.map((g) => g.toNonIndexed());
}

/** White lamps, and amber lights at the back. */
function lamps(): CarParts['lamps'] {
  return [
    { geometry: shape('led'), hex: 0xfff3dc },
    { geometry: shape('tail'), hex: 0xffb030 },
    { geometry: shape('rain'), hex: 0xffb030 },
  ];
}

export function buildGt3(): Car {
  return assembleCar({
    body: bodywork(),
    map: createGt3Livery(),
    roughnessMap: createGt3Roughness(),
    trim: trimmings(),
    lamps: lamps(),
    shaded: true,
    rim: piece('rim', 0x3a4247),
    cabin: cabin(),
  });
}

