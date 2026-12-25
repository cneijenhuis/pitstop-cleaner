import type { BufferGeometry } from 'three';
import { BufferGeometry as Geometry, Float32BufferAttribute, SphereGeometry } from 'three';
import { HYPERCAR } from '../../cars/hypercar.ts';
import { canopyHeight } from '../canopy.ts';
import { WELL, WIPER, filler, glassSeal, mergeAll, plate, trim, wiper } from '../car.ts';
import { box, limb, prism, ribbon } from '../geo.ts';
import { creasedNormals } from '../normals.ts';
import { loft, samples, track } from '../loft.ts';
import type { P2 } from '../loft.ts';
import { FRONT_AXLE, REAR_AXLE, hub } from '../wheels.ts';
import { CHEEK, PLATE_X, VENT, chin, chinRow, frontRimLine, halves, noseAt } from './body.ts';
import { FRONT_FLOOR, FRONT_OPENING, FRONT_START, HOLLOW, HOOD_OUTLET, LOUVRES, REAR_OPENING, TAIL_END, frontSkin, hollowAt, outline, rearSkin, smooth } from './form.ts';
import type { Opening, Skin, V3 } from './form.ts';
import { CARBON_HEX as CARBON } from './livery.ts';

/* Everything of the Hypercar that is not painted: carbon, floor, wells, lenses, mirrors, the wing. And its lamps. */

const YELLOW = 0xe0a410;
const LENS = 0x0b0f12;
/** Lit edges of bare carbon: a shade above the rest, so that its shape shows. */
const WEAVE = 0x1b272f;
/** What is seen of the floor and the duct from above: a little lighter, or it is a black hole. */
const TRAY = 0x2b353b;

const mirrored = (rows: V3[][], hex: number, flip = false) => {
  const g = halves(rows, flip);
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  return trim(creasedNormals(g, 40), hex);
};
/** Rows from left to right, front to back, smoothly shaded. */
const ribbonRows = (rows: V3[][]) => mergeAll(rows.slice(1).map((r, i) => ribbon(r, rows[i] as V3[])));
/** The same prism on both sides of the car. */
const pair = (make: (s: 1 | -1) => BufferGeometry, hex: number) => ([1, -1] as const).map((s) => trim(make(s), hex));

// ---------------------------------------------------------------------------------------------------
// Nose

/** Leading edge of the splitter, and the height of its blade: high at both sides of the middle, low at the tips. */
const splitterEdge = track([[0, -2.54], [0.4, -2.525], [0.7, -2.475], [0.9, -2.41], [0.99, -2.36]]);
const splitterTop = track([[0, 0.118], [0.12, 0.119], [0.4, 0.148], [0.6, 0.126], [0.8, 0.09], [0.92, 0.066], [0.99, 0.04]]);
const SPLITTER_X = [0, 0.08, 0.16, 0.25, 0.33, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.87, 0.93, 0.97, 0.995];

function splitter(): BufferGeometry[] {
  const line = (dy: number, dz: number, z?: number) => SPLITTER_X.map((x): V3 => [x, splitterTop(x) + dy, z ?? splitterEdge(x) + dz]);
  return [
    mirrored([line(-0.022, 0.01), line(-0.018, 0.001), line(-0.004, 0), line(0, 0.01), line(0.002, 0.09), line(0.0, 0, -2.0)], CARBON),
    mirrored([line(-0.022, 0.01), line(-0.022, 0, -2.0)], WELL, true),
  ];
}

/** Outline of the cheek in plan: the rim from the mouth round the corner, with the length along it. */
const CHEEK_LINE = frontRimLine(CHEEK);
const CHEEK_AT: number[] = [0];
CHEEK_LINE.forEach(([x, , z], i) => {
  const p = CHEEK_LINE[i - 1];
  if (p) CHEEK_AT.push((CHEEK_AT[i - 1] as number) + Math.hypot(x - p[0], z - p[2]));
});
/** A point of the cheek: `s` metres along its outline from the mouth, at the height `y` or, below 0, under the rim. */
function cheek(s: number, y: number, lift = 0): V3 {
  let i = 1;
  while (i < CHEEK_AT.length - 1 && (CHEEK_AT[i] as number) < s) i++;
  const [a, b] = [CHEEK_LINE[i - 1] as V3, CHEEK_LINE[i] as V3];
  const [a0, a1] = [CHEEK_AT[i - 1] as number, CHEEK_AT[i] as number];
  const t = (s - a0) / (a1 - a0);
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const l = Math.hypot(dx, dz);
  return [a[0] + dx * t + (-dz / l) * -lift, y < 0 ? a[1] + (b[1] - a[1]) * t + y : y, a[2] + dz * t + (dx / l) * -lift];
}

