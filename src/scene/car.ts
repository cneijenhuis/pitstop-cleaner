import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Uint16BufferAttribute,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, colored, cylinderY, prism, ribbon, sphere } from './geo.ts';
import { archBottom, loft, samples, sectionProfile, track } from './loft.ts';
import type { LoftStation, P2, Section } from './loft.ts';
import { PANELS, createLiveryTexture, panelUv, swatchUv } from './textures.ts';
import type { Panel, PanelName, Swatch, Waterline } from './textures.ts';
import { GLASS, buildWindscreen, glassNormal, glassPoint, glassPointAtZ } from './windscreen.ts';

/*
 * An original LMP2-class prototype (2017-generation proportions): 4.75 m long, 1.9 m wide, 1.05 m
 * high, 3.0 m wheelbase. Metres, y up, the nose points along -z. The bodywork is lofted from smooth
 * cross-sections; everything is merged into one mesh per material.
 */

/** Axles: z position, tyre radius and width, wheel centre x. */
export const FRONT_AXLE = { z: -1.375, r: 0.34, w: 0.29, x: 0.79 };
export const REAR_AXLE = { z: 1.625, r: 0.355, w: 0.31, x: 0.775 };
/** Height of the livery's waterline: dark grey below, team colours above. */
const WATERLINE = 0.33;
const LAMP_BOOST = 2.4;
/** Flat front face of the front fender pods, holding the headlights. */
const FENDER_FRONT_Z = -2.35;
const HEADLIGHT_Y = 0.29;

const CARBON = 0x15181a;
const TEAL_DARK = 0x0a4a52;
const YELLOW = 0xe0a410;
const TYRE = 0x111213;
const RIM = 0x737c80;
const DISC = 0x3a3f42;

type Keys = Partial<Record<keyof Section, P2[]>>;

/** Section at z from smooth tracks of each field. */
function sectionTrack(keys: Keys): (z: number) => Section {
  const t = Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, track(v as P2[])])) as Record<
    string,
    (z: number) => number
  >;
  const at = (k: keyof Section, z: number) => t[k]?.(z);
  return (z) => ({
    cx: at('cx', z) ?? 0,
    hw: at('hw', z) as number,
    hwb: at('hwb', z),
    yb: at('yb', z) as number,
    yt: at('yt', z) as number,
    ym: at('ym', z),
    n: at('n', z) ?? 3,
    nb: at('nb', z),
  });
}

interface Part {
  stations: LoftStation[];
  /** Livery panel, or a solid swatch. */
  paint: PanelName | Swatch;
  /** Mirror the girth (for the -x copy of a fender pod, so its livery mirrors too). */
  mirror?: boolean;
  half?: number;
  capStart?: boolean;
  capEnd?: boolean;
}

const isPanel = (p: PanelName | Swatch): p is PanelName => p in PANELS;

function stationsOf(zs: number[], f: (z: number) => Section, mirrorX = false): LoftStation[] {
  return zs.map((z) => {
    const s = f(z);
    return { z, cx: mirrorX ? -s.cx : s.cx, profile: sectionProfile(s, 40) };
  });
}

function partGeometry(p: Part): BufferGeometry {
  const uv = isPanel(p.paint)
    ? (g: number, z: number) => panelUv(PANELS[p.paint as PanelName] as Panel, p.mirror ? -g : g, z)
    : () => swatchUv(p.paint as Swatch);
  const d = loft(p.stations, { half: p.half ?? 14, uv, capStart: p.capStart ?? true, capEnd: p.capEnd ?? true });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
  g.setAttribute('uv', new Float32BufferAttribute(d.uvs, 2));
  g.setIndex(d.indices);
  g.computeVertexNormals();
  return g;
}

/** Girth from the top centre to where a half-profile first drops below `y` (or its full girth). */
function girthAt(profile: P2[], y: number): number {
  let g = 0;
  for (let i = profile.length - 1; i > 0; i--) {
    const a = profile[i] as P2;
    const b = profile[i - 1] as P2;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (a[1] >= y && b[1] < y) return g + (len * (a[1] - y)) / (a[1] - b[1]);
    g += len;
  }
  return g;
}

function waterline(stations: LoftStation[]): Waterline[] {
  return stations.map((s) => {
    const g = girthAt(s.profile, WATERLINE);
    return { z: s.z, pos: g, neg: -g };
  });
}

