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
import { box, colored, limb, prism, ribbon } from './geo.ts';
import { HOOD_Z, NOSE_Z, hoodSection } from './hood.ts';
import { archBottom, cutBelow, loft, samples, sectionProfile, sectionTrack, topAt, track } from './loft.ts';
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
const RIM = 0x4a5256;
const DISC = 0x3a3f42;

interface Part {
  stations: LoftStation[];
  /** Livery panel, or a solid swatch. */
  paint: PanelName | Swatch;
  /** Mirror the girth (for the -x copy of a pod or fender, so its livery mirrors too). */
  mirror?: boolean;
  half?: number;
  /** Colour of the flat end faces, if not the livery's. */
  capPaint?: Swatch;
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
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
  g.setAttribute('uv', new Float32BufferAttribute(d.uvs, 2));
  g.setIndex(d.indices);
  g.computeVertexNormals();
  weldArchNormals(g, p.stations, 2 * half - 1);
  return g;
}

/**
 * At a wheel arch two rings lie millimetres apart. Each only sees the curvature on its own side, which
 * would show as a line across the crest: give both the average normal wherever the surface is smooth.
 */
function weldArchNormals(g: BufferGeometry, stations: LoftStation[], ring: number): void {
  const n = g.getAttribute('normal');
  for (let s = 0; s < stations.length - 1; s++) {
    if ((stations[s + 1] as LoftStation).z - (stations[s] as LoftStation).z > 0.005) continue;
    for (let k = 0; k < ring; k++) {
      const [a, b] = [s * ring + k, (s + 1) * ring + k];
      const v = [n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)] as const;
      const l = Math.hypot(...v);
      if (l < 1.9) continue; // more than about 36 degrees apart: a real edge
      for (const i of [a, b]) n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l);
    }
  }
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
const sideGirth = (stations: LoftStation[]): SideGirth => {
  return (z, y) => {
    let k = 0;
    while (k < stations.length - 2 && (stations[k + 1] as LoftStation).z < z) k++;
    const [a, b] = [stations[k] as LoftStation, stations[k + 1] as LoftStation];
    const f = Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z)));
    return girthAt(a.profile, y) * (1 - f) + girthAt(b.profile, y) * f;
  };
};

// ---------------------------------------------------------------------------------------------------
// Body parts

const TAIL_Z = 2.375;

/** Low shoulders between hood and pods: they rise from the splitter to the deck beside the cockpit. */
const shoulder = sectionTrack({
  hw: [[-2.325, 0.46], [-2.2, 0.55], [-2.05, 0.62], [-0.85, 0.62]],
  yt: [[-2.325, 0.075], [-2.22, 0.135], [-2.05, 0.22], [-1.75, 0.34], [-1.4, 0.44], [-1.05, 0.49], [-0.92, 0.497], [-0.85, 0.46]],
  yb: [[-2.325, 0.05], [-0.85, 0.07]],
  n: [[-2.325, 10], [-0.85, 10]],
});

/** Deck: door sides with the number panels, a flat top at shoulder height, pinched towards the rear. */
const deck = sectionTrack({
  hw: [[-0.98, 0.9], [-0.85, 0.925], [-0.3, 0.925], [0.0, 0.88], [0.35, 0.8], [0.7, 0.72], [1.2, 0.6], [2.3, 0.55]],
  hwb: [[-0.98, 0.9], [-0.3, 0.915], [-0.05, 0.78], [0.3, 0.66], [0.8, 0.58], [2.3, 0.5]],
  yt: [[-0.98, 0.45], [-0.9, 0.497], [-0.6, 0.515], [0.2, 0.5], [0.8, 0.52], [1.4, 0.53], [2.0, 0.5], [2.3, 0.45]],
  yb: [[-0.98, 0.07], [1.6, 0.07], [2.3, 0.24]],
  ym: [[-0.98, 0.4], [-0.4, 0.42], [0.3, 0.42], [2.3, 0.4]],
  n: [[-0.98, 6], [0.3, 5], [2.3, 5]],
  nb: [[-0.98, 14], [-0.3, 14], [0.3, 5], [2.3, 6]],
});

