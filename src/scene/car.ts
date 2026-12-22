import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShapeUtils,
  Uint16BufferAttribute,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creasedNormals } from './normals.ts';
import { box, colored, limb, prism, ribbon } from './geo.ts';
import { HOOD_Z, NOSE_Z, hoodSection } from './hood.ts';
import { archBottom, cutBelow, loft, resample, resampleParts, roundedPath, samples, sectionProfile, sectionTrack, track } from './loft.ts';
import type { LoftStation, P2, Section } from './loft.ts';
import { PANELS, createLiveryTexture, panelUv, swatchUv } from './textures.ts';
import type { Panel, PanelName, SideGirth, Swatch } from './textures.ts';
import {
  GLASS,
  buildWindscreen,
  coneAtZ,
  conePoint,
  glassPoint,
  glassTop,
} from './windscreen.ts';

/*
 * An original LMP2-class prototype with the proportions of the 2017 generation: 4.75 m long, 1.9 m
 * wide, 1.1 m high, 3.0 m wheelbase. Metres, y up, the nose points along -z. The bodywork is lofted
 * from smooth cross-sections: a narrow hood rising between two box-like fender pods to a bubble
 * canopy, a low deck with the doors, and rear fenders. Everything is merged into one mesh per material.
 */

/** Axles: z position, tyre radius and width, wheel centre. The loaded tyres sit 15 mm flat. */
export const FRONT_AXLE = { z: -1.375, y: 0.325, r: 0.34, w: 0.29, x: 0.775 };
export const REAR_AXLE = { z: 1.63, y: 0.34, r: 0.355, w: 0.31, x: 0.765 };
const LAMP_BOOST = 2.4;

const CARBON = 0x15181a;
const TEAL_DARK = 0x0a4a52;
const YELLOW = 0xe0a410;
const TYRE = 0x111213;
const RIM = 0x1d2124;
/** Darker than the trim: the pit lamps light the wiper almost head-on. */
const WIPER = 0x0a0c0d;
const WELL = 0x08090a;

interface Part {
  stations: LoftStation[];
  /** Livery panel, or a solid swatch. */
  paint: PanelName | Swatch;
  /** Mirror the girth (for the -x copy of a pod or fender, so its livery mirrors too). */
  mirror?: boolean;
  half?: number;
  /** Colour of the flat end faces, if not the livery's. */
  capPaint?: Swatch;
  /** Moves the finished surface along z (for faces swept back in plan). */
  sweep?: (x: number, z: number) => number;
}

const isPanel = (p: PanelName | Swatch): p is PanelName => p in PANELS;

/** Stations of a part; `arch` gives the height its lower edge is raised to over a wheel. */
function stationsOf(zs: number[], f: (z: number) => Section, mirrorX = false, arch?: (z: number) => number): LoftStation[] {
  return zs.map((z) => {
    const s = f(z);
    const p = cutBelow(sectionProfile(s, 48), arch ? arch(z) : -1);
    return { z, cx: mirrorX ? -s.cx : s.cx, ...p };
  });
}

function partGeometry(p: Part): BufferGeometry {
  const uv = isPanel(p.paint)
    ? (g: number, z: number) => panelUv(PANELS[p.paint as PanelName] as Panel, p.mirror ? -g : g, z)
    : () => swatchUv(p.paint as Swatch);
  const half = p.half ?? 14;
  const d = loft(p.stations, { half, uv, capStart: true, capEnd: true, capUv: p.capPaint && swatchUv(p.capPaint) });
  const { sweep } = p;
  if (sweep) for (let i = 0; i < d.positions.length; i += 3) {
    d.positions[i + 2] = (d.positions[i + 2] as number) + sweep(d.positions[i] as number, d.positions[i + 2] as number);
  }
  return surface(d.positions, d.uvs, d.indices);
}

/** Body surface with sharp shading at real edges and smooth shading elsewhere. */
function surface(positions: number[], uvs: number[], indices: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return creasedNormals(g, 44);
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

/** Lets the livery place things by height on the side of a part: girth of the surface at (z, y). */
const sideGirth = (stations: (LoftStation & { inner?: P2[] })[]): SideGirth => {
  return (z, y, inner = false) => {
    let k = 0;
    while (k < stations.length - 2 && (stations[k + 1] as LoftStation).z < z) k++;
    const [a, b] = [stations[k], stations[k + 1]] as [(typeof stations)[0], (typeof stations)[0]];
    const f = Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z)));
    const at = (s: typeof a) => girthAt((inner && s.inner) || s.profile, y);
    return at(a) * (1 - f) + at(b) * f;
  };
};

// ---------------------------------------------------------------------------------------------------
// Body parts

const TAIL_Z = 2.375;

/** Smooth step from 0 at `a` to 1 at `b`. */
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Height of the splitter's top face: a raised centre section with a short ramp to the low corners. */
const splitterTop = (x: number) => 0.057 + 0.058 * (1 - smooth(0.53, 0.65, Math.abs(x)));
/** Leading edge of the splitter: straight, with only a hint of sweep at the corners. */
const splitterEdge = (x: number) => NOSE_Z + 0.03 * Math.abs(x / 0.93) ** 3;

/**
 * The apron: one surface from the raised splitter lip up to the deck, filling the space between the
 * nose and the pods and curving up into the pods' inner walls.
 */