/** The lamp cluster: a dark lens round the corner, by `s`: its lower and upper edge. */
const lensLow = track([[0.05, 0.262], [0.09, 0.232], [0.3, 0.235], [0.42, 0.262], [0.5, 0.3]]);
const lensHigh = track([[0.05, -0.05], [0.24, -0.042], [0.31, -0.03], [0.42, -0.018], [0.5, -0.012]]);
const LENS_S = [0.05, 0.07, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5];
const lensY = (s: number, t: number) => {
  const low = lensLow(s);
  const high = cheek(s, lensHigh(s))[1];
  return low + (high - low) * t;
};

/** The light bar under the edge of the nose, sloping down towards the middle. */
const BAR_X = [0.4, 0.47, 0.54, 0.62, 0.7, 0.77, 0.83, 0.865, 0.885];
/** It is slim towards the middle and ends in a point outside. */
const barDepth = track([[0.4, 0.42], [0.62, 0.6], [0.83, 0.86], [0.865, 0.75], [0.885, 0.08]]);
const bar = (down: number, out: number) => BAR_X.map((x): V3 => {
  const dy = down * barDepth(x);
  const [px, y, z] = noseAt(x);
  // Along the outline's normal in plan, as near as needed.
  const lean = 0.35 + 0.6 * x * x;
  return [px + out * lean, y + dy, z - out];
});

/** The lens goes on over the edge outside the light bar, to three round lamps on the shoulder. */
const shoulder = (u: number, w: number, lift: number): V3 => { const [x, y, z] = frontSkin.at(u, w); return [x + 0.6 * lift, y + 0.6 * lift, z - 0.5 * lift]; };
const SHOULDER_U = [0.93, 0.945, 0.96, 0.975, 0.99, 1];
const SHOULDER_W = track([[0.93, -2.405], [0.96, -2.35], [0.98, -2.33], [1, -2.325]]);
const TRIO = [[0.948, -2.452], [0.969, -2.44], [0.965, -2.395]] as const;

// ---------------------------------------------------------------------------------------------------
// Openings

/** A dark rim standing a few millimetres off the skin round an opening, and the edge of the panel below it. */
function rim(skin: Skin, o: Opening, wide: number, deep: number, hex: number): BufferGeometry[] {
  const line = outline(o.inside, o.middle, 44);
  line.push(line[0] as P2);
  const ring = (k: number, dy: number) => line.map(([x, z]): V3 => {
    const [dx, dz] = [x - o.middle[0], z - o.middle[1]];
    const l = Math.hypot(dx, dz);
    const [px, pz] = [x + (dx / l) * k, z + (dz / l) * k];
    return [px, skin.top(px, pz) + dy, pz];
  });
  return [mirrored([ring(wide, 0.0015), ring(-0.004, 0.0035), ring(-0.004, -deep)], hex)];
}