// ---------------------------------------------------------------------------------------------------
// Body parts

const NOSE_Z = -2.375;
const TAIL_Z = 2.375;

/** Central tub and nose, from the nose tip to under the engine cover. */
const tub = sectionTrack({
  hw: [[NOSE_Z, 0.32], [-2.25, 0.4], [-2.0, 0.42], [-1.6, 0.43], [-1.25, 0.47], [-0.98, 0.56], [-0.7, 0.6], [0.3, 0.6], [0.9, 0.5]],
  hwb: [[NOSE_Z, 0.28], [-2.0, 0.42], [-1.0, 0.5], [0.9, 0.46]],
  yt: [[NOSE_Z, 0.21], [-2.25, 0.27], [-2.0, 0.315], [-1.6, 0.38], [-1.25, 0.46], [-0.98, 0.52], [-0.6, 0.54], [0.9, 0.55]],
  yb: [[NOSE_Z, 0.1], [-2.2, 0.075], [0.9, 0.075]],
  ym: [[NOSE_Z, 0.15], [-2.0, 0.24], [-1.0, 0.32], [0.9, 0.32]],
  n: [[NOSE_Z, 6], [-1.5, 6], [0.9, 5]],
  nb: [[NOSE_Z, 6], [0.9, 6]],
});

/** Full-width front lip above the splitter, joining nose and fender fronts. */
const lip = sectionTrack({
  hw: [[NOSE_Z, 0.82], [-2.3, 0.88], [-2.15, 0.93], [-1.8, 0.93]],
  yt: [[NOSE_Z, 0.16], [-2.2, 0.2], [-1.8, 0.22]],
  yb: [[NOSE_Z, 0.075], [-1.8, 0.075]],
  n: [[NOSE_Z, 6], [-1.8, 6]],
});

const frontArch = archBottom(FRONT_AXLE.z, FRONT_AXLE.r, FRONT_AXLE.r + 0.04, 0.075);
const frontFenderBase = sectionTrack({
  cx: [[-2.35, 0.73], [-1.375, 0.765], [-0.4, 0.72]],
  hw: [[-2.35, 0.18], [-2.1, 0.19], [-1.375, 0.19], [-0.8, 0.17], [-0.4, 0.1]],
  hwb: [[-2.35, 0.2], [-1.375, 0.19], [-0.4, 0.14]],
  yt: [[-2.35, 0.4], [-2.28, 0.5], [-2.1, 0.58], [-1.85, 0.65], [-1.55, 0.72], [-1.3, 0.75], [-1.05, 0.76], [-0.75, 0.69], [-0.5, 0.55], [-0.4, 0.46]],
  ym: [[-2.35, 0.3], [-2.0, 0.36], [-1.375, 0.5], [-0.4, 0.3]],
  n: [[-2.35, 4], [-1.8, 4], [-0.4, 4]],
  nb: [[-2.35, 10], [-0.4, 8]],
});
const frontFender = (z: number): Section => {
  const s = frontFenderBase(z);
  const yb = frontArch.at(z);
  return { ...s, yb, ym: Math.max(s.ym ?? 0, yb + 0.03) };
};

/** Rear fenders: start behind the cockpit above the sidepod channel and cover the rear wheels. */
const rearArch = archBottom(REAR_AXLE.z, REAR_AXLE.r, REAR_AXLE.r + 0.035, 0);
const rearFenderBase = sectionTrack({
  cx: [[-0.15, 0.6], [0.4, 0.7], [1.0, 0.75], [1.625, 0.755], [TAIL_Z, 0.745]],
  hw: [[-0.15, 0.05], [0.2, 0.15], [0.8, 0.19], [1.625, 0.2], [2.2, 0.195], [TAIL_Z, 0.18]],
  yt: [[-0.15, 0.6], [0.25, 0.7], [0.9, 0.74], [1.625, 0.79], [2.15, 0.77], [TAIL_Z, 0.71]],
  yb: [[-0.15, 0.56], [0.25, 0.44], [0.9, 0.38], [1.2, 0.36], [1.625, 0.3], [TAIL_Z, 0.3]],
  n: [[-0.15, 3], [0.5, 4], [TAIL_Z, 4]],
  nb: [[-0.15, 6], [TAIL_Z, 8]],
});
const rearFender = (z: number): Section => {
  const s = rearFenderBase(z);
  const yb = Math.max(s.yb, rearArch.at(z));
  return { ...s, yb, ym: Math.max(yb + 0.04, (yb + s.yt) / 2) };
};