const apronMid = track([[-2.34, 0.114], [-2.26, 0.128], [-2.15, 0.165], [-2.0, 0.235], [-1.75, 0.34], [-1.4, 0.44], [-1.05, 0.49], [-0.85, 0.5]]);
const apronRise = track([[-2.34, 0], [-2.22, 0.03], [-2.05, 0.095], [-1.8, 0.09], [-1.4, 0.05], [-1.0, 0.01], [-0.85, 0]]);
const apronHeight = (x: number, z: number) => {
  const lip = 1 - smooth(-2.34, -2.2, z); // the front edge lies on the splitter, ramps included
  const free = apronMid(z) + apronRise(z) * smooth(0.3, 0.6, Math.abs(x));
  return free * (1 - lip) + (splitterTop(x) + 0.002) * lip;
};
/** Half width of the apron: its sides end inside the pods. */
const APRON_X = 0.618;

function apronGeometry(): BufferGeometry {
  const xs = [-APRON_X, -0.59, -0.565, -0.52, -0.46, -0.39, -0.3, -0.2, 0, 0.2, 0.3, 0.39, 0.46, 0.52, 0.565, 0.59, APRON_X];
  const zs = samples(-2.34, -0.85, 0.09, [-2.3, -2.25, -2.12]);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = xs.length;
  zs.forEach((z, j) =>
    xs.forEach((x, i) => {
      pos.push(x, apronHeight(x, z), z);
      uv.push(...panelUv(PANELS.shoulder, x, z));
      if (i && j) idx.push((j - 1) * n + i - 1, j * n + i - 1, (j - 1) * n + i, (j - 1) * n + i, j * n + i - 1, j * n + i);
    }),
  );
  return surface(pos, uv, idx);
}

/** Deck: door sides with the number panels, a flat top at shoulder height, pinched towards the rear. */
const deck = sectionTrack({
  hw: [[-0.98, 0.9], [-0.85, 0.925], [-0.3, 0.925], [0.0, 0.88], [0.35, 0.8], [0.7, 0.72], [1.2, 0.6], [2.3, 0.55]],
  hwb: [[-0.98, 0.9], [-0.3, 0.915], [-0.05, 0.78], [0.3, 0.66], [0.8, 0.58], [2.3, 0.5]],
  yt: [[-0.98, 0.45], [-0.9, 0.497], [-0.6, 0.515], [0.2, 0.5], [0.8, 0.515], [1.1, 0.48], [1.5, 0.4], [2.1, 0.3]],
  yb: [[-0.98, 0.07], [1.6, 0.07], [2.3, 0.24]],
  ym: [[-0.98, 0.4], [-0.4, 0.42], [0.3, 0.42], [0.8, 0.41], [1.5, 0.32], [2.1, 0.26]],
  n: [[-0.98, 6], [0.3, 5], [2.3, 5]],
  nb: [[-0.98, 14], [-0.3, 14], [0.3, 5], [2.3, 6]],
});

/** Points of a half ring, used for every part built from full rings. */
const POD_HALF = 14;
/** Thickness of the inner walls that close the wheel arches towards the car's middle. */
const WALL = 0.04;

/**
 * Front fender pods: flat-topped boxes with crisp edges. A low foot runs forward into the apron, the
 * face above it leans back to the crest and is swept back towards the outside. The wheel arch is cut
 * out of the outer side only; the inner wall stays closed.
 */
const POD_FRONT_Z = -2.215;
const frontArch = archBottom(FRONT_AXLE.z, FRONT_AXLE.y, 0.385, 0.055, 0.322);
const POD_CX = 0.747;
const pod = {
  /** Inner and outer side (x). */
  xi: track([[POD_FRONT_Z, 0.6], [-2.12, 0.57], [-1.95, 0.553], [-1.0, 0.553], [-0.85, 0.572], [-0.6, 0.61]]),
  xo: track([[POD_FRONT_Z, 0.875], [-2.12, 0.902], [-2.02, 0.923], [-1.9, 0.94], [-1.0, 0.946], [-0.86, 0.93], [-0.72, 0.9], [-0.6, 0.86]]),
  /** Height of the crest along its outer edge, and how much lower the inner edge is. */
  yt: track([
    [POD_FRONT_Z, 0.072], [-2.175, 0.135], [-2.14, 0.22], [-2.108, 0.33], [-2.075, 0.44], [-2.035, 0.54], [-1.99, 0.61], [-1.94, 0.651],
    [-1.86, 0.677], [-1.7, 0.7], [-1.48, 0.709], [-1.3, 0.702], [-1.12, 0.67], [-0.95, 0.603], [-0.82, 0.54], [-0.7, 0.485], [-0.6, 0.44],
  ]),
  drop: track([[POD_FRONT_Z, 0], [-2.05, 0.012], [-1.85, 0.028], [-1.0, 0.02], [-0.6, 0.005]]),
  ro: track([[POD_FRONT_Z, 0.02], [-2.0, 0.035], [-1.0, 0.04], [-0.6, 0.06]]),
  ri: track([[POD_FRONT_Z, 0.02], [-2.0, 0.06], [-1.8, 0.08], [-0.6, 0.08]]),
};

