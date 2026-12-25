/*
 * The engine of the own car, from the moment of the round alone: it drives in on the pit limiter and brakes,
 * is off while the crew works, fires again for the departure, idles through an overrun and drives away. Pure.
 */
import { ARRIVE_TIME, BRAKE_AT, LEAVE_TIME, RUN_ON } from '../round/phase.ts';
import type { RoundMoment } from '../round/phase.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import { PIT_SPEED, PULLING, goneAfter, wayAt, wayPoint } from '../round/way.ts';

export interface OwnEngine {
  rpm: number;
  /** 0 while it is off. */
  level: number;
  /** Cutoff (Hz): muffled far away and at idle, open under load. */
  bright: number;
  /** Tyres on the lane, 0 to 1. */
  rush: number;
  /** An electric motor: how loud, 0 to 1, and how high (Hz). */
  whine: number;
  whineHz: number;
  /** Where it is, from its mark. */
  x: number;
  z: number;
}

/** Seconds of braking at the end of the arrival. */
const BRAKING = ARRIVE_TIME - BRAKE_AT;
/** Seconds the engine takes to die, and the starter to make it fire. */
const DYING = 0.35;
export const CRANKING = 0.22;
const IDLE = 2100;
/** When the engine of an electric car fires (s after it was let go): seven metres on, long before it is out of sight. */
export const FIRE_AT = 1.3;
/** The whine at rest, and how much higher it gets (Hz). */
const WHINE_HZ = 420;
const WHINE_RISE = 1200;

const ramp = (v: number) => Math.min(1, Math.max(0, v));
const bump = (t: number, at: number, width: number) => Math.max(0, 1 - ((t - at) / width) ** 2);
/** The limiter cuts in and out. */
const limited = (t: number) => ((t * 14) % 1 < 0.3 ? 0.82 : 1);
const nearness = (way: number) => 9 / (9 + Math.abs(way));

const place = wayPoint();
/** `way`: metres it still has to its mark, negative past it. */
function set(out: OwnEngine, rpm: number, level: number, bright: number, rush: number, way: number): OwnEngine {
  out.rpm = rpm;
  out.level = level;
  out.bright = bright;
  out.rush = rush;
  out.whine = 0;
  out.whineHz = WHINE_HZ;
  wayAt(way, place);
  out.x = place.x;
  out.z = place.z;
  return out;
}

const off = (out: OwnEngine, way = 0) => set(out, IDLE, 0, 1000, 0, way);

/** `electric`: it leaves the box without its engine, which fires `FIRE_AT` later. */
export function ownEngine(
  { phase, t }: RoundMoment,
  plan: StopPlan,
  out: OwnEngine = { rpm: 0, level: 0, bright: 0, rush: 0, whine: 0, whineHz: 0, x: 0, z: 0 },
  electric = false,
): OwnEngine {
  if (phase === 'arriving') {
    const braking = ramp((t - (ARRIVE_TIME - BRAKING)) / BRAKING);
    const left = Math.max(0, ARRIVE_TIME - t);
    const way = left > BRAKING ? PIT_SPEED * (BRAKING / 2 + left - BRAKING) : (PIT_SPEED / (2 * BRAKING)) * left * left;
    // On the limiter; then down through the gears, with a blip at each.
    const rpm = braking === 0 ? 5200 : 4600 - 2500 * braking + 1700 * (bump(t, 2.75, 0.18) + bump(t, 3.4, 0.18));
    const cut = braking === 0 ? limited(t) : 1;
    const level = ramp(t / 0.3) * cut * (0.25 + 0.75 * nearness(way));
    return set(out, rpm, level, 1200 + 3500 * nearness(way), (1 - braking) * nearness(way), way);
  }
  if (phase === 'stopped') {
    if (t < DYING) {
      const k = t / DYING;
      return set(out, IDLE - 1400 * k, 0.5 * (1 - k), 1400, 0, 0);
    }
    if (electric) {
      off(out);
      // Made ready: the motor hums up where a starter would be heard.
      out.whine = 0.3 * ramp((t - plan.ignition) / 0.5);
      return out;
    }
    const running = t - plan.ignition - CRANKING;
    if (running < 0) return off(out);
    // It catches with a bark and settles to a lumpy idle.
    const bark = bump(running, 0.12, 0.2);
    const lope = Math.sin(running * 11) * Math.sin(running * 4.3);
    // Quiet once it has caught: an overrun must not drown the wiping.
    return set(out, IDLE + 2600 * bark + 90 * lope, 0.14 + 0.6 * bark, 1800 + 2000 * bark, 0, 0);
  }
  if (phase === 'leaving' || phase === 'over') {
    // Past the end of the leaving phase it goes on fading down the lane.
    const gone = phase === 'leaving' ? t : LEAVE_TIME + t;
    const pulling = ramp(gone / PULLING);
    const way = -goneAfter(gone);
    const fade = phase === 'leaving' ? 1 : 1 - ramp(t / RUN_ON);
    if (fade === 0) return off(out, way);
    if (electric) {
      const fired = gone - FIRE_AT;
      const rush = pulling * nearness(way) * fade;
      if (fired < 0) set(out, IDLE, 0, 1000, rush, way);
      else {
        const rpm = pulling < 1 ? IDLE + (6300 - IDLE) * Math.sqrt(pulling) : 5200 * (limited(gone) < 1 ? 0.97 : 1);
        const level = (0.55 + 0.45 * ramp(fired / 0.25)) * (0.2 + 0.8 * nearness(way)) * (pulling < 1 ? 1 : limited(gone)) * fade;
        // It catches with a bark.
        set(out, rpm + 900 * bump(fired, 0.12, 0.2), ramp(fired / 0.06) * level, 1400 + 4000 * nearness(way), rush, way);
      }
      out.whine = (0.3 + 0.7 * ramp(gone / 0.8)) * (0.2 + 0.8 * nearness(way)) * (1 - ramp(fired / 0.5)) * fade;
      out.whineHz = WHINE_HZ + WHINE_RISE * Math.sqrt(pulling);
      return out;
    }
    const rpm = pulling < 1 ? IDLE + (6300 - IDLE) * Math.sqrt(pulling) : 5200;
    const cut = pulling < 1 ? 1 : limited(gone);
    const level = (0.55 + 0.45 * ramp(gone / 0.25)) * (0.2 + 0.8 * nearness(way)) * cut * fade;
    return set(out, rpm, level, 1400 + 4000 * nearness(way), pulling * nearness(way) * fade, way);
  }
  return off(out);
}