/** Low sidepods, pinched into a Coke-bottle waist ahead of the rear wheels. */
const sidepod = sectionTrack({
  cx: [[-0.62, 0.6], [-0.2, 0.6], [0.4, 0.55], [1.0, 0.44], [1.6, 0.4], [2.2, 0.4]],
  hw: [[-0.62, 0.18], [-0.3, 0.22], [0.4, 0.2], [1.0, 0.17], [1.6, 0.18], [2.2, 0.18]],
  yt: [[-0.62, 0.38], [-0.3, 0.46], [0.5, 0.48], [1.3, 0.5], [2.2, 0.48]],
  yb: [[-0.62, 0.075], [2.2, 0.075]],
  n: [[-0.62, 4], [2.2, 4]],
  nb: [[-0.62, 8], [2.2, 8]],
});

/** Engine cover: a long hump behind the cockpit carrying the fin. */
const engine = sectionTrack({
  hw: [[0.0, 0.5], [0.5, 0.46], [1.1, 0.38], [1.7, 0.3], [2.1, 0.24], [2.3, 0.2]],
  hwb: [[0.0, 0.5], [2.3, 0.2]],
  yt: [[0.0, 0.88], [0.5, 0.86], [1.1, 0.8], [1.7, 0.74], [2.3, 0.68]],
  yb: [[0.0, 0.3], [2.3, 0.3]],
  ym: [[0.0, 0.55], [2.3, 0.5]],
  n: [[0.0, 3], [2.3, 3.5]],
  nb: [[0.0, 6], [2.3, 6]],
});

/** Shark fin from the roof to the rear wing, its top almost level with the roof. */
const fin = sectionTrack({
  hw: [[0.1, 0.006], [0.4, 0.011], [2.2, 0.012]],
  yt: [[0.1, 0.95], [0.4, 1.0], [1.2, 1.015], [2.24, 1.025]],
  yb: [[0.1, 0.92], [0.4, 0.82], [1.2, 0.74], [2.24, 0.62]],
  n: [[0.1, 2.5], [2.24, 2.5]],
});

/** Air scoop on the roof behind the windscreen. */
const scoop = sectionTrack({
  hw: [[-0.2, 0.06], [-0.12, 0.1], [0.15, 0.1], [0.35, 0.03]],
  yt: [[-0.2, 0.98], [-0.12, 1.04], [0.15, 1.045], [0.35, 0.99]],
  yb: [[-0.2, 0.9], [0.35, 0.9]],
  n: [[-0.2, 4], [0.35, 4]],
});

// Canopy: fitted under the windscreen, then a roof falling into the engine cover.
const GLASS_INSET = 0.025;
const GLASS_TOP_Z = glassPoint(0, 1).z;

function glassSlice(z: number): P2[] {
  const n = glassNormal();
  const out: P2[] = [];
  for (let k = 0; k <= 10; k++) {
    const s = 0.5 - (k / 10) * 0.5; // centre to the +x edge
    const p = glassPointAtZ(s, z);
    out.push([p.x - n.x * GLASS_INSET, p.y - n.y * GLASS_INSET]);
  }
  return out;
}

const roofTop = glassSlice(GLASS_TOP_Z);
const roofY0 = (roofTop[0] as P2)[1];
const roofLift = track([[GLASS_TOP_Z - 0.1, -0.053], [GLASS_TOP_Z, 0], [GLASS_TOP_Z + 0.12, 0.05], [-0.0, 0.095], [0.25, 0.105], [0.6, 0.07], [0.95, 0.0], [1.2, -0.08]]);
const roofWidth = track([[GLASS_TOP_Z, 1], [-0.15, 0.88], [0.1, 0.74], [0.5, 0.62], [0.9, 0.5], [1.2, 0.36]]);
const roofCrown = track([[GLASS_TOP_Z, 1], [0.1, 0.8], [1.2, 0.5]]);
const sill = sectionTrack({
  hw: [[-1.06, 0.58], [-0.6, 0.62], [0.3, 0.62], [1.2, 0.5]],
  yt: [[-1.06, 0.42], [-0.6, 0.48], [0.4, 0.52], [1.2, 0.56]],
  yb: [[-1.06, 0.3], [1.2, 0.3]],
});