/** Station of the pod on the car's right side, or mirrored onto its left. */
function podStation(z: number, mirror: boolean): LoftStation {
  const [xi, xo] = [pod.xi(z) - POD_CX, pod.xo(z) - POD_CX];
  const yt = pod.yt(z);
  const floor = 0.055;
  const arch = frontArch.at(z);
  const wall = (t: number, y0: number, y1: number) => y0 + (y1 - y0) * t;
  const side = (y: number) => xo - (0.012 * (y - floor)) / Math.max(0.01, yt - floor); // slight tumblehome
  const path = roundedPath([
    { x: 0, y: arch }, { x: side(arch), y: arch },
    ...[0.25, 0.5, 0.75].map((t) => ({ x: side(wall(t, arch, yt)), y: wall(t, arch, yt) })),
    { x: xo - 0.012, y: yt, r: pod.ro(z), n: 8 },
    { x: (xi + xo) / 2, y: yt - pod.drop(z) * 0.4 + 0.004 },
    { x: xi + 0.014, y: yt - pod.drop(z), r: pod.ri(z), n: 7 },
    { x: xi + 0.003, y: wall(0.7, floor, yt) }, { x: xi, y: wall(0.35, floor, yt) },
    { x: xi, y: floor }, { x: xi + WALL, y: floor }, { x: xi + WALL, y: arch }, { x: 0, y: arch },
  ]);
  return ringStation(z, POD_CX, path, mirror);
}

/** Station from a ring that starts and ends at the bottom centre; its last three points are inside the arch. */
function ringStation(z: number, cx: number, path: P2[], mirror: boolean): LoftStation & { inner: P2[] } {
  const ring = mirror ? path.map(([x, y]): P2 => [-x, y]).reverse() : path;
  const top = (path.length - 1) / 2;
  // For the livery: the visible outer side up from the lip, and the inner side up from its foot.
  const profile = path.slice(1, top + 1);
  const inner = path.slice(top, -3).reverse().map(([x, y]): P2 => [-x, y]);
  return { z, cx: mirror ? -cx : cx, ring, profile, inner };
}

/** Sweeps the front of the pods back towards the outside, by 7 cm at the outer edge and more at the foot. */
const podSweep = (x: number, z: number) =>
  (0.075 + 0.06 * (1 - smooth(-2.22, -2.06, z))) * Math.max(0, (Math.abs(x) - 0.57) / 0.37) ** 1.8 * (1 - smooth(-2.05, -1.79, z));

/** Rear fenders: a bulbous front face over the undercut, a long flat top, dipping to the tail. */
const rearArch = archBottom(REAR_AXLE.z, REAR_AXLE.y, 0.375, 0, 0.318);
const rearFender = sectionTrack({
  cx: [[0.1, 0.66], [0.25, 0.69], [0.4, 0.71], [0.7, 0.735], [1.2, 0.74], [2.0, 0.742], [2.34, 0.765]],
  hw: [[0.1, 0.05], [0.25, 0.115], [0.38, 0.158], [0.52, 0.186], [0.75, 0.2], [1.2, 0.205], [2.0, 0.198], [2.34, 0.165]],
  yt: [[0.1, 0.44], [0.2, 0.5], [0.3, 0.555], [0.42, 0.622], [0.54, 0.669], [0.68, 0.705], [0.9, 0.725], [1.6, 0.728], [1.85, 0.69], [2.05, 0.622], [2.2, 0.582], [2.34, 0.592]],
  yb: [[0.1, 0.38], [0.33, 0.35], [0.45, 0.31], [0.7, 0.25], [1.25, 0.2], [2.02, 0.17], [2.15, 0.33], [2.34, 0.5]],
  ym: [[0.1, 0.41], [0.4, 0.45], [0.8, 0.5], [2.0, 0.46], [2.34, 0.545]],
  n: [[0.1, 2.4], [0.62, 3.4], [1.2, 4.2], [2.34, 4]],
  nb: [[0.1, 2.4], [0.7, 4], [1.2, 10], [2.34, 8]],
});

const REAR_HALF = 17;

/** Station of a rear fender: the arch is cut out of the outer side only. */
function fenderStation(z: number, mirror: boolean): LoftStation {
  const s = rearFender(z);
  const arch = rearArch.at(z);
  const full = sectionProfile(s, 48);
  const cut = cutBelow(full, arch);
  const outer = resampleParts(cut.profile, cut.splits, REAR_HALF);
  const inner = resample(full.slice(12), REAR_HALF - 3).reverse().slice(1).map(([x, y]): P2 => [-x, y]);
  const [x, y] = inner[inner.length - 1] as P2;
  const inside = Math.min(0, x + WALL);
  const roof = Math.max(arch, y);
  return ringStation(z, s.cx, [...outer, ...inner, [inside, y], [inside, roof], [0, Math.max(arch, s.yb)]], mirror);
}

/** Roof scoop: a narrow snorkel whose spine runs back into the engine cover and the fin. */
const scoop = sectionTrack({
  hw: [[-0.5, 0.122], [-0.3, 0.12], [0.1, 0.095], [0.6, 0.05], [1.0, 0.02]],
  yt: [[-0.5, 1.058], [-0.3, 1.068], [0.1, 1.06], [0.4, 1.01], [0.7, 0.92], [1.0, 0.8]],
  yb: [[-0.5, 0.985], [-0.38, 0.95], [0.1, 0.9], [1.0, 0.6]],
  n: [[-0.5, 5], [0.0, 3.5], [1.0, 2.5]],
  nb: [[-0.5, 5], [1.0, 5]],
});

