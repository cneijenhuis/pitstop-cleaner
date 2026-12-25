import { onShape } from '../cars/current.ts';
import type { Field } from './cut.ts';
import { track } from './loft.ts';
import type { P2 } from './loft.ts';
import { GLASS, coneAtZ, conePoint, glassPoint, glassTop } from './windscreen.ts';

/*
 * The bubble canopy: its outer surface, shared by the bodywork (`car.ts`) and the inside of the cockpit
 * (`cockpit.ts`), and the opening for the windscreen. Pure: no Three.js.
 */

/** Canopy behind the glass: roof line, half width at the belt and the squareness of the roof. */
let roofTop: (z: number) => number;
let roofWidth: (z: number) => number;
let roofPower: (z: number) => number;
/** Height at which the canopy's sides run into the deck; it sinks with the tail. */
const roofBase = (z: number) => Math.min(roofDeck, roofTop(z) - 0.1);
let roofDeck: number;
/** Half width of the cabin at the deck beside the glass, where the shape gives it. */
let flank: ((z: number) => number) | undefined;
export let CANOPY_START: number;
/** Distance behind the glass over which the cone under it blends into the roof. */
const ROOF_BLEND = 0.3;

/** The same few sections are asked for thousands of times while cutting the opening: keep them. */
const profiles = new Map<number, P2[]>();

/**
 * Half-profile of the canopy at z. Under the glass it follows the glass surface exactly; behind the
 * upper edge it blends smoothly into the roof sections.
 * The result is shared: do not change it.
 */
export function canopyProfile(z: number): P2[] {
  let p = profiles.get(z);
  if (!p) profiles.set(z, (p = profileAt(z)));
  return p;
}

/** Computes the section that `canopyProfile` keeps. */
function profileAt(z: number): P2[] {
  const base = roofBase(z);
  const top: P2[] = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const phi = ((Math.PI / 2) * i) / N;
    const m = Math.max(0.4, coneAtZ(phi, z));
    const c = conePoint(phi, m);
    const past = Math.min(1, Math.max(0, ((glassTop(Math.min(phi, 1.2)) - m) * GLASS.apex) / ROOF_BLEND));
    const w = past * past * (3 - 2 * past);
    if (flank) {
      // Below the side edge of the glass the flank leans out, or the cabin would have a waist behind it.
      const t = Math.min(1, Math.max(0, (phi - GLASS.phiBottom) / (Math.PI / 2 - GLASS.phiBottom)));
      c.x += Math.max(0, flank(z) - c.x) * t * t * (3 - 2 * t);
    }
    const e = 2 / roofPower(z);
    const rx = roofWidth(z) * Math.sin(phi) ** e;
    const ry = base + (roofTop(z) - base) * Math.cos(phi) ** e;
    top.push([c.x + (rx - c.x) * w, c.y + (ry - c.y) * w]);
  }
  // Below the bubble the sides drop straight into the deck.
  const kept = top.filter((p) => p[1] > base - 0.06);
  const edge = (kept.length > 2 ? kept : top.slice(0, 3)).at(-1) as P2;
  const floor = Math.min(0.3, base - 0.1);
  return [[0, floor], [edge[0] + 0.004, floor], ...(kept.length > 2 ? kept : top.slice(0, 3)).reverse()];
}

/** Height of the canopy surface at (x, z); beside the canopy it falls off steeply. */
export function canopyHeight(x: number, z: number): number {
  const p = canopyProfile(z);
  const ax = Math.abs(x);
  for (let i = p.length - 1; i > 2; i--) {
    const a = p[i] as P2;
    const b = p[i - 1] as P2;
    if (ax <= b[0]) return a[1] + ((b[1] - a[1]) * (ax - a[0])) / (b[0] - a[0] || 1);
  }
  const edge = p[2] as P2;
  return edge[1] - (ax - edge[0]) * 40;
}

/** Edges of the glass seen from above: z of the lower and upper edge by |x|, |x| of the side edge by z. */
const steps = Array.from({ length: 33 }, (_, i) => i / 32);
const sorted = (keys: P2[]) => track(keys.sort((a, b) => a[0] - b[0]));
let lower: ReturnType<typeof sorted>;
let upper: ReturnType<typeof sorted>;
let side: ReturnType<typeof sorted>;
onShape(({ roof }) => {
  roofTop = track(roof.top);
  roofWidth = track(roof.width);
  roofPower = track(roof.power);
  roofDeck = roof.deck;
  flank = roof.flank && track(roof.flank);
  profiles.clear();
  CANOPY_START = GLASS.base.z + 0.01;
  lower = sorted(steps.map((k): P2 => { const p = glassPoint(k / 2, 0); return [p.x, p.z]; }));
  upper = sorted(steps.map((k): P2 => { const p = glassPoint(k / 2, 1); return [p.x, p.z]; }));
  side = sorted(steps.map((k): P2 => { const p = glassPoint(0, k); return [p.z, p.x]; }));
});

/** All positive for points of the canopy that lie under the glass. */
export const inGlass: Field[] = [
  (x, _, z) => z - lower(Math.abs(x)),
  (x, _, z) => upper(Math.abs(x)) - z,
  (x, _, z) => side(z) - Math.abs(x),
  (_, y) => y - 0.45,
];
