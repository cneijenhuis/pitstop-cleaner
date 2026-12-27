import { describe, expect, it } from 'vitest';
import { GLASS_CELLS, cellCentre } from '../dirt/grid.ts';
import { glassCenter, glassOutline } from '../scene/windscreen.ts';
import type { ScreenPoint } from '../tools/glass-hit.ts';
import { glassSpot, player } from './lean-player.ts';

const DT = 1 / 60;
const CELLS = Array.from(GLASS_CELLS, cellCentre).map(([x, y]) => ({ x, y }));
const SOME = CELLS.filter((_, i) => i % 97 === 0);
const PLACES = [0.06, 0.5, 0.94].flatMap((v) => [0.06, 0.5, 0.94].map((u) => glassSpot(CELLS, u, v)));
const GLASS = { outline: glassOutline(), center: glassCenter() };

/** Holds at `from`, strokes to `to` in half a second and works there without a lift: how far the eyes are from the free lean. */
function rubbed(w: number, h: number, from: ScreenPoint, to: ScreenPoint, radius: number) {
  const p = player(GLASS, w, h);
  const free = player(GLASS, w, h);
  for (let i = 0; i < 60; i++) p.step('wipe', from);
  for (let i = 1; i <= 30; i++) p.step('wipe', { x: from.x + ((to.x - from.x) * i) / 30, y: from.y + ((to.y - from.y) * i) / 30 });
  const out = { off: 0, speed: 0, share: 1, slip: 0 };
  let last: { x: number; y: number } | null = null;
  const place = p.step('wipe', to);
  if (!place) return null;
  let worked = place;
  let before = { ...p.camera.still };
  for (let i = 0; i < 180; i++) {
    const phase = i * DT * 2 * 2 * Math.PI;
    const at = { x: to.x + radius * Math.sin(phase), y: to.y + radius * (Math.cos(phase) - 1) };
    // Where the finger would be without a slip, and where it is.
    const under = p.step('wipe', at);
    worked = under ?? worked;
    free.step('wipe', null, worked);
    last = under;
    const now = { ...p.camera.still };
    // Off the glass nothing is held.
    if (under && last) out.speed = Math.max(out.speed, Math.hypot(now.yaw - before.yaw, now.pitch - before.pitch) / DT);
    before = now;
    if (i % 6 === 0) {
      const seen = SOME.filter((c) => {
        const { x, y } = p.pixel(c);
        return x > 0 && x < w && y > 0 && y < h;
      });
      out.share = Math.min(out.share, seen.length / SOME.length);
    }
    if (i === 90) {
      const [a, b] = [p.camera.still.position, free.camera.still.position];
      out.off = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    }
  }
  return out;
}

describe('rubbing a small place after a stroke, without a lift', () => {
  it.each([[390, 844], [844, 390]])('has the eyes leaned to the new place soon: %i x %i', { timeout: 60000 }, (w, h) => {
    const rest = player(GLASS, w, h);
    const pixels = PLACES.map((place) => rest.pixel(place));
    const all: number[] = [];
    let [speed, share] = [0, 1];
    for (const from of pixels) for (const to of pixels) if (from !== to) for (const radius of [5, 10, 20]) {
      const r = rubbed(w, h, from, to, radius);
      if (!r) continue;
      all.push(r.off);
      speed = Math.max(speed, r.speed);
      share = Math.min(share, r.share);
    }
    all.sort((a, b) => b - a);
    // Up to 34 cm before.
    expect(all[0]).toBeLessThan(0.08);
    expect(all[Math.floor(all.length / 10)]).toBeLessThan(0.05);
    expect(speed).toBeLessThan(0.5);
    expect(share).toBeGreaterThan(0.8);
  });
});