/** Canopy behind the glass: roof line, half width at the belt and the squareness of the roof. */
/** Height at which the canopy's sides run into the deck; it sinks with the tail. */
const roofBase = (z: number) => Math.min(0.52, roofTop(z) - 0.1);
const roofTop = track([[-0.72, 0.945], [-0.58, 0.977], [-0.4, 0.995], [-0.15, 1.0], [0.15, 0.985], [0.45, 0.93], [0.8, 0.8], [1.2, 0.67], [1.7, 0.5], [2.05, 0.34]]);
const roofWidth = track([[-0.7, 0.425], [-0.3, 0.425], [0.1, 0.41], [0.5, 0.37], [0.9, 0.29], [1.3, 0.21], [1.8, 0.13], [2.2, 0.08]]);
const roofPower = track([[-0.7, 2.25], [0.2, 2.3], [2.2, 2]]);
const CANOPY_START = GLASS.base.z + 0.01;
/** Distance behind the glass over which the cone under it blends into the roof. */
const ROOF_BLEND = 0.3;

/**
 * Half-profile of the canopy at z. Under the glass it follows the glass surface exactly; behind the
 * upper edge it blends smoothly into the roof sections.
 */
function canopyProfile(z: number): P2[] {
  const base = roofBase(z);
  const top: P2[] = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const phi = ((Math.PI / 2) * i) / N;
    const m = Math.max(0.4, coneAtZ(phi, z));
    const c = conePoint(phi, m);
    const past = Math.min(1, Math.max(0, ((glassTop(Math.min(phi, 1.2)) - m) * GLASS.apex) / ROOF_BLEND));
    const w = past * past * (3 - 2 * past);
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

const mirrorPod = sectionTrack({
  cx: [[-0.7, 0.835]],
  hw: [[-0.7, 0.04], [-0.675, 0.07], [-0.65, 0.082], [-0.575, 0.086]],
  yb: [[-0.7, 0.712], [-0.675, 0.698], [-0.65, 0.692], [-0.575, 0.69]],
  yt: [[-0.7, 0.75], [-0.675, 0.768], [-0.65, 0.776], [-0.575, 0.779]],
  n: [[-0.7, 3.4]],
});

/** Station of a whole superellipse; its points gather where the section curves most. */
function fullStation(z: number, s: Section, steps: number, mirror = false): LoftStation {
  const half = sectionProfile(s, steps);
  const left = half.slice(0, -1).reverse().map(([x, y]): P2 => [-x, y]);
  return { z, cx: mirror ? -s.cx : s.cx, ring: [...half, ...left], profile: half };
}

/**
 * The rear deck between the fenders: it leaves the flat deck behind the doors, sinks into an open
 * valley on both sides of the engine cover and curves up into the fenders, ending in a free edge.
 */
const VALLEY_END = 2.28;
const valleyMid = track([[0.8, 0.51], [1.0, 0.515], [1.3, 0.49], [1.65, 0.435], [2.0, 0.375], [VALLEY_END, 0.345]]);
const valleyRise = track([[0.8, 0], [1.3, 0.025], [1.8, 0.1], [VALLEY_END, 0.15]]);
const valleyHeight = (x: number, z: number) => valleyMid(z) + valleyRise(z) * smooth(0.12, 0.62, Math.abs(x));
const VALLEY_X = [-0.63, -0.56, -0.48, -0.4, -0.32, -0.24, -0.15, 0, 0.15, 0.24, 0.32, 0.4, 0.48, 0.56, 0.63];

function valleyGeometry(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = VALLEY_X.length;
  samples(0.8, VALLEY_END, 0.1).forEach((z, j) =>
    VALLEY_X.forEach((x, i) => {
      pos.push(x, valleyHeight(x, z), z);
      uv.push(...panelUv(PANELS.deck, x, z));
      if (i && j) idx.push((j - 1) * n + i - 1, j * n + i - 1, (j - 1) * n + i, (j - 1) * n + i, j * n + i - 1, j * n + i);
    }),
  );
  return surface(pos, uv, idx);
}

function bodyParts(): Part[] {
  const parts: Part[] = [];
  const hoodZ = samples(HOOD_Z, -0.45, 0.085, [-2.28, -2.275, -2.262, -2.25, -2.225, -0.8, -0.7]);
  parts.push({ stations: hoodZ.map((z) => fullStation(z, hoodSection(z), 16)), paint: 'hood', half: 17 });
  parts.push({ stations: samples(-0.98, 2.1, 0.1, [-0.93]).map((z) => fullStation(z, deck(z), 18)), paint: 'deck', capPaint: 'carbon', half: 19 });
  const zf = samples(POD_FRONT_Z, -0.6, 0.07, [...frontArch.breaks, -2.195, -2.175, -2.155, -2.13, -2.11, -2.09, -2.075, -2.055, -2.035, -2.012, -1.965, -1.94, -1.9, -0.92, -0.86, -0.74]);
  const zr = samples(0.1, 2.34, 0.08, [...rearArch.breaks, 0.13, 0.22, 0.3, 2.06, 2.14, 2.26]);
  for (const mirror of [false, true]) {
    parts.push({ stations: zf.map((z) => podStation(z, mirror)), paint: 'frontPod', mirror, capPaint: 'carbon', half: POD_HALF, sweep: podSweep });
    parts.push({ stations: zr.map((z) => fenderStation(z, mirror)), paint: 'rearFender', mirror, capPaint: 'carbon', half: REAR_HALF });
    // Mirror housing: a small rounded pod.
    parts.push({ stations: samples(-0.7, -0.575, 0.025).map((z) => fullStation(z, mirrorPod(z), 8, mirror)), paint: 'teal', half: 9 });
  }
  parts.push({ stations: stationsOf(samples(-0.5, 1.0, 0.1), scoop), paint: 'tealDark', half: 9 });
  parts.push({
    stations: samples(CANOPY_START, 1.95, 0.075).map((z) => ({ z, cx: 0, profile: canopyProfile(z) })),
    paint: 'canopy',
    half: 22,
  });
  return parts;
}

/** Side outline (z, y) of the fin: level with the scoop, ending in a neck that carries the wing. */
const FIN: P2[] = [
  [-0.27, 1.0], [-0.27, 1.085], [-0.24, 1.095], [1.7, 1.088], [2.05, 1.085], [2.13, 1.06], [2.17, 1.01], [2.17, 0.9],
  [2.1, 0.9], [2.095, 0.97], [2.05, 0.995], [2.0, 0.97], [1.97, 0.88], [1.95, 0.35], [0.6, 0.5], [0.2, 0.9],
];
const FIN_HALF = 0.011;

/** The fin with a planar livery panel on both sides (mirrored, so the number reads right on both). */
function finGeometry(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const add = (x: number, [z, y]: P2, side: number) => {
    pos.push(x, y, z);
    uv.push(...panelUv(PANELS.fin, side * (y - 0.5), z));
    return pos.length / 3 - 1;
  };
  const tris = ShapeUtils.triangulateShape(FIN.map(([a, b]) => new Vector2(a, b)), []);
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (const p of FIN) add(side * FIN_HALF, p, side);
    for (const [a, b, c] of tris as [number, number, number][]) {
      const [p, q, r] = [FIN[a], FIN[b], FIN[c]] as [P2, P2, P2];
      const ccw = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0; // seen from -x
      if (ccw === (side < 0)) idx.push(base + a, base + b, base + c);
      else idx.push(base + a, base + c, base + b);
    }
  }
  FIN.forEach((p, i) => {
    const q = FIN[(i + 1) % FIN.length] as P2;
    const a = add(FIN_HALF, p, 1);
    add(FIN_HALF, q, 1);
    add(-FIN_HALF, p, 1);
    add(-FIN_HALF, q, 1);
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  });
  return surface(pos, uv, idx);
}