function canopyProfile(z: number): P2[] {
  const top =
    z <= GLASS_TOP_Z
      ? glassSlice(z)
      : roofTop.map(([x, y]): P2 => [x * roofWidth(z), roofY0 + roofLift(z) + (y - roofY0) * roofCrown(z)]);
  const edge = top[top.length - 1] as P2;
  const s = sill(z);
  const sx = Math.max(s.hw, edge[0] + 0.04);
  const sy = Math.min(s.yt, edge[1] - 0.05);
  return [
    [0, s.yb],
    [sx * 0.9, s.yb],
    [sx, sy],
    [edge[0] + 0.025, edge[1] - 0.03],
    ...[...top].reverse(),
  ];
}

function bodyParts(): Part[] {
  const parts: Part[] = [];
  parts.push({ stations: stationsOf(samples(NOSE_Z, 0.9, 0.075), tub), paint: 'tub', half: 14 });
  parts.push({ stations: stationsOf(samples(NOSE_Z, -1.8, 0.06), lip), paint: 'lip', half: 12 });
  const zf = samples(-2.35, -0.4, 0.055, frontArch.breaks);
  const zr = samples(-0.15, TAIL_Z, 0.06, rearArch.breaks);
  for (const mirror of [false, true]) {
    parts.push({ stations: stationsOf(zf, frontFender, mirror), paint: 'frontFender', mirror, half: 15 });
    parts.push({ stations: stationsOf(zr, rearFender, mirror), paint: 'rearFender', half: 14 });
    parts.push({ stations: stationsOf(samples(-0.62, 2.2, 0.12), sidepod, mirror), paint: 'sidepod', mirror, half: 10 });
  }
  parts.push({ stations: stationsOf(samples(0.0, 2.3, 0.1), engine), paint: 'engine', half: 14 });
  parts.push({ stations: stationsOf(samples(0.1, 2.24, 0.2), fin), paint: 'tealDark', half: 5 });
  parts.push({ stations: stationsOf(samples(-0.2, 0.35, 0.05), scoop), paint: 'tealDark', half: 7 });
  const canopyZ = samples(-1.06, 1.2, 0.06, [GLASS_TOP_Z]);
  parts.push({
    stations: canopyZ.map((z) => ({ z, cx: 0, profile: canopyProfile(z) })),
    paint: 'canopy',
    half: 16,
  });
  return parts;
}

// ---------------------------------------------------------------------------------------------------
// Trim: floor, aero, wheels, mirrors and frames, one vertex-coloured mesh

/** Vertex-coloured, without UVs, so trim parts merge into one mesh. */
function trim(g: BufferGeometry, hex: number): BufferGeometry {
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  return colored(g.index ? g : indexed(g), hex);
}

function indexed(g: BufferGeometry): BufferGeometry {
  const n = g.getAttribute('position').count;
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}

/** Tyre, rim with spokes, brake disc and centre-lock nut; outer face towards +x before mirroring. */
function wheel(axle: typeof FRONT_AXLE, side: 1 | -1): BufferGeometry[] {
  const { r, w } = axle;
  const rimR = 0.229; // 18 inch
  const h = w / 2;
  const tyreProfile = [
    [rimR, -h + 0.01],
    [r - 0.05, -h],
    [r - 0.018, -h + 0.012],
    [r, -h + 0.045],
    [r, h - 0.045],
    [r - 0.018, h - 0.012],
    [r - 0.05, h],
    [rimR, h - 0.01],
  ].map(([a, b]) => new Vector2(a, b));
  const rimProfile = [
    [rimR - 0.004, h - 0.012],
    [rimR - 0.02, h - 0.02],
    [rimR - 0.02, -h + 0.03],
    [rimR - 0.004, -h + 0.02],
  ].map(([a, b]) => new Vector2(a, b));
  // Lathe axis is local y; turn it to x with the outer face (+y) towards the car's outside.
  const place = (g: BufferGeometry) =>
    g.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2).translate(side * axle.x, r, axle.z);
  const out: BufferGeometry[] = [
    trim(place(new LatheGeometry(tyreProfile, 24)), TYRE),
    trim(place(new LatheGeometry(rimProfile, 20)), RIM),
    trim(place(new LatheGeometry([new Vector2(0.17, h - 0.07), new Vector2(0.05, h - 0.06), new Vector2(0.05, h - 0.075)].reverse(), 18)), DISC),
  ];
  // Ten spokes in five pairs from the hub to the rim lip, set near the outer face.
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + (k % 2) * 0.12;
    const spoke = box(0.022, 0.026, rimR - 0.05, 0, 0, 0)
      .translate(0, h - 0.035, (rimR + 0.05) / 2 - 0.01)
      .rotateY(a);
    out.push(trim(place(spoke), RIM));
  }
  out.push(trim(place(new LatheGeometry([new Vector2(0.001, h - 0.005), new Vector2(0.045, h - 0.012), new Vector2(0.05, h - 0.05)].reverse(), 12)), YELLOW));
  return out;
}