/** Front fender pods: tall flat-topped boxes with a raked, rounded front face holding the headlight. */
const POD_FRONT_Z = -2.05;
const frontArch = archBottom(FRONT_AXLE.z, FRONT_AXLE.y, 0.385, 0.075, 0.322);
const frontPod = sectionTrack({
  cx: [[POD_FRONT_Z, 0.733], [-1.82, 0.747], [-0.95, 0.747], [-0.8, 0.735], [-0.6, 0.71]],
  hw: [[POD_FRONT_Z, 0.15], [-2.02, 0.17], [-1.95, 0.186], [-1.82, 0.2], [-0.97, 0.198], [-0.85, 0.175], [-0.6, 0.13]],
  yt: [[POD_FRONT_Z, 0.4], [-2.032, 0.47], [-1.99, 0.55], [-1.92, 0.625], [-1.82, 0.672], [-1.7, 0.697], [-1.48, 0.707], [-1.3, 0.7], [-1.12, 0.67], [-0.95, 0.598], [-0.82, 0.535], [-0.7, 0.485], [-0.6, 0.44]],
  yb: [[POD_FRONT_Z, 0.075], [-0.6, 0.075]],
  ym: [[POD_FRONT_Z, 0.32], [-1.96, 0.45], [-1.5, 0.5], [-0.95, 0.42], [-0.6, 0.35]],
  n: [[POD_FRONT_Z, 4], [-1.9, 4.6], [-1.0, 4.6], [-0.6, 4]],
  nb: [[POD_FRONT_Z, 9], [-0.6, 14]],
});

/** Rear fenders: a bulbous front face over the undercut, a long flat top, dipping to the tail. */
const rearArch = archBottom(REAR_AXLE.z, REAR_AXLE.y, 0.375, 0, 0.318);
const rearFender = sectionTrack({
  cx: [[0.29, 0.7], [0.4, 0.71], [0.7, 0.735], [1.2, 0.74], [2.33, 0.74]],
  hw: [[0.25, 0.05], [0.3, 0.11], [0.37, 0.158], [0.52, 0.188], [0.75, 0.2], [1.2, 0.205], [2.33, 0.2]],
  yt: [[0.25, 0.4], [0.3, 0.47], [0.37, 0.55], [0.51, 0.65], [0.66, 0.705], [0.9, 0.725], [1.6, 0.728], [1.85, 0.695], [2.1, 0.642], [2.33, 0.61]],
  yb: [[0.25, 0.37], [0.33, 0.35], [0.45, 0.31], [0.7, 0.25], [1.25, 0.2], [2.02, 0.16], [2.33, 0.18]],
  ym: [[0.25, 0.385], [0.4, 0.44], [0.8, 0.5], [2.33, 0.45]],
  n: [[0.29, 2.4], [0.62, 3.4], [1.2, 4.2], [2.33, 4.2]],
  nb: [[0.29, 2.4], [0.7, 4], [1.2, 10], [2.33, 12]],
});
/** Roof scoop: a narrow snorkel whose spine runs back into the engine cover and the fin. */
const scoop = sectionTrack({
  hw: [[-0.5, 0.122], [-0.3, 0.12], [0.1, 0.095], [0.6, 0.05], [1.0, 0.02]],
  yt: [[-0.5, 1.058], [-0.3, 1.068], [0.1, 1.06], [0.4, 1.01], [0.7, 0.92], [1.0, 0.8]],
  yb: [[-0.5, 0.985], [-0.38, 0.95], [0.1, 0.9], [1.0, 0.6]],
  n: [[-0.5, 5], [0.0, 3.5], [1.0, 2.5]],
  nb: [[-0.5, 5], [1.0, 5]],
});