const POD_FACE = samples(POD_FRONT_Z, -1.7, 0.012).map((z) => podStation(z, false));

/** Height of the pod's upper surface at `dx` from its centre, at one station. */
function podTop(st: LoftStation, dx: number): number {
  const ring = st.ring as P2[];
  for (let i = 5; i < ring.length - 4; i++) {
    const [a, b] = [ring[i] as P2, ring[i + 1] as P2];
    if (dx <= a[0] && dx >= b[0] && a[0] > b[0]) return a[1] + ((b[1] - a[1]) * (a[0] - dx)) / (a[0] - b[0]);
  }
  return -1;
}

/** Point on the front of the right pod at (dx from its centre, y): where it first reaches that height. */
function podFace(dx: number, y: number): [number, number, number] {
  let z = -1.7;
  for (let k = 1; k < POD_FACE.length; k++) {
    const [a, b] = [POD_FACE[k - 1] as LoftStation, POD_FACE[k] as LoftStation];
    const hb = podTop(b, dx);
    if (hb < y) continue;
    const ha = Math.max(podTop(a, dx), 0);
    z = a.z + (b.z - a.z) * Math.min(1, Math.max(0, (y - ha) / (hb - ha)));
    break;
  }
  return [POD_CX + dx, y, z + podSweep(POD_CX + dx, z)];
}

/** Corners of the headlight on the pod's front (dx, y): inner top, outer top, outer bottom, inner bottom. */
const LAMP: [P2, P2, P2, P2] = [[-0.13, 0.612], [0.178, 0.658], [0.115, 0.36], [-0.122, 0.365]];

/**
 * Rounded patch lying on the front of a pod, lifted off it by `lift`. It covers part of the headlight's
 * four-sided shape: `a` runs from the inner (0) to the outer edge (1), `b` from the bottom (0) to the top.
 */
function lampPatch(side: 1 | -1, [a0, a1]: P2, [b0, b1]: P2, lift: number, round: number, seg = 8): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const mix = (p: P2, q: P2, t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= seg; i++) {
      // Square grid pulled into a superellipse.
      const u = (2 * i) / seg - 1;
      const v = (2 * j) / seg - 1;
      const k = u || v ? Math.max(Math.abs(u), Math.abs(v)) / (Math.abs(u) ** round + Math.abs(v) ** round) ** (1 / round) : 1;
      const a = a0 + ((a1 - a0) * (u * k + 1)) / 2;
      const b = b0 + ((b1 - b0) * (v * k + 1)) / 2;
      const [dx, y] = mix(mix(LAMP[3], LAMP[2], a), mix(LAMP[0], LAMP[1], a), b);
      pos.push(...podFace(dx, y));
    }
  }
  const n = seg + 1;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const q = j * n + i;
      idx.push(q, q + n, q + 1, q + 1, q + n, q + n + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const [p, m] = [g.getAttribute('position'), g.getAttribute('normal')];
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + m.getX(i) * lift, p.getY(i) + m.getY(i) * lift, p.getZ(i) + m.getZ(i) * lift);
  if (side < 0) {
    for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i));
    g.setIndex([...idx].reverse());
    g.computeVertexNormals();
  }
  return g;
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
    g.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2).translate(side * axle.x, axle.y, axle.z);
  const out: BufferGeometry[] = [
    trim(place(new LatheGeometry(tyreProfile, 24)), TYRE),
    trim(place(new LatheGeometry(rimProfile, 20)), RIM),
    // An opaque dark well behind the spokes, closed towards the inside too.
    trim(place(new LatheGeometry([new Vector2(rimR - 0.012, h - 0.075), new Vector2(0.03, h - 0.06), new Vector2(0.03, h - 0.09), new Vector2(rimR - 0.012, h - 0.095)], 18)), WELL),
  ];
  // Fine spokes from the hub to the rim lip, set near the outer face.
  const SPOKES = 15;
  for (let k = 0; k < SPOKES; k++) {
    const spoke = box(0.012, 0.018, rimR - 0.04, 0, 0, 0)
      .translate(0, h - 0.034, (rimR + 0.04) / 2 - 0.008)
      .rotateY((k / SPOKES) * Math.PI * 2);
    out.push(trim(place(spoke), RIM));
  }
  out.push(trim(place(new LatheGeometry([new Vector2(0.001, h - 0.014), new Vector2(0.045, h - 0.02), new Vector2(0.055, h - 0.055)].reverse(), 14)), RIM));
  out.push(trim(place(new LatheGeometry([new Vector2(0.001, h - 0.005), new Vector2(0.03, h - 0.012), new Vector2(0.034, h - 0.05)].reverse(), 12)), YELLOW));
  return out;
}

