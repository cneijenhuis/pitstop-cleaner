import { describe, expect, it } from 'vitest';
import { GLASS_CELLS, cellCentre } from '../dirt/grid.ts';
import { glassCenter, glassOutline } from '../scene/windscreen.ts';
import { glassSpot, player } from './lean-player.ts';
import type { ScreenPoint } from '../tools/glass-hit.ts';

const DT = 1 / 60;
const DEG = Math.PI / 180;
const CELLS = Array.from(GLASS_CELLS, cellCentre).map(([x, y]) => ({ x, y }));
const SOME = CELLS.filter((_, i) => i % 97 === 0);
const PLACES = [0.03, 0.5, 0.97].flatMap((v) => [0.03, 0.5, 0.97].map((u) => glassSpot(CELLS, u, v)));
const GLASS = { outline: glassOutline(), center: glassCenter() };

/** A stroke that rests at `from`, a lift, and a press at `to` that is held: what the view does then. */
function pressed(w: number, h: number, calm: boolean, from: ScreenPoint, to: ScreenPoint, lift: number, circles: boolean) {
  const p = player(GLASS, w, h, { calm });
  for (let i = 0; i < 100; i++) p.step('wipe', from);
  for (let i = 0; i < lift; i++) p.step(null, null);
  const turned = (a: { yaw: number; pitch: number }, b: { yaw: number; pitch: number }) => Math.hypot(a.yaw - b.yaw, a.pitch - b.pitch);
  let before = { ...p.camera.still };
  const out = { turn: 0, speed: 0, share: 1, drift: 0 };
  let held: { x: number; y: number } | null = null;
  for (let i = 0; i < 150; i++) {
    const at = circles ? { x: to.x + 6 * Math.sin(i * 0.2), y: to.y + 6 * Math.cos(i * 0.2) - 6 } : to;
    const under = p.step('wipe', at);
    if (!under && !held) return null;
    held ??= { ...under! };
    // A circle may leave the glass, a finger that lies still may not.
    if (!circles) out.drift = Math.max(out.drift, under ? Math.hypot(under.x - held.x, under.y - held.y) : Infinity);
    const now = { ...p.camera.still };
    out.turn = Math.max(out.turn, turned(now, p.rest) / DEG);
    out.speed = Math.max(out.speed, turned(now, before) / DT);
    before = now;
    if (i % 6 === 0) {
      const seen = SOME.filter((c) => {
        const { x, y } = p.pixel(c);
        return x > 0 && x < w && y > 0 && y < h;
      });
      out.share = Math.min(out.share, seen.length / SOME.length);
    }
  }
  return out;
}

describe('a finger put down while the view still leans from the last stroke', () => {
  for (const [w, h] of [[390, 844], [844, 390]] as const) for (const calm of [false, true]) {
    it(`swings no view and stays on its place: ${w}x${h}${calm ? ', reduced motion' : ''}`, { timeout: 120000 }, () => {
      const rest = player(GLASS, w, h);
      const pixels = PLACES.map((place) => rest.pixel(place));
      const all = { turn: 0, speed: 0, share: 1, drift: 0 };
      let [bad, n] = [0, 0];
      for (const from of pixels) for (const to of pixels) if (from !== to) for (const lift of [6, 12, 30, 60]) for (const circles of [false, true]) {
        const r = pressed(w, h, calm, from, to, lift, circles);
        if (!r) continue;
        n++;
        if (r.turn > (calm ? 6 : 14.5) || r.speed > 0.5 || r.share < 0.8 || r.drift > 5) bad++;
        all.turn = Math.max(all.turn, r.turn);
        all.speed = Math.max(all.speed, r.speed);
        all.share = Math.min(all.share, r.share);
        all.drift = Math.max(all.drift, r.drift);
      }
      expect(bad).toBe(0);
    });
  }
});
