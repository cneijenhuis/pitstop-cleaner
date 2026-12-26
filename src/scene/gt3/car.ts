import type { BufferGeometry } from 'three';
import { WELL, WIPER, YELLOW, assembleCar, trim, wiper } from '../car.ts';
import type { Car, CarParts } from '../car.ts';
import { box, prism, ribbon } from '../geo.ts';
import { FRONT_AXLE, REAR_AXLE, hub } from '../wheels.ts';
import { GLASS_LIFT, glassPoint, sealOutline } from '../windscreen.ts';
import { bodywork, shadows } from './body.ts';
import { createGt3Livery, createGt3Roughness } from './livery.ts';
import { piece, shape } from './pieces.ts';

/*
 * The GT3: a rear-engined coupe with a sloping hood between two raised lamps, a roof over an upright cabin, and a large
 * wing on two necks. Its body is a packed mesh of our own (`body.bin`); the windscreen, the driver and the tyres are
 * built in code as for every class.
 */

/** Bare carbon, bluish: the sun and the lamps give it a warm sheen. */
const CARBON = 0x0f171d;
const LAMP_BOWL = 0x56646b;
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

/** Yellow along the foot of the end plates, outside: the wing is as much the team's as on the other cars. */
const plates = () => [-1, 1].flatMap((s) => [box(0.003, 0.05, 0.36, s * 1.0025, 1.135, 2.215), box(0.003, 0.012, 0.36, s * 1.0025, 1.18, 2.215)].map((g) => trim(g, YELLOW)));

/** The side and rear windows from inside: tinted, or the bright ground beside the car shows behind the dirt. */
function tint(): BufferGeometry {
  const g = piece('pane', 0x1a252b, (_, [, y]) => 0.35 + 0.65 * Math.min(1, Math.max(0, (y - 0.82) / 0.35)));
  const at = g.index!;
  for (let i = 0; i < at.count; i += 3) {
    const b = at.getX(i + 1);
    at.setX(i + 1, at.getX(i + 2));
    at.setX(i + 2, b);
  }
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

function trimmings(): BufferGeometry[] {
  const parts = [
    ...['splitter', 'canard', 'skirt', 'diffuser', 'endplate', 'mount', 'handle', 'mirrorGlass'].map((name) => piece(name, name === 'mirrorGlass' ? STEEL : CARBON)),
    ...['grille', 'louvre'].map((name) => piece(name, WELL)),
    // The wing: carbon with a yellow edge at the back.
    piece('wing', CARBON),
    piece('exhaust', 0x565d61),
    // Further forward than on the real car: at z 0.45 the fuel man reaches it beside the rear pair.
    piece('filler', 0x2a3236).translate(0, 0.01, -0.17),
    piece('pins', 0x171f24),
    piece('jack', STEEL),
    piece('aerial', WELL),
    piece('strap', YELLOW),
    piece('tailHousing', WELL),
    piece('lamp', LAMP_BOWL),
    ...plates(),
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
  // The bulkhead before the engine, down to the floor and narrow enough to stay under the quarter windows and the roof.
  parts.push(trim(prism([[-0.6, 0.1], [0.6, 0.1], [0.6, 0.42], [0.7, 0.42], [0.7, 0.8], [0.5, 0.9], [0.44, 1.02], [-0.44, 1.02], [-0.5, 0.9], [-0.7, 0.8], [-0.7, 0.42], [-0.6, 0.42]], 'z', 0.97, 0.99), 0x07090a), tint());
  // The doors from inside, up to the windows: the bodywork is only drawn from outside.
  for (const s of [-1, 1]) parts.push(trim(prism([[0.9, 0.2], [0.91, 0.2], [0.91, 0.7], [0.855, 0.835], [0.845, 0.835], [0.9, 0.7]].map(([x, y]) => [s * x!, y!] as [number, number]), 'z', -0.5, 0.97), 0x0b1013));
  return parts.map((g) => g.toNonIndexed());
}

/** White lamps, and amber lights at the back; and all that is black, as nothing here takes light. */
function lamps(): CarParts['lamps'] {
  return [
    { geometry: shape('led'), hex: 0xfff3dc },
    { geometry: shape('tail'), hex: 0xffb030 },
    { geometry: shape('rain'), hex: 0xffb030 },
    { geometry: shadows(), hex: 0x010203 },
    ...['duct', 'radiator', 'floor'].map((name) => ({ geometry: shape(name), hex: name === 'radiator' ? 0x05080a : 0x010203 })),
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