/** A plate in the x-z plane from a plan outline (x, z), between heights y0 and y1. */
const plate = (outline: P2[], y0: number, y1: number) => prism(outline, 'y', y0, y1);

/** Points of a strip just outside one side edge of the glass (s = 0 or 1), lifted off the surface. */
function glassEdgeStrip(s: 0 | 1, width: number): BufferGeometry {
  const n = glassNormal();
  const row = (ds: number, lift: number) =>
    Array.from({ length: 13 }, (_, j) => {
      const t = -0.03 + (j / 12) * 1.06;
      const p = glassPoint(s + ds, t);
      return [p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift] as [number, number, number];
    });
  const off = (s === 0 ? -1 : 1) * (width / GLASS.widthBottom);
  return s === 0 ? ribbon(row(-0.006, 0.006), row(off, 0.002)) : ribbon(row(off, 0.002), row(0.006, 0.006));
}

function trimParts(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  // Floor: splitter, floor between the wheels, sills between the axles, rear floor and diffuser.
  parts.push(
    trim(plate([[-0.86, NOSE_Z - 0.03], [0.86, NOSE_Z - 0.03], [0.95, -2.25], [0.95, -1.8], [-0.95, -1.8], [-0.95, -2.25]], 0.045, 0.075), CARBON),
    trim(plate([[-0.86, NOSE_Z - 0.035], [0.86, NOSE_Z - 0.035], [0.86, NOSE_Z - 0.015], [-0.86, NOSE_Z - 0.015]], 0.046, 0.074), YELLOW),
    trim(plate([[-0.6, -1.8], [0.6, -1.8], [0.6, -0.95], [-0.6, -0.95]], 0.05, 0.075), CARBON),
    trim(plate([[-0.94, -0.95], [0.94, -0.95], [0.94, 1.2], [-0.94, 1.2]], 0.05, 0.075), CARBON),
    trim(plate([[-0.6, 1.2], [0.6, 1.2], [0.6, 1.95], [-0.6, 1.95]], 0.05, 0.075), CARBON),
  );
  // Diffuser: an upswept plate with vertical strakes.
  parts.push(trim(prism([[1.95, 0.05], [TAIL_Z, 0.22], [TAIL_Z, 0.25], [1.95, 0.08]], 'x', -0.6, 0.6), CARBON));
  for (const x of [-0.58, -0.3, 0, 0.3, 0.58]) {
    parts.push(trim(prism([[1.9, 0.06], [TAIL_Z + 0.01, 0.23], [TAIL_Z + 0.01, 0.34], [1.9, 0.12]], 'x', x - 0.008, x + 0.008), CARBON));
  }
  // Gearbox crash structure under the wing.
  parts.push(trim(box(0.28, 0.16, 0.3, 0, 0.36, 2.25), CARBON));

  // Rear wing: main plane and flap between end plates, carried by the fin and two pylons.
  const wingX = 0.82;
  parts.push(
    trim(prism([[2.04, 0.985], [2.12, 1.0], [2.32, 0.995], [2.32, 0.98], [2.12, 0.97]], 'x', -wingX, wingX), CARBON),
    trim(prism([[2.25, 1.01], [2.35, 1.03], [2.37, 1.045], [2.35, 1.048], [2.25, 1.02]], 'x', -wingX, wingX), YELLOW),
  );
  for (const s of [-1, 1]) {
    parts.push(trim(prism([[1.9, 0.66], [2.375, 0.48], [2.375, 1.05], [1.98, 1.05], [1.9, 0.99]], 'x', s * wingX, s * (wingX + 0.014)), TEAL_DARK));
    parts.push(trim(prism([[2.16, 0.68], [2.24, 0.68], [2.24, 0.98], [2.16, 0.98]], 'x', s * 0.25 - 0.008, s * 0.25 + 0.008), CARBON));
  }

  // Sidepod inlets and the front fender exits: dark openings.
  for (const s of [-1, 1]) {
    const pod = sidepod(-0.62);
    parts.push(trim(prism(([[-0.12, 0.1], [0.12, 0.1], [0.14, 0.34], [-0.1, 0.36]] as P2[]).map(([x, y]): P2 => [x + pod.cx * s, y]), 'z', -0.64, -0.6), CARBON));
    // Louvres on the fender tops behind the front wheels.
    for (let k = 0; k < 3; k++) {
      const z = -1.32 + k * 0.065;
      const y = frontFenderBase(z).yt;
      parts.push(trim(box(0.16, 0.01, 0.025, s * 0.79, y + 0.001, z), CARBON));
    }
    // Mirror on a stalk on the fender top, inboard, just ahead of the windscreen.
    const mz = -1.02;
    const my = frontFenderBase(mz).yt;
    parts.push(
      trim(box(0.025, 0.1, 0.05, s * 0.66, my + 0.04, mz), CARBON),
      trim(sphere(0.07, 0, 0, 0, 10).scale(1.25, 0.6, 0.55).translate(s * 0.68, my + 0.12, mz), TEAL_DARK),
      trim(box(0.15, 0.06, 0.01, s * 0.68, my + 0.12, mz + 0.04), 0x8fa0a6),
    );
    // Headlights: a large dark lens in the flat front face of each fender pod (lamps in the lamp mesh).
    const hx = s * frontFenderBase(FENDER_FRONT_Z).cx;
    parts.push(trim(box(0.27, 0.15, 0.02, hx, HEADLIGHT_Y, FENDER_FRONT_Z - 0.004), CARBON));
    // Tail light housing on the back of each rear fender.
    parts.push(trim(box(0.05, 0.24, 0.02, s * 0.79, 0.55, TAIL_Z + 0.004), CARBON));
    // Dive planes on the front corners.
    parts.push(trim(prism([[-2.28, 0.22], [-2.05, 0.26], [-2.05, 0.275], [-2.28, 0.235]], 'x', s * 0.9, s * 0.95), CARBON));
    // Wheels.
    parts.push(...wheel(FRONT_AXLE, s as 1 | -1), ...wheel(REAR_AXLE, s as 1 | -1));
  }
  // Roof scoop opening.
  parts.push(trim(prism([[-0.075, 0.95], [0.075, 0.95], [0.08, 1.03], [-0.08, 1.03]], 'z', -0.2, -0.18), CARBON));

  // Window frames along the sides of the glass, and the single wiper parked at its base.
  parts.push(trim(glassEdgeStrip(0, 0.035), CARBON), trim(glassEdgeStrip(1, 0.035), CARBON));
  const nrm = glassNormal();
  const wp = (s: number, t: number, lift: number): [number, number, number] => {
    const p = glassPoint(s, t);
    return [p.x + nrm.x * lift, p.y + nrm.y * lift, p.z + nrm.z * lift];
  };
  // Arm from the pivot at the middle of the base towards the car's right, with a rubber blade on it.
  const blade = Array.from({ length: 7 }, (_, i) => 0.5 - i * 0.055);
  parts.push(
    trim(ribbon(blade.map((s) => wp(s, 0.055, 0.014)), blade.map((s) => wp(s, 0.03, 0.014))), 0x4c5458),
    trim(ribbon(blade.map((s) => wp(s, 0.03, 0.014)), blade.map((s) => wp(s, 0.022, 0.01))), CARBON),
    trim(cylinderY(0.018, 0.022, 0.02, 0, 0, 0, 10).rotateX(GLASS.rake - Math.PI / 2).translate(...wp(0.5, 0.04, 0.012)), 0x4c5458),
  );
  return parts;
}