/** A plate in the x-z plane from a plan outline (x, z), between heights y0 and y1. */
const plate = (outline: P2[], y0: number, y1: number) => prism(outline, 'y', y0, y1);

/** Seal around the glass: a strip along its edge, from the glass down onto the bodywork. */
function glassSeal(width: number): BufferGeometry {
  const N = 28;
  const edge: { s: number; t: number; ds: number; dt: number }[] = [];
  const side = 1 / (2 * GLASS.radius * GLASS.phiBottom); // metres to s, roughly
  const up = 1 / GLASS.length;
  for (let i = 0; i <= 12; i++) edge.push({ s: 0, t: 1 - i / 12, ds: -side, dt: i === 12 ? -up : 0 });
  for (let i = 1; i < N; i++) edge.push({ s: i / N, t: 0, ds: 0, dt: -up });
  for (let i = 0; i <= 12; i++) edge.push({ s: 1, t: i / 12, ds: side, dt: i === 0 ? -up : 0 });
  const row = (grow: number, lift: number) =>
    edge.map((e) => {
      const p = glassPoint(e.s + e.ds * grow, e.t + e.dt * grow, lift);
      return [p.x, p.y, p.z] as [number, number, number];
    });
  return ribbon(row(width, 0.004), row(-0.006, GLASS_LIFT + 0.002));
}

/** Height of the glass above the canopy surface, and of the dark interior layer under it. */
const GLASS_LIFT = 0.012;
const INTERIOR_LIFT = 0.006;

/** The splitter: a thin blade with a raised centre section, following `splitterTop` and `splitterEdge`. */
function splitter(): BufferGeometry[] {
  const xs = [-0.94, -0.8, -0.66, -0.63, -0.6, -0.57, -0.54, -0.51, -0.3, 0, 0.3, 0.51, 0.54, 0.57, 0.6, 0.63, 0.66, 0.8, 0.94];
  const row = (dy: number, dz: number, back?: number) =>
    xs.map((x): [number, number, number] => [x, back === undefined ? splitterTop(x) + dy : dy, back ?? splitterEdge(x) + dz]);
  const topBack = xs.map((x): [number, number, number] => [x, splitterTop(x), -2.0]);
  const bottomBack = xs.map((x): [number, number, number] => [x, splitterTop(x) - 0.022, -2.0]);
  return [
    ribbon(topBack, row(0, 0.012)), // upper face
    ribbon(row(0, 0.012), row(-0.006, 0)), // rounded lip
    ribbon(row(-0.006, 0), row(-0.022, 0.004)), // front edge
    ribbon(row(-0.022, 0.004), bottomBack), // underside
  ];
}

/** Dark shadow gap where the nose tip dips into the apron. */
function tipGap(): BufferGeometry {
  const zs = [-2.06, -2.12, -2.2, -2.25, -2.275, HOOD_Z];
  const at = (z: number, side: number, up: number): [number, number, number] => {
    const x = side * (hoodSection(z).hw + 0.004);
    return [x, apronHeight(x, z) + up * (1 - smooth(-2.2, -2.05, z)), z - (z === HOOD_Z ? 0.004 : 0)];
  };
  const row = (up: number) => [...zs.map((z) => at(z, 1, up)), ...[...zs].reverse().map((z) => at(z, -1, up))];
  return ribbon(row(-0.02), row(0.028));
}