/** Canopy behind the glass: roof line, half width at the belt and the squareness of the roof. */
const ROOF_BASE = 0.52;
const roofTop = track([[-0.72, 0.945], [-0.58, 0.977], [-0.4, 0.995], [-0.15, 1.0], [0.15, 0.985], [0.45, 0.93], [0.8, 0.8], [1.2, 0.68], [1.7, 0.55], [2.05, 0.46]]);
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
    const ry = ROOF_BASE + (roofTop(z) - ROOF_BASE) * Math.cos(phi) ** e;
    top.push([c.x + (rx - c.x) * w, c.y + (ry - c.y) * w]);
  }
  // Below the bubble the sides drop straight into the deck.
  const kept = top.filter((p) => p[1] > ROOF_BASE - 0.06);
  const edge = (kept.length > 2 ? kept : top.slice(0, 3)).at(-1) as P2;
  return [[0, 0.3], [edge[0] + 0.004, 0.3], ...(kept.length > 2 ? kept : top.slice(0, 3)).reverse()];
}

function bodyParts(): Part[] {
  const parts: Part[] = [];
  parts.push({ stations: stationsOf(samples(HOOD_Z, -0.6, 0.075, [-1.13, -1.09, -1.02, -0.98, -0.95, -0.87, -0.84, -2.275, -2.255, -2.23]), hoodSection), paint: 'hood', half: 16 });
  parts.push({ stations: stationsOf(samples(-2.325, -0.85, 0.095), shoulder), paint: 'shoulder', half: 9 });
  parts.push({ stations: stationsOf(samples(-0.98, 2.3, 0.1, [-0.93]), deck), paint: 'deck', capPaint: 'carbon', half: 16 });
  const zf = samples(POD_FRONT_Z, -0.6, 0.06, [...frontArch.breaks, -2.044, -2.032, -2.017, -1.965, -1.9, -0.92, -0.86, -0.8, -0.74]);
  const zr = samples(0.25, 2.33, 0.075, [...rearArch.breaks, 0.275, 0.3, 0.35]);
  for (const mirror of [false, true]) {
    parts.push({ stations: stationsOf(zf, frontPod, mirror, frontArch.at), paint: 'frontPod', mirror, capPaint: 'teal', half: 18 });
    parts.push({ stations: stationsOf(zr, rearFender, mirror, rearArch.at), paint: 'rearFender', mirror, capPaint: 'carbon', half: 17 });
  }
  parts.push({ stations: stationsOf(samples(-0.5, 1.0, 0.1), scoop), paint: 'tealDark', half: 9 });
  parts.push({
    stations: samples(CANOPY_START, 2.05, 0.075).map((z) => ({ z, cx: 0, profile: canopyProfile(z) })),
    paint: 'canopy',
    half: 22,
  });
  return parts;
}

/** Side outline (z, y) of the fin: level with the scoop, ending in a neck that carries the wing. */
const FIN: P2[] = [
  [-0.27, 1.0], [-0.27, 1.085], [-0.24, 1.095], [1.7, 1.088], [2.05, 1.085], [2.13, 1.06], [2.17, 1.01], [2.17, 0.9],
  [2.1, 0.9], [2.095, 0.97], [2.05, 0.995], [2.0, 0.97], [1.97, 0.88], [1.93, 0.55], [0.6, 0.55], [0.2, 0.9],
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
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** z of the pod's front face at (x from the pod centre, y): where the pod first reaches that height. */
function podFace(dx: number, y: number): number {
  const inside = (z: number) => {
    const s = frontPod(z);
    return topAt(s, s.cx + dx) >= y;
  };
  let lo = POD_FRONT_Z;
  if (inside(lo)) return lo;
  let hi = -1.7;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (inside(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** A rounded patch lying on the front face of a pod, lifted off it by `lift`. */
function facePatch(side: 1 | -1, x0: number, x1: number, y0: number, y1: number, lift: number, lean = 0, round = 5, seg = 8): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const [cx, cy, w, h] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= seg; i++) {
      // Square grid pulled into a superellipse, sheared by `lean`.
      const a = (2 * i) / seg - 1;
      const b = (2 * j) / seg - 1;
      const k = a || b ? Math.max(Math.abs(a), Math.abs(b)) / (Math.abs(a) ** round + Math.abs(b) ** round) ** (1 / round) : 1;
      const y = cy + h * b * k;
      const dx = cx + w * a * k + lean * b * k;
      const z = podFace(dx, y);
      pos.push(side * (frontPod(z).cx + dx), y + lift * 0.4, z - lift);
    }
  }
  const n = seg + 1;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * n + i;
      const q = [a, a + n, a + 1, a + 1, a + n, a + n + 1];
      idx.push(...(side > 0 ? q : q.reverse()));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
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
    trim(place(new LatheGeometry([new Vector2(0.17, h - 0.07), new Vector2(0.05, h - 0.06), new Vector2(0.05, h - 0.075), new Vector2(0.17, h - 0.08)], 12)), DISC),
  ];
  // Ten spokes in five pairs from the hub to the rim lip, set near the outer face.
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + (k % 2) * 0.12;
    const spoke = box(0.022, 0.026, rimR - 0.05, 0, 0, 0)
      .translate(0, h - 0.035, (rimR + 0.05) / 2 - 0.01)
      .rotateY(a);
    out.push(trim(place(spoke), RIM));
  }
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