/** The fairing in front of a tyre: from the front edge of the opening up over the tread. */
function fairing(skin: Skin, xs: number[], front: (x: number) => number, back: number, crown: (x: number) => number): BufferGeometry[] {
  const rows = [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((t) => xs.map((x): V3 => {
    const z0 = front(x);
    const y0 = skin.top(x, z0) - 0.03;
    const z = z0 + (back - z0) * t;
    return [x, y0 + (crown(x) - y0) * (1 - (1 - t) ** 1.7), z];
  }));
  const last = rows.at(-1) as V3[];
  return [
    mirrored(rows, CARBON),
    mirrored([last, last.map(([x, y, z]): V3 => [x, y - 0.014, z + 0.004]), last.map(([x, y, z]): V3 => [x, y - 0.2, z - 0.03])], WELL),
    // Its upright side towards the middle of the car.
    mirrored([rows.map((r) => r[0] as V3), rows.map(([p]): V3 => [(p as V3)[0], (p as V3)[1] - 0.14, (p as V3)[2]])], CARBON, true),
  ];
}

// ---------------------------------------------------------------------------------------------------
// Roof, spine and wing

/** Sections of the intake on the roof and of the spine behind it, which falls into the fin. */
const spine = {
  half: track([[-0.06, 0.17], [0.1, 0.172], [0.35, 0.155], [0.7, 0.115], [1.0, 0.075], [1.3, 0.03], [1.5, 0.012]]),
  top: track([[-0.06, 1.108], [0.05, 1.12], [0.25, 1.113], [0.5, 1.075], [0.8, 0.995], [1.1, 0.9], [1.35, 0.82], [1.5, 0.76]]),
};
function spineGeometry(): BufferGeometry {
  const zs = [-0.06, 0.05, 0.16, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88, 1.0, 1.12, 1.24, 1.36, 1.48];
  const d = loft(
    zs.map((z) => {
      const [w, top] = [spine.half(z), spine.top(z)];
      const foot = canopyHeight(Math.min(w + 0.02, 0.2), z) - 0.02;
      const k = smooth(0, 0.5, z);
      const profile: P2[] = [[0, foot], [w + 0.012 * k, foot], [w, foot + (top - foot) * 0.35]];
      // Upright sides and a rounded edge at the front; further back it slims to a ridge.
      for (let i = 0; i <= 8; i++) {
        const a = ((i / 8) * Math.PI) / 2;
        const e = 0.35 + 0.65 * k;
        profile.push([w * (1 - 0.45 * k * (i / 8)) * Math.cos(a) ** e, foot + (top - foot) * (0.5 + 0.5 * Math.sin(a) ** e)]);
      }
      return { z, cx: 0, profile };
    }),
    { half: 13, capStart: true, capEnd: true },
  );
  const g = new Geometry();
  g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
  g.setAttribute('uv', new Float32BufferAttribute(d.uvs, 2));
  g.setIndex(d.indices);
  return creasedNormals(g, 40);
}

/** Side outline (z, y) of the fin, in convex pieces: the ridge along the spine, and the tall end between the wing's plates. */
const FIN: P2[][] = [
  [[0.25, 1.05], [0.25, 1.125], [0.7, 1.095], [0.7, 0.95]],
  [[0.7, 0.9], [0.7, 1.095], [1.34, 1.03], [1.34, 0.6]],
  [[1.34, 0.5], [1.34, 1.03], [1.62, 1.16], [1.62, 0.45]],
  [[1.62, 0.45], [1.62, 1.16], [2.3, 1.165], [2.36, 1.15], [2.36, 1.0], [2.28, 0.44]],
];

/** Upper face of a wing: its section (z, y), closed. */
const MAIN: P2[] = [[2.06, 0.9], [2.1, 0.914], [2.2, 0.92], [2.33, 0.93], [2.33, 0.924], [2.2, 0.897], [2.1, 0.888]];
const FLAP: P2[] = [[2.335, 0.934], [2.36, 0.941], [2.48, 0.96], [2.485, 0.952], [2.37, 0.926], [2.345, 0.924]];

// ---------------------------------------------------------------------------------------------------

export function trimmings(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const add = (...g: BufferGeometry[]) => parts.push(...g);

  // Nose: the mouth is a dark hollow from under the nose down to the splitter.
  add(
    ...splitter(),
    mirrored([chinRow(1, 0.03), chinRow(1, 0.5)], WELL, true),
    trim(box(1.36, 0.26, 0.02, 0, 0.18, -2.02), WELL),
  );
  // Ducts beside the nose's middle, under the light bars.
  add(...pair((s) => {
    const a = [0.37, 0.43, 0.5, 0.57, 0.63].map((x): V3 => { const [px, , z] = noseAt(x); return [s * px, chin(x) + 0.012, z + 0.012]; });
    const b = [0.37, 0.43, 0.5, 0.57, 0.63].map((x, i): V3 => { const [px, y, z] = noseAt(x); return [s * px, Math.max(y - 0.04, chin(x) + 0.012 + 0.012 * i), z + 0.004 - 0.008]; });
    return s > 0 ? ribbon(a, b) : ribbon(b, a);
  }, 0x07090a));
  for (const s of [1, -1] as const) {
    // Struts from the nose to the splitter, thin rods further out, and the wall of the mouth.
    add(
      trim(prism([[-2.47, 0.28], [-2.43, 0.28], [-2.45, 0.11], [-2.505, 0.11]], 'x', s * 0.108, s * 0.118), 0x5d656a),
      trim(limb([s * 0.36, 0.27, -2.42], [s * 0.36, 0.14, -2.46], 0.004, 6), 0x5d656a),
      trim(prism([[-2.345, 0.09], [-2.345, 0.29], [-2.0, 0.34], [-2.0, 0.06]], 'x', s * (CHEEK - 0.012), s * (CHEEK + 0.002)), CARBON),
    );
    // The dark foot of the cheek, down to the splitter, and on along the flank to the wheel.
    const foot = [0, 0.1, 0.2, 0.28, 0.36, 0.44, 0.54, 0.64];
    const low = foot.map((d): V3 => { const p = cheek(d, FRONT_FLOOR + 0.004, -0.004); return [s * p[0], p[1], p[2]]; });
    const under = foot.map((d): V3 => { const p = cheek(d, 0.07, -0.02); return [s * p[0], p[1], p[2]]; });
    add(trim(s > 0 ? ribbon(low, under) : ribbon(under, low), CARBON));
    // Lens of the lamps.
    const face = (t: number, lift: number) => LENS_S.map((d): V3 => { const p = cheek(d, lensY(d, t), lift); return [s * p[0], p[1], p[2]]; });
    for (const [a, b] of [[0, 0.5], [0.5, 1]] as P2[]) add(trim(s > 0 ? ribbon(face(b, 0.004), face(a, 0.004)) : ribbon(face(a, 0.004), face(b, 0.004)), LENS));
    // Small round lamps in the lens, three rows and five columns.
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 4; j++) {
        const d = 0.1 + 0.075 * i;
        const y = lensY(d, 0.14 + 0.2 * j);
        const [p, q] = [cheek(d, y, 0.004), cheek(d, y, 0.0055)];
        add(trim(limb([s * p[0], p[1], p[2]], [s * q[0], q[1], q[2]], 0.0125, 8), 0x2b3338));
      }
    }
    if (s > 0) {
      const at = (t: number) => SHOULDER_U.map((u): V3 => shoulder(u, FRONT_START + (SHOULDER_W(u) - FRONT_START) * t, 0.004));
      add(mirrored([at(0), at(0.35), at(0.7), at(1)], LENS));
    }
    for (const [u, w] of TRIO) {
      const [p, q] = [shoulder(u, w, 0.003), shoulder(u, w, 0.008)];
      add(trim(limb([s * p[0], p[1], p[2]], [s * q[0], q[1], q[2]], 0.017, 12), 0x7b868b));
    }
    // A vent slot between the lens and the mouth.
    const slot = (d: number) => [cheek(d, 0.225, 0.003), cheek(d, 0.3, 0.003)].map(([x, y, z]): V3 => [s * x, y, z]);
    add(trim(s > 0 ? ribbon(slot(0.026), slot(0.012)) : ribbon(slot(0.012), slot(0.026)), WELL));
  }

  // Wheel openings with their fairings, and the small outlets in the hood.
  add(
    ...rim(frontSkin, FRONT_OPENING, 0.007, 0.02, WIPER),
    ...rim(rearSkin, REAR_OPENING, 0.007, 0.02, WIPER),
    ...fairing(frontSkin, [0.515, 0.55, 0.6, 0.66, 0.72, 0.78, 0.83, 0.87], (x) => -2.06 + 0.28 * smooth(0.6, 0.88, x), -1.78, (x) => 0.635 + 0.075 * smooth(0.5, 0.85, x)),
    ...fairing(rearSkin, [0.515, 0.56, 0.62, 0.68, 0.74, 0.8, 0.87], () => 0.98, 1.34, (x) => 0.655 + 0.075 * smooth(0.5, 0.85, x)),
  );
  // Pockets below those outlets: the floor rises to the back, walls on both sides and in front.
  for (const s of [1, -1] as const) {
    const x = s * HOOD_OUTLET.middle[0];
    const h = (z: number) => frontSkin.top(HOOD_OUTLET.middle[0], z);
    const [z0, z1] = [-1.714, -1.53];
    add(trim(prism([[z0, h(z0) - 0.05], [-1.6, h(-1.6) - 0.032], [z1, h(z1) - 0.004], [z1, h(z1) - 0.07], [z0, h(z0) - 0.1]], 'x', x - 0.078, x + 0.078), 0x073f45));
    for (const e of [-0.079, 0.077]) add(trim(prism([[z0, frontSkin.top(x + e, z0) - 0.001], [z1, frontSkin.top(x + e, z1) - 0.001], [z1, h(z1) - 0.07], [z0, h(z0) - 0.1]], 'x', x + e, x + e + 0.002), 0x052e33));
    add(trim(box(0.158, 0.09, 0.004, x, h(z0) - 0.047, z0), 0x040505));
  }

  // Floor from axle to axle, wells of the wheels, and what closes the car below its skins.
  add(
    trim(plate([[-0.93, -1.15], [0.93, -1.15], [0.955, -0.6], [0.955, 0.95], [0.9, 1.18], [-0.9, 1.18], [-0.955, 0.95], [-0.955, -0.6]], 0.045, 0.072), TRAY),
    trim(plate([[-0.72, -2.02], [0.72, -2.02], [0.72, -1.1], [-0.72, -1.1]], 0.045, 0.07), WELL),
    trim(plate([[-0.68, 1.1], [0.68, 1.1], [0.68, 2.1], [-0.68, 2.1]], 0.045, 0.07), WELL),
  );
  for (const s of [1, -1] as const) {
    const at = (x: number) => s * x;
    add(
      // Inner walls of the wells, open towards the wheel.
      trim(prism([[-2.0, 0.06], [-2.0, 0.44], [-1.7, 0.52], [-1.3, 0.56], [-1.12, 0.45], [-1.12, 0.06]], 'x', at(0.49), at(0.505)), WELL),
      trim(prism([[1.05, 0.06], [1.05, 0.44], [1.2, 0.46], [1.95, 0.45], [2.1, 0.4], [2.1, 0.06]], 'x', at(0.49), at(0.505)), WELL),
      trim(prism([[0.5, 0.3], [0.53, 0.3], [0.53, 0.06], [0.5, 0.06]].map(([x, y]): P2 => [at(x as number) * 1.0, y as number]), 'z', -1.12, -1.1), WELL),
      // The flank below the sill is cut away over the floor: a dark wall further in, and the outlet's upright in it.
      trim(prism([[-0.9, 0.06], [-0.9, 0.3], [1.05, 0.38], [1.12, 0.06]], 'x', at(0.74), at(0.752)), WEAVE),
      trim(prism([[0.36, 0.07], [0.36, 0.3], [0.56, 0.3], [0.56, 0.07]], 'x', at(0.75), at(0.86)), CARBON),
      // Walls ahead of and behind the wheels.
      trim(prism([[0.5, 0.06], [0.93, 0.06], [0.93, 0.42], [0.5, 0.45]].map(([x, y]): P2 => [at(x as number), y as number]), 'z', -1.08, -1.065), WELL),
      trim(prism([[0.5, 0.06], [0.94, 0.06], [0.94, 0.5], [0.5, 0.46]].map(([x, y]): P2 => [at(x as number), y as number]), 'z', 1.1, 1.115), WELL),
      // A low blade along the edge of the floor.
      trim(prism([[-0.92, 0.05], [-0.92, 0.1], [0.98, 0.085], [1.1, 0.05]], 'x', at(0.95), at(0.962)), CARBON),
    );
  }

  // The duct behind the arches: a carbon tray from under the arch up to the edge of the deck, with vanes in it.
  const tray = (z: number, y: number, xs: number[]) => xs.map((x): V3 => [x, y, z]);
  const [near, far] = [[0.44, 0.5, 0.56, 0.62, 0.675], [0.675, 0.75, 0.83, 0.905]];
  add(
    mirrored([tray(-1.34, 0.385, near), tray(-1.26, 0.4, near), tray(-1.2, 0.42, near), tray(-1.168, 0.4395, near)], TRAY),
    mirrored([tray(-1.196, 0.39, far), tray(-1.185, 0.42, far), tray(-1.168, 0.436, far)], TRAY),
    ...[0.5, 0.545, 0.59, 0.635].flatMap((x) => pair((s) => prism([[-1.33, 0.385], [-1.31, 0.425], [-1.19, 0.442], [-1.17, 0.436]], 'x', s * (x - 0.002), s * (x + 0.002)), WIPER)),
  );

  // Under the slots in the deck, one dark trough. Its normals point down, away from the sun, or its sheen would be beige.
  {
    const across = [0.47, 0.472, 0.6, 0.74, 0.873, 0.875];
    const [ahead, behind] = [LOUVRES[0], LOUVRES[2]].map((l) => (l as { middle: P2 }).middle[1]) as P2;
    const line = (z: number, deep: number) => across.map((x, i): V3 => { const w = z + 0.18 * (x - 0.67); return [x, rearSkin.top(x, w) - (i % 5 ? deep : 0.004), w]; });
    const trough = mirrored([line(ahead - 0.032, 0.004), line(ahead - 0.03, 0.09), line(behind + 0.03, 0.09), line(behind + 0.032, 0.004)], 0x010101);
    const n = trough.getAttribute('normal');
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -0.8, -0.6);
    add(trough);
  }

  // The frame of the vents before the glass, and the screws of the cowl.
  {
    const xs = [VENT.x0, 0.09, 0.13, 0.17, 0.2, 0.23, VENT.x1];
    const at = (x: number, z: number, lift: number): V3 => [x, frontSkin.top(x, z) + lift, z];
    const edge = (k: number, lift: number) => {
      const line = [...xs.map((x) => at(x, VENT.front(x) - k, lift)), ...[...xs].reverse().map((x) => at(x, VENT.back(x) + k, lift))].map(([x, y, z], i): V3 => {
        const end = i === 0 || i === 13 ? -k : i === 6 || i === 7 ? k : 0;
        return [x + end, y, z];
      });
      return [...line, line[0] as V3];
    };
    add(mirrored([edge(0.009, 0.0005), edge(0.006, 0.006), edge(0.002, 0.006), edge(0, 0.002)], WEAVE));
    for (const [x, z] of [[0.31, -1.33], [0.3, -1.47], [0.275, -1.66], [0.14, -1.71], [0.04, -1.71], [0.035, -1.5]] as P2[]) {
      add(...pair((s) => limb([s * x, frontSkin.top(x, z) - 0.002, z], [s * x, frontSkin.top(x, z) + 0.002, z], 0.0034, 7), 0x46535a));
    }
  }

  // The hood's fin line, and the tow loop.
  const ridge = (dx: number, up: number) => samples(-2.42, -1.46, 0.1).map((z): V3 => [dx, frontSkin.top(0, z) + up * Math.min(1, (z + 2.42) / 0.2, 1), z]);
  add(trim(ribbon(ridge(0.0035, 0), ridge(0, 0.011)), WIPER), trim(ribbon(ridge(0, 0.011), ridge(-0.0035, 0)), WIPER));
  const loop = (a: number): V3 => {
    const z = -1.79 - 0.045 * Math.max(0, Math.sin(a));
    return [0.05 * Math.cos(a), frontSkin.top(0, z) + 0.006, z];
  };
  for (let i = 0; i < 8; i++) add(trim(limb(loop((i / 8) * Math.PI), loop(((i + 1) / 8) * Math.PI), 0.005, 6), 0x5d656a));
  add(trim(limb(loop(0), loop(Math.PI), 0.005, 6), 0x5d656a));

  // The hump of the wiper's drive at the foot of the glass, and the slot in the nose.
  add(trim(new SphereGeometry(1, 12, 6, 0, 2 * Math.PI, 0, Math.PI / 2).scale(0.022, 0.02, 0.07).translate(0, frontSkin.top(0, -1.4), -1.395), WIPER));
  add(trim(box(0.13, 0.022, 0.006, 0, 0.287, FRONT_START + 0.001), 0x050607));

  // Mirrors: carbon pods on stalks at the rear end of the arches.
  for (const s of [1, -1] as const) {
    const half = track([[-1.06, 0.035], [-1.03, 0.06], [-0.97, 0.076], [-0.87, 0.078]]);
    const d = loft([-1.06, -1.045, -1.02, -0.98, -0.93, -0.87].map((z) => {
      const [w, h] = [half(z), half(z) * 0.5];
      const profile = Array.from({ length: 17 }, (_, i): P2 => {
        const a = -Math.PI / 2 + (i / 16) * Math.PI;
        const f = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62;
        return [w * f(Math.cos(a)), 0.77 + h * f(Math.sin(a))];
      });
      return { z, cx: s * 0.895, profile };
    }), { half: 9, capStart: true, capEnd: true });
    const g = new Geometry();
    g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
    g.setAttribute('uv', new Float32BufferAttribute(d.uvs, 2));
    g.setIndex(d.indices);
    add(
      trim(creasedNormals(g, 40), WEAVE),
      trim(box(0.13, 0.058, 0.004, s * 0.895, 0.77, -0.868), 0x8fa0a6),
      trim(prism([[-1.1, 0.685], [-1.03, 0.66], [-0.92, 0.755], [-0.98, 0.755]], 'x', s * 0.872, s * 0.888), CARBON),
    );
  }

  // Roof: the intake with three openings, the camera on it, two small fins ahead of it, a light and an aerial.
  add(trim(spineGeometry(), CARBON));
  for (const x of [-0.108, 0, 0.108]) {
    const [w, y0, y1, r] = [0.049, 1.04, 1.1, 0.012];
    add(trim(prism([[x - w + r, y0], [x + w - r, y0], [x + w, y0 + r], [x + w, y1 - r], [x + w - r, y1], [x - w + r, y1], [x - w, y1 - r], [x - w, y0 + r]], 'z', -0.0665, -0.0605), 0x030404));
  }
  add(
    trim(box(0.03, 0.03, 0.06, 0, 1.13, 0.06), CARBON),
    trim(box(0.085, 0.012, 0.075, 0, 1.15, 0.06), WEAVE),
    trim(limb([0.12, canopyHeight(0.12, -0.2) - 0.01, -0.2], [0.12, 1.11, -0.17], 0.002, 5), WIPER),
  );
  add(...pair((s) => prism([[-0.44, 0.975], [-0.4, 1.035], [-0.36, 1.052], [-0.03, 1.052], [-0.03, 0.95]], 'x', s * 0.2, s * 0.206), CARBON));
  // The rain light behind the band: a clear cover on a dark base, three lenses in it. The camera's fin follows.
  {
    const y = (z: number) => canopyHeight(0, z);
    const row = (z: number, half: number, lift: number): V3[] => [-1, -0.33, 0.33, 1].map((k): V3 => [k * half, y(z) + lift, z]);
    const wedge = (z0: number, z1: number, a: number, b: number, low: number, high: number, hex: number) => trim(ribbonRows([row(z0, a, -0.004), row(z0 + 0.012, a - 0.004, low), row(z1, b, high), row(z1 + 0.004, b, -0.004)]), hex);
    add(wedge(-0.682, -0.592, 0.066, 0.046, 0.009, 0.019, WIPER), wedge(-0.672, -0.6, 0.056, 0.038, 0.0125, 0.0215, 0x9fb0b6));
    for (const x of [-0.026, 0, 0.026]) add(trim(limb([x, y(-0.637) + 0.012, -0.637], [x, y(-0.637) + 0.0195, -0.64], 0.0095, 10), 0x2a343a));
    add(trim(prism([[-0.56, 0.99], [-0.5, 1.045], [-0.47, 1.056], [-0.42, 1.056], [-0.42, 0.99]], 'x', -0.004, 0.004), WIPER));
  }
  for (const f of FIN) add(trim(prism(f, 'x', -0.007, 0.007), CARBON));

  // Wing: main plane and flap between the end plates, with low fences on it.
  add(trim(prism(MAIN, 'x', -PLATE_X, PLATE_X), CARBON), trim(prism(FLAP, 'x', -PLATE_X, PLATE_X), CARBON));
  add(trim(prism([[2.48, 0.956], [2.487, 0.956], [2.489, 0.944], [2.482, 0.944]], 'x', -PLATE_X, PLATE_X), YELLOW));
  add(...[-0.5, -0.25, 0.25, 0.5].flatMap((x) => [trim(prism([[2.2, 0.915], [2.24, 0.955], [2.47, 0.985], [2.47, 0.95]], 'x', x - 0.003, x + 0.003), CARBON)]));

  // Tail: the underside of its lip, the carbon edge of the hollow, the dark panel below it, the diffuser with its keel.
  const lip = (z: number, dy: number) => [0, 0.25, 0.5, HOLLOW.half / 0.94, 0.8, 1].map((u): V3 => { const p = rearSkin.at(u, z); return [p[0], (u < 1 ? p[1] - 0.02 : p[1]) + dy, z]; });
  const xs = [0, 0.12, 0.25, 0.36, 0.44, 0.5, 0.55, HOLLOW.half];
  const edge = (dy: number, z: number) => xs.map((x): V3 => { const p = hollowAt(x, HOLLOW.end); return [x, p[1] + dy, z]; });
  const across = [0, 0.05, 0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.58, 0.63, 0.66, 0.675];
  const brim = track([[0, 0.302], [0.12, 0.3], [0.28, 0.28], [0.44, 0.238], [0.58, 0.192], [0.63, 0.172], [0.66, 0.14], [0.675, 0.062]]);
  const keel = track([[0, 0.052], [0.05, 0.057], [0.12, 0.08], [0.2, 0.103], [0.28, 0.11], [0.675, 0.11]]);
  const back = (y: (x: number) => number, dy: number, z: number) => across.map((x): V3 => [x, y(x) + dy, z]);
  add(
    mirrored([lip(HOLLOW.lip, -0.012), lip(TAIL_END, 0)], WELL, true),
    mirrored([lip(HOLLOW.lip, -0.012), lip(HOLLOW.lip, 0.02)], CARBON),
    mirrored([edge(0.003, HOLLOW.end - 0.012), edge(0.003, HOLLOW.end + 0.012), edge(-0.012, HOLLOW.end + 0.012)], WEAVE),
    mirrored([edge(-0.012, HOLLOW.end + 0.01), xs.map((x): V3 => [x, 0.2, HOLLOW.end - 0.03])], CARBON),
    // Diffuser: from the panel out to its brim, the brim, and the hollow under it down to the keel.
    mirrored([back(brim, -0.03, 2.2), back(brim, 0, 2.5)], CARBON),
    mirrored([back(brim, 0, 2.5), back(brim, 0, 2.512), back(brim, -0.012, 2.512)], WEAVE),
    mirrored([back(brim, -0.012, 2.512), back((x) => Math.min(keel(x), brim(x) - 0.01), 0, 2.4)], WELL),
    trim(prism([[2.1, 0.07], [2.5, 0.055], [2.505, 0.29], [2.1, 0.2]], 'x', -0.004, 0.004), WEAVE),
    trim(box(0.1, 0.05, 0.03, 0, 0.335, 2.31), CARBON),
  );
  for (const s of [1, -1] as const) {
    add(
      // The closed corners behind the wheels, and the outer plates.
      trim(prism(([[0.58, 0.13], [0.93, 0.13], [0.93, 0.6], [0.58, 0.6]] as P2[]).map(([x, y]): P2 => [s * x, y]), 'z', 2.1, 2.115), WELL),
      trim(prism([[2.0, 0.09], [2.42, 0.09], [2.49, 0.17], [2.47, 0.45], [2.28, 0.6], [2.05, 0.6]], 'x', s * 0.93, s * 0.944), CARBON),
      trim(prism([[2.1, 0.09], [2.42, 0.09], [2.42, 0.1], [2.1, 0.1]], 'x', s * 0.675, s * 0.93), CARBON),
      trim(prism([[2.1, 0.062], [2.505, 0.062], [2.505, 0.14], [2.1, 0.12]], 'x', s * 0.667, s * 0.677), CARBON),
      // The exhausts, out of the end of the engine cover.
      trim(limb([s * 0.085, 0.47, 1.5], [s * 0.085, 0.512, 1.85], 0.046, 14), 0x767e83),
      trim(limb([s * 0.085, 0.5118, 1.848], [s * 0.085, 0.5122, 1.8515], 0.039, 14), 0x050607),
    );
  }

  add(...hub(FRONT_AXLE, 1), ...hub(FRONT_AXLE, -1), ...hub(REAR_AXLE, 1), ...hub(REAR_AXLE, -1));
  // Metal rings around the fuel ports, dark inside.
  const { at, normal: n } = HYPERCAR.port;
  for (const s of [1, -1] as const) {
    const p = (d: number): V3 => [s * (at.x + n.x * d), at.y + n.y * d, at.z + n.z * d];
    add(trim(limb(p(-0.03), p(0.008), 0.07, 20), 0x7f898e), trim(limb(p(0), p(0.0095), 0.054, 20), 0x07090a));
  }
  add(filler(1));
  add(trim(glassSeal(), WIPER), ...wiper(0.1));
  return parts;
}