function trimParts(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  // Splitter, floor between the axles, rear floor.
  parts.push(
    ...splitter().map((g) => trim(g, CARBON)),
    ...[-1, 1].map((s) => trim(prism([[splitterEdge(0.94), 0.036], [-2.0, 0.035], [-2.0, 0.057], [splitterEdge(0.94) + 0.012, 0.057]], 'x', s * 0.938, s * 0.944), CARBON)),
    trim(plate([[-0.94, -2.05], [0.94, -2.05], [0.94, -1.74], [-0.94, -1.74]], 0.035, 0.056), WELL),
    trim(plate([[-0.6, -1.8], [0.6, -1.8], [0.6, -0.95], [-0.6, -0.95]], 0.035, 0.056), WELL),
    trim(plate([[-0.56, -2.24], [0.56, -2.24], [0.56, -1.9], [-0.56, -1.9]], 0.035, 0.095), WELL),
    trim(tipGap(), WELL),
    trim(plate([[-0.94, -0.97], [0.94, -0.97], [0.94, 1.22], [-0.94, 1.22]], 0.04, 0.07), CARBON),
    trim(plate([[-0.58, 1.2], [0.58, 1.2], [0.58, 1.95], [-0.58, 1.95]], 0.04, 0.07), CARBON),
  );
  // Diffuser: an upswept plate with vertical strakes, and the crash structure above it.
  parts.push(trim(prism([[1.95, 0.05], [TAIL_Z, 0.2], [TAIL_Z, 0.225], [1.95, 0.08]], 'x', -0.9, 0.9), CARBON));
  for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) {
    parts.push(trim(prism([[1.9, 0.045], [TAIL_Z, 0.08], [TAIL_Z, 0.21], [1.9, 0.07]], 'x', x - 0.008, x + 0.008), CARBON));
  }
  parts.push(trim(box(0.2, 0.075, 0.12, 0, 0.262, 2.32), CARBON));

  // Free rear edge of the deck: a slim yellow line over a dark lip, curving up into the fenders.
  const edge = (dy: number, dz: number) => VALLEY_X.map((x): [number, number, number] => [x, valleyHeight(x, VALLEY_END) + dy, VALLEY_END + dz]);
  parts.push(
    trim(ribbon(edge(0.001, 0.006), edge(0.001, -0.004)), YELLOW),
    trim(ribbon(edge(-0.014, 0.006), edge(0.001, 0.006)), YELLOW),
    trim(ribbon(edge(-0.02, -0.25), edge(-0.014, 0.006)), WELL),
  );

  // Rear wing: main plane and flap between the end plates, hung from the fin.
  const wingX = 0.885;
  parts.push(
    trim(prism([[2.05, 0.885], [2.1, 0.905], [2.2, 0.905], [2.28, 0.895], [2.18, 0.875], [2.1, 0.87]], 'x', -wingX, wingX), CARBON),
    trim(prism([[2.285, 0.904], [2.31, 0.911], [2.366, 0.956], [2.362, 0.962], [2.307, 0.919]], 'x', -wingX, wingX), YELLOW),
  );
  for (const s of [-1, 1] as const) {
    const at = (x: number) => s * x;
    // End plate above the fender, and the taller side plate closing the rear corner down to the floor.
    parts.push(
      trim(prism([[2.03, 0.62], [2.12, 0.58], [TAIL_Z, 0.57], [TAIL_Z, 1.075], [2.03, 1.075]], 'x', at(wingX), at(wingX + 0.014)), TEAL_DARK),
      trim(prism([[2.03, 0.12], [2.36, 0.12], [TAIL_Z, 0.2], [TAIL_Z, 0.585], [2.15, 0.585], [2.03, 0.62]], 'x', at(0.934), at(0.948)), CARBON),
    );
    // Louvres over the front wheel, dark slots lying in the crest.
    for (let k = 0; k < 4; k++) {
      const row = (z: number) => {
        const st = podStation(z, false);
        return [0.14, 0.07, 0, -0.07, -0.12].map((dx): [number, number, number] => [at(POD_CX + dx), podTop(st, dx) + 0.004, z]);
      };
      const [a, b] = [row(-1.53 + k * 0.075), row(-1.485 + k * 0.075)];
      parts.push(trim(s > 0 ? ribbon(a, b) : ribbon(b, a), WELL));
    }
    // Mirror stalk: a short flat blade from the inner rear of the pod, and the mirror glass.
    parts.push(
      trim(prism([[-0.83, 0.5], [-0.74, 0.47], [-0.6, 0.7], [-0.665, 0.705]], 'x', at(0.79), at(0.804)), CARBON),
      trim(box(0.145, 0.062, 0.004, at(0.835), 0.734, -0.574), 0x8fa0a6),
    );
    // Headlight: a hairline frame around a near-black lens (its lights are in the lamp mesh).
    parts.push(
      trim(lampPatch(s, [-0.018, 1.018], [-0.018, 1.018], 0.004, 9, 10), 0x3a4348),
      trim(lampPatch(s, [0, 1], [0, 1], 0.007, 9, 10), 0x0b0f12),
    );
    // Brake duct inlet low on the inner side of the front.
    parts.push(trim(lampPatch(s, [0.02, 0.4], [-0.72, -0.34], 0.003, 4, 6), WELL));
    // Dive planes: two blades wrapping the outer front corner out to the car's width, sweeping up.
    for (const [y, z0, l] of [[0.165, -2.18, 0.42], [0.275, -2.13, 0.37]] as const) {
      const N = 10;
      const blade = (dy: number, out: boolean) =>
        Array.from({ length: N + 1 }, (_, i): [number, number, number] => {
          const t = i / N;
          const x = out ? 0.95 - 0.12 * Math.max(0, 1 - t / 0.3) ** 2 : 0.8;
          return [at(x), y + 0.09 * t * t + 0.02 * t + (out ? 0.012 * t : 0) + dy, z0 + l * t];
        });
      const [ti, to, bi, bo] = [blade(0.004, false), blade(0.004, true), blade(-0.004, false), blade(-0.004, true)];
      type Row = [number, number, number][];
      const ends = (i: number): [Row, Row] => [[bi[i], ti[i]] as Row, [bo[i], to[i]] as Row];
      const [front, back] = [ends(0), ends(N)];
      const faces: [Row, Row][] = [[ti, to], [to, bo], [bo, bi], front, [back[1], back[0]]];
      for (const [a, b] of faces) parts.push(trim(s > 0 ? ribbon(a, b) : ribbon(b, a), CARBON));
    }
    // Skirt closing the space under the side of the apron ahead of the pod.
    const skirt = samples(-2.34, -2.05, 0.04);
    const upper = skirt.map((z): [number, number, number] => [at(APRON_X - 0.004), apronHeight(APRON_X, z) - 0.001, z]);
    const lower = skirt.map((z): [number, number, number] => [at(APRON_X - 0.004), 0.04, z]);
    parts.push(trim(ribbon(upper, lower), CARBON), trim(ribbon(lower, upper), CARBON));
    // Tail light housing at the rear corner.
    parts.push(trim(box(0.07, 0.3, 0.05, at(0.9), 0.4, TAIL_Z - 0.03), CARBON));
    // Wheels.
    parts.push(...wheel(FRONT_AXLE, s), ...wheel(REAR_AXLE, s));
  }
  // Scoop opening: a dark rounded slot.
  parts.push(trim(prism([[-0.085, 0.998], [0.085, 0.998], [0.108, 1.012], [0.108, 1.036], [0.09, 1.05], [-0.09, 1.05], [-0.108, 1.036], [-0.108, 1.012]], 'z', -0.506, -0.49), 0x050606));

  // The seal around the glass and the single wiper, parked along the lower edge.
  parts.push(trim(glassSeal(0.016), CARBON));
  parts.push(...wiper());
  return parts;
}