/** Leading edge of the splitter (x, z): furthest forward in the middle, swept back to its corners. */
const SPLITTER: P2[] = Array.from({ length: 13 }, (_, i): P2 => {
  const x = -0.93 + (1.86 * i) / 12;
  return [x, NOSE_Z + 0.006 + 0.22 * (Math.abs(x) / 0.93) ** 3];
});

function trimParts(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  // Splitter with its raised corners, floor between the axles, rear floor.
  parts.push(
    trim(plate([...SPLITTER, [0.93, -1.7], [-0.93, -1.7]], 0.04, 0.065), CARBON),
    ...SPLITTER.slice(3, -3).map(([x, z], i) => {
      const [x1, z1] = SPLITTER[i + 2] as P2;
      return trim(plate([[x1, z1 - 0.005], [x, z - 0.005], [x, z + 0.02], [x1, z1 + 0.02]], 0.044, 0.068), YELLOW);
    }),
    trim(plate([[-0.6, -1.8], [0.6, -1.8], [0.6, -0.95], [-0.6, -0.95]], 0.04, 0.07), CARBON),
    trim(plate([[-0.94, -0.97], [0.94, -0.97], [0.94, 1.22], [-0.94, 1.22]], 0.04, 0.07), CARBON),
    trim(plate([[-0.58, 1.2], [0.58, 1.2], [0.58, 1.95], [-0.58, 1.95]], 0.04, 0.07), CARBON),
  );
  // Diffuser: an upswept plate with vertical strakes, and the crash structure above it.
  parts.push(trim(prism([[1.95, 0.05], [TAIL_Z, 0.2], [TAIL_Z, 0.225], [1.95, 0.08]], 'x', -0.9, 0.9), CARBON));
  for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) {
    parts.push(trim(prism([[1.9, 0.045], [TAIL_Z, 0.08], [TAIL_Z, 0.21], [1.9, 0.07]], 'x', x - 0.008, x + 0.008), CARBON));
  }
  parts.push(trim(box(0.24, 0.12, 0.12, 0, 0.35, 2.33), CARBON));

  // Rear wing: main plane and flap between the end plates, hung from the fin.
  const wingX = 0.885;
  parts.push(
    trim(prism([[2.05, 0.885], [2.1, 0.905], [2.2, 0.905], [2.28, 0.895], [2.18, 0.875], [2.1, 0.87]], 'x', -wingX, wingX), CARBON),
    trim(prism([[2.27, 0.905], [2.3, 0.905], [2.365, 0.96], [2.36, 0.968], [2.3, 0.922]], 'x', -wingX, wingX), YELLOW),
  );
  for (const s of [-1, 1] as const) {
    const at = (x: number) => s * x;
    // End plate above the fender, and the taller side plate closing the rear corner down to the floor.
    parts.push(
      trim(prism([[2.03, 0.72], [2.1, 0.62], [TAIL_Z, 0.58], [TAIL_Z, 1.075], [2.03, 1.075]], 'x', at(wingX), at(wingX + 0.014)), TEAL_DARK),
      trim(prism([[2.03, 0.12], [2.36, 0.12], [TAIL_Z, 0.2], [TAIL_Z, 0.6], [2.1, 0.63], [2.03, 0.56]], 'x', at(0.934), at(0.948)), CARBON),
    );
    // Louvre over the front wheel, let into the crest.
    for (let k = 0; k < 4; k++) {
      const z = -1.5 + k * 0.075;
      parts.push(trim(box(0.2, 0.012, 0.034, at(0.745), frontPod(z).yt, z), CARBON));
    }
    // Mirror on a stalk rising from the deck behind the pod.
    parts.push(
      trim(limb([at(0.76), 0.5, -0.74], [at(0.81), 0.7, -0.64], 0.017, 6), CARBON),
      trim(prism([[0.71, 0.685], [0.91, 0.685], [0.925, 0.702], [0.92, 0.762], [0.895, 0.776], [0.725, 0.772], [0.705, 0.752]].map(([x, y]): P2 => [at(x as number), y as number]), 'z', -0.68, -0.55), TEAL_DARK),
      trim(box(0.18, 0.06, 0.006, at(0.813), 0.729, -0.547), 0x8fa0a6),
    );
    // Headlight: a black surround on the raked front face of the pod with a smoky lens in it.
    parts.push(
      trim(facePatch(s, -0.152, 0.152, 0.33, 0.655, 0.006, 0.006, 5.5), CARBON),
      trim(facePatch(s, -0.134, 0.134, 0.352, 0.636, 0.01, 0.006, 5), 0x232c31),
    );
    // Dark lower edge of the pod front.
    parts.push(trim(facePatch(s, -0.145, 0.145, 0.07, 0.2, 0.004, 0, 14, 6), CARBON));
    // Dive planes on the outer front corners.
    for (const [y, l] of [[0.17, 0.3], [0.27, 0.26]] as const) {
      parts.push(trim(prism([[-2.1, y], [-2.1 + l, y + 0.09], [-2.1 + l, y + 0.1], [-2.1, y + 0.01]], 'x', at(0.86), at(0.95)), CARBON));
    }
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

/** Arm and blade lying along the lower edge of the glass, from the pivot on the centreline to +x. */
function wiper(): BufferGeometry[] {
  const at = (s: number, t: number, lift: number) => {
    const p = glassPoint(s, t, GLASS_LIFT + lift);
    return [p.x, p.y, p.z] as [number, number, number];
  };
  const row = (t: number, lift: number) => Array.from({ length: 11 }, (_, i) => at(0.47 - i * 0.034, t, lift));
  const arm = Array.from({ length: 7 }, (_, i) => at(0.51 - i * 0.045, -0.012 + i * 0.003, 0.018));
  return [
    trim(ribbon(row(0.024, 0.002), row(0.01, 0.014)), CARBON),
    ...arm.slice(1).map((p, i) => trim(limb(arm[i] as [number, number, number], p, 0.005, 5), 0x3c4448)),
    trim(limb(at(0.51, -0.014, 0), at(0.51, -0.014, 0.026), 0.013, 8), 0x3c4448),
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
    mergeAll([...parts.map(partGeometry), finGeometry()]),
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
    // In each lens: two rows of square projectors and a slim daytime light down the outer edge.
    for (const x of [-0.092, -0.012]) {
      lamp(facePatch(s, x, x + 0.068, 0.385, 0.44, 0.014, 0, 6, 4), 0xfff3dc);
      lamp(facePatch(s, x, x + 0.068, 0.462, 0.505, 0.014, 0, 6, 4), 0x59656b);
    }
    lamp(facePatch(s, 0.092, 0.104, 0.385, 0.585, 0.014, 0.004, 10, 8), 0xbfe8ff);
    lamp(box(0.035, 0.24, 0.012, s * 0.9, 0.4, TAIL_Z), 0xffb030);
  }
  lamp(box(0.1, 0.05, 0.012, 0, 0.35, TAIL_Z + 0.02), 0xffb030);
  const lampMesh = new Mesh(mergeAll(lamps), new MeshBasicMaterial({ vertexColors: true }));
  lampMesh.name = 'car-lamps';

  group.add(body, trimMesh, lampMesh, windscreen);
  return { group, windscreen };
}