/** The lamps by colour: cool light bars and warm lamps at the front, amber at the tail. */
export function lamps(): { geometry: BufferGeometry; hex: number }[] {
  const out: { geometry: BufferGeometry; hex: number }[] = [];
  out.push({ geometry: mergeAll([halves([bar(-0.036, 0.008), bar(-0.004, 0.006)]), halves([bar(-0.004, 0.006), bar(0.002, 0)]), halves([bar(-0.038, 0), bar(-0.036, 0.008)])]), hex: 0xd8f1ff });
  for (const s of [1, -1] as const) {
    for (const d of [0.1, 0.175, 0.25]) {
      for (const j of [1, 2]) {
        const y = lensY(d, 0.14 + 0.2 * j);
        const [p, q] = [cheek(d, y, 0.0055), cheek(d, y, 0.0065)];
        out.push({ geometry: limb([s * p[0], p[1], p[2]], [s * q[0], q[1], q[2]], 0.0095, 8), hex: 0xfff3dc });
      }
    }
  }
  for (const s of [1, -1]) for (const [u, w] of TRIO) {
    const [p, q] = [shoulder(u, w, 0.007), shoulder(u, w, 0.0095)];
    out.push({ geometry: limb([s * p[0], p[1], p[2]], [s * q[0], q[1], q[2]], 0.012, 10), hex: 0x8f8a80 });
  }
  const line = (dy: number) => [0, 0.25, 0.5, 0.65, 0.8, 0.87, 0.93, 0.97].map((u): V3 => { const [x, y] = rearSkin.at(u, TAIL_END); return [x, y + dy, TAIL_END + 0.002]; });
  out.push({ geometry: halves([line(-0.004), line(-0.012)]), hex: 0xffb030 });
  // Its ends are brighter.
  const bright = (dy: number) => [0.68, 0.74, 0.8, 0.86, 0.9, 0.94].map((u): V3 => { const [x, y] = rearSkin.at(u, TAIL_END); return [x, y + dy, TAIL_END + 0.004]; });
  out.push({ geometry: halves([bright(0.001), bright(-0.018)]), hex: 0xffc866 });
  out.push({ geometry: box(0.05, 0.03, 0.006, 0, 0.335, 2.328), hex: 0xffb030 });
  return out;
}