/**
 * The parked wiper: a flat arm from the pivot on the centreline and a slim blade, both following the
 * lower edge of the glass in one smooth curve and tapering to their ends.
 */
function wiper(): BufferGeometry[] {
  const at = (s: number, t: number, lift: number) => {
    const p = glassPoint(s, t, GLASS_LIFT + lift);
    return [p.x, p.y, p.z] as [number, number, number];
  };
  const STEPS = 28;
  /** Strip with a raised spine along (s, t); `width` in metres. */
  const strip = (path: (k: number) => P2, width: (k: number) => number, lift: number, height: number): BufferGeometry[] => {
    const row = (side: number) =>
      Array.from({ length: STEPS + 1 }, (_, i) => {
        const [s, t] = path(i / STEPS);
        return at(s, t + (side * width(i / STEPS)) / 2 / GLASS.length, lift + (side ? 0 : height));
      });
    return [ribbon(row(1), row(0)), ribbon(row(0), row(-1))].map((g) => trim(g, WIPER));
  };
  const ease = (k: number) => Math.min(1, k / 0.08, (1 - k) / 0.08);
  return [
    ...strip((k) => [0.485 - 0.4 * k, 0.018], (k) => 0.001 + 0.007 * ease(k), 0.002, 0.006),
    ...strip((k) => [0.505 - 0.225 * k, -0.014 + 0.032 * smooth(0.1, 1, k)], (k) => 0.012 - 0.005 * k, 0.009, 0.004),
    trim(limb(at(0.505, -0.014, -0.004), at(0.505, -0.014, 0.016), 0.008, 12), WIPER),
  ];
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
  const sides: Partial<Record<PanelName, SideGirth>> = {};
  for (const p of parts) if (isPanel(p.paint) && !p.mirror) sides[p.paint] = sideGirth(p.stations);
  const body = new Mesh(
    mergeAll([...parts.map(partGeometry), apronGeometry(), valleyGeometry(), finGeometry()]),
    new MeshStandardMaterial({ map: createLiveryTexture(sides), roughness: 0.3, metalness: 0.1 }),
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

  // The windscreen: its own mesh with its unrolled flat pattern as UVs, ready for a dirt texture.
  const wd = buildWindscreen(28, 12, GLASS_LIFT);
  const wg = new BufferGeometry();
  wg.setAttribute('position', new Float32BufferAttribute(wd.positions, 3));
  wg.setAttribute('normal', new Float32BufferAttribute(wd.normals, 3));
  wg.setAttribute('uv', new Float32BufferAttribute(wd.uvs, 2));
  wg.setIndex(new Uint16BufferAttribute(wd.indices, 1));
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
  const dashPos = Float32Array.from(wd.positions, (v, i) => v - (wd.normals[i] as number) * (GLASS_LIFT - INTERIOR_LIFT));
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
  for (const s of [-1, 1] as const) {
    // In each lens: one low bright block, split in the middle, and a thin light line along the outer and
    // top edge.
    for (const a of [[0.2, 0.46], [0.48, 0.74]] as P2[]) lamp(lampPatch(s, a, [0.13, 0.32], 0.0115, 40, 4), 0xfff3dc);
    lamp(lampPatch(s, [0.935, 0.962], [0.1, 0.955], 0.0105, 40, 10), 0xd8f1ff);
    lamp(lampPatch(s, [0.12, 0.962], [0.931, 0.955], 0.0105, 40, 10), 0xd8f1ff);
    lamp(box(0.035, 0.24, 0.012, s * 0.9, 0.4, TAIL_Z), 0xffb030);
  }
  lamp(box(0.1, 0.035, 0.012, 0, 0.262, TAIL_Z + 0.006), 0xffb030);
  const lampMesh = new Mesh(mergeAll(lamps), new MeshBasicMaterial({ vertexColors: true }));
  lampMesh.name = 'car-lamps';

  group.add(body, trimMesh, lampMesh, windscreen);
  return { group, windscreen };
}

