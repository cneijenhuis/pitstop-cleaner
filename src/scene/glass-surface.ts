import type { Matrix4, Vector3 } from 'three';
import { onShape } from '../cars/current.ts';
import { GLASS, GLASS_LIFT, GLASS_UV_SIZE, conePoint, glassCone, glassNormal, glassUv } from './windscreen.ts';

/*
 * The way back from the unrolled glass to space: where a point given in millimetres on the flat pattern
 * (see `GlassPoint`) lies on the windscreen. Works beside the glass as well, on the cone it is a part of, so
 * that a cloth can hang over the edge. Tables only, no trigonometry per vertex: the cloth asks 1000 times a frame.
 */
const STEPS = 512;
const PHI_MAX = (80 * Math.PI) / 180;
let APEX = conePoint(0, 0);

/** Per step of the unrolled angle: unit vector from the apex along the glass, and the outward normal. */
const rows = new Float64Array((STEPS + 1) * 6);
let psiMax = 0;
/** Height of the flat pattern's lower edge: millimetres from the apex. */
let BASE = 0;
let HALF = 0;
onShape(() => {
  APEX = conePoint(0, 0);
  const unit = (phi: number) => {
    const p = conePoint(phi, 1);
    const r = [p.x - APEX.x, p.y - APEX.y, p.z - APEX.z] as const;
    const l = Math.hypot(...r);
    return [r[0] / l, r[1] / l, r[2] / l] as const;
  };
  const fine = 4096;
  const psi = new Float64Array(fine + 1);
  let last = unit(0);
  for (let i = 1; i <= fine; i++) {
    const next = unit((PHI_MAX * i) / fine);
    psi[i] = psi[i - 1]! + Math.hypot(next[0] - last[0], next[1] - last[1], next[2] - last[2]);
    last = next;
  }
  psiMax = psi[fine]!;
  for (let k = 0, i = 0; k <= STEPS; k++) {
    const want = (psiMax * k) / STEPS;
    while (i < fine - 1 && psi[i + 1]! < want) i++;
    const phi = (PHI_MAX * (i + (want - psi[i]!) / (psi[i + 1]! - psi[i]!))) / fine;
    const u = unit(phi);
    const n = glassNormal(phi);
    rows.set([u[0], u[1], u[2], n.x, n.y, n.z], k * 6);
  }
  BASE = -glassCone(0.5, 0).m * (GLASS.apex * 1000) - glassUv(0.5, 0)[1] * GLASS_UV_SIZE.v * 1000;
  HALF = GLASS_UV_SIZE.u * 500;
});

/** A place on the glass: the point (metres), the outward normal and the direction up the glass. */
export interface Surface {
  px: number;
  py: number;
  pz: number;
  nx: number;
  ny: number;
  nz: number;
  ux: number;
  uy: number;
  uz: number;
}

export const newSurface = (): Surface => ({ px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 0, ux: 0, uy: 0, uz: 0 });

/** The place at (x, y) mm on the unrolled glass, `height` mm above the drawn surface, in car coordinates. */
export function surfaceAt(x: number, y: number, height: number, out: Surface): void {
  const fx = x - HALF;
  const fy = y + BASE;
  const rho = Math.sqrt(fx * fx + fy * fy) / 1000;
  const k = Math.min(STEPS - 1e-6, (Math.atan2(Math.abs(fx), -fy) / psiMax) * STEPS);
  const i = Math.floor(k);
  const t = k - i;
  const a = i * 6;
  const at = (c: number) => rows[a + c]! + (rows[a + 6 + c]! - rows[a + c]!) * t;
  // Right on screen (positive x) is -x of the car, which is the negative side angle.
  const side = fx > 0 ? -1 : 1;
  const ux = at(0) * side;
  const uy = at(1);
  const uz = at(2);
  out.nx = at(3) * side;
  out.ny = at(4);
  out.nz = at(5);
  const h = GLASS_LIFT + height / 1000;
  out.px = APEX.x + ux * rho + out.nx * h;
  out.py = APEX.y + uy * rho + out.ny * h;
  out.pz = APEX.z + uz * rho + out.nz * h;
  out.ux = -ux;
  out.uy = -uy;
  out.uz = -uz;
}

/** The same place seen through a camera: right, up and out of the glass as unit vectors in its space. */
export interface GlassFrame {
  p: Vector3;
  right: Vector3;
  up: Vector3;
  normal: Vector3;
}

const scratch = newSurface();

export function glassFrame(view: Matrix4, x: number, y: number, out: GlassFrame): void {
  surfaceAt(x, y, 0, scratch);
  out.p.set(scratch.px, scratch.py, scratch.pz).applyMatrix4(view);
  out.normal.set(scratch.nx, scratch.ny, scratch.nz).transformDirection(view);
  out.up.set(scratch.ux, scratch.uy, scratch.uz).transformDirection(view);
  out.right.crossVectors(out.up, out.normal);
}