// ---------------------------------------------------------------------------------------------------

export interface Car {
  group: Group;
  windscreen: Mesh;
}

function mergeAll(parts: BufferGeometry[]): BufferGeometry {
  const out = mergeGeometries(parts, false);
  if (!out) throw new Error('geometry merge failed: attribute mismatch');
  return out;
}

export function buildCar(): Car {
  const group = new Group();
  group.name = 'car';

  // Body paint: one mesh with the livery atlas.
  const parts = bodyParts();
  const lines: Partial<Record<PanelName, Waterline[]>> = {};
  for (const p of parts) if (isPanel(p.paint) && !p.mirror) lines[p.paint] = waterline(p.stations);
  const body = new Mesh(
    mergeAll(parts.map(partGeometry)),
    new MeshStandardMaterial({ map: createLiveryTexture(lines), roughness: 0.3, metalness: 0.1 }),
  );
  body.castShadow = true;
  body.receiveShadow = true;
  body.name = 'car-body';

  const trimMesh = new Mesh(
    mergeAll(trimParts()),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }),
  );
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  trimMesh.name = 'car-trim';

  // The windscreen: its own mesh with arc-length UVs, ready for a dirt texture.
  const wd = buildWindscreen();
  const wg = new BufferGeometry();
  wg.setAttribute('position', new Float32BufferAttribute(wd.positions, 3));
  wg.setAttribute('uv', new Float32BufferAttribute(wd.uvs, 2));
  wg.setIndex(new Uint16BufferAttribute(wd.indices, 1));
  wg.computeVertexNormals();
  const windscreen = new Mesh(
    wg,
    new MeshStandardMaterial({
      color: 0x050d10,
      roughness: 0.1,
      metalness: 0,
      transparent: true,
      opacity: 0.8,
      envMapIntensity: 1.1,
    }),
  );
  windscreen.name = 'windscreen';
  windscreen.renderOrder = 2;

  // Unlit parts in one mesh: the dark cockpit interior just under the glass (so only the glass
  // reflections show on it), white headlights, cool daytime lights and amber tail lights.
  const n = glassNormal();
  const dashPos = Float32Array.from(wd.positions, (v, i) => v - [n.x, n.y, n.z][i % 3]! * 0.012);
  const dashCol = new Float32Array(dashPos.length);
  for (let i = 0; i < dashPos.length / 3; i++) {
    const v = wd.uvs[i * 2 + 1] as number; // 0 at the base of the glass, 1 at the roof
    dashCol.set([0.012 + 0.03 * (1 - v), 0.02 + 0.04 * (1 - v), 0.024 + 0.045 * (1 - v)], i * 3);
  }
  const dashGeo = new BufferGeometry();
  dashGeo.setAttribute('position', new Float32BufferAttribute(dashPos, 3));
  dashGeo.setAttribute('color', new Float32BufferAttribute(dashCol, 3));
  dashGeo.setIndex(Array.from(wd.indices));
  const lamps: BufferGeometry[] = [dashGeo];
  // Lamp colours are boosted above 1 so they stay bright white or amber after tone mapping.
  const glow = (g: BufferGeometry, hex: number) => {
    colored(g, hex);
    const c = g.getAttribute('color').array as Float32Array;
    for (let i = 0; i < c.length; i++) c[i] = (c[i] as number) * LAMP_BOOST;
    return g;
  };
  const lamp = (g: BufferGeometry, hex: number) => {
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    lamps.push(glow(g, hex));
  };
  for (const s of [-1, 1]) {
    // In each lens: a main light, a second unit beside it and a daytime light strip along the top.
    const hx = s * frontFenderBase(FENDER_FRONT_Z).cx;
    const lz = FENDER_FRONT_Z - 0.016;
    lamp(box(0.085, 0.055, 0.01, hx + s * 0.065, HEADLIGHT_Y - 0.02, lz), 0xfff3dc);
    lamp(box(0.06, 0.045, 0.01, hx - s * 0.035, HEADLIGHT_Y - 0.025, lz), 0xfff3dc);
    lamp(box(0.24, 0.014, 0.01, hx, HEADLIGHT_Y + 0.052, lz), 0xbfe8ff);
    lamp(box(0.014, 0.09, 0.01, hx - s * 0.113, HEADLIGHT_Y + 0.0, lz), 0xbfe8ff);
    lamp(box(0.03, 0.2, 0.02, s * 0.79, 0.55, TAIL_Z + 0.012), 0xffb030);
  }
  lamp(box(0.1, 0.05, 0.02, 0, 0.36, 2.405), 0xffb030);
  const lampMesh = new Mesh(mergeAll(lamps), new MeshBasicMaterial({ vertexColors: true }));
  lampMesh.name = 'car-lamps';

  group.add(body, trimMesh, lampMesh, windscreen);
  return { group, windscreen };
}

