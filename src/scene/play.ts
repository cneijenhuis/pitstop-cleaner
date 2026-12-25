import { FUEL_PORT } from './car.ts';
import type { Car } from './car.ts';
import { createCrew } from './crew.ts';
import type { CarNow } from './crew.ts';
import { carPlace, newPlace } from './drive.ts';
import { createHeadlights } from './headlights.ts';
import type { PitScene } from './pit.ts';
import { CORNERS, DROOP, facing } from './wheels.ts';
import { carShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { ARRIVE_TIME } from '../round/phase.ts';
import { BOARD_LIFT, patting, releasing, stopPlan } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import type { RoundMoment } from '../round/phase.ts';

/** Beyond this the car is outside the light that throws shadows. */
const SHADOW_REACH = 10;
/** The jacks are out this long before they lift, and drawn in as long after they let go (s). */
const JACK_TIME = 0.17;

export interface Play {
  /** Takes over the moment of the round after a fixed step of `dt` seconds. */
  step(dt: number, moment: RoundMoment): void;
  /** Places car and crew for a picture, `alpha` of the way from the step before the last one to the last one. */
  apply(alpha: number): void;
  /** Whether the shadow map has to be rendered again for the picture just placed. */
  readonly shadowsChanged: boolean;
  /** Another car in place of the one there, in the same box with the same crew. */
  setCar(car: Car): void;
  /** How bright the headlights are at this hour: 1 at dusk. */
  headlights: number;
  /** Glow of the rear lights as it leaves: 0 at dusk. */
  tail: number;
}

/**
 * Moves the car and the crew. Everything they show follows from the moment of the round, except for the small
 * motion of people who wait, and for the board, which goes up when the player is off.
 */
export function createPlay(first: Car, pit: PitScene): Play {
  let car = first;
  const crew = createCrew(car.wheels);
  // The wheels are placed in the world: those on the ground stay when the car is away.
  pit.group.add(crew.mesh, car.wheels.mesh);
  const headlights = createHeadlights();
  car.group.add(headlights.mesh);

  const now: RoundMoment = { phase: 'ready', t: 0, stop: 0 };
  const before: RoundMoment = { ...now };
  const shown: RoundMoment = { ...now };
  let plan: StopPlan = stopPlan(30);
  let idle = 0;
  let step = 0;
  /** How far the board is lifted, 0 to 1, now and one step earlier: it goes up as soon as the car may go. */
  let free = 0;
  let freeBefore = 0;

  const place = newPlace();
  const carNow: CarNow = { x: 0, z: 0, wheelY: new Float64Array(4), port: { x: 0, y: 0, z: 0 } };
  const wheel = { x: 0, y: 0, z: 0, yaw: 0, tilt: 0 };
  let changed = true;
  let lastPhase = '';
  let frame = 0;
  let blend = 1;
  let glare = 1;
  let glow = 0;

  /** Wheels on the car roll with it. */
  function mounted(since: number): void {
    const [s, c] = [Math.sin(place.yaw), Math.cos(place.yaw)];
    for (let i = 0; i < 4; i++) {
      const { axle, side } = CORNERS[i]!;
      const w = plan.wheels[i]!;
      const isNew = since >= w.tighten.to;
      if (!isNew && since > w.off.from) continue;
      if (!place.visible) {
        car.wheels.hide(isNew ? i + 4 : i);
        continue;
      }
      wheel.x = place.x + side * axle.x * c + axle.z * s;
      wheel.y = carNow.wheelY[i]!;
      wheel.z = place.z - side * axle.x * s + axle.z * c;
      wheel.yaw = facing(side) + place.yaw + place.steer[i]!;
      car.wheels.place(isNew ? i + 4 : i, wheel, (side * place.roll[i]!) / axle.r);
    }
  }

  function draw(): void {
    const { phase, t } = shown;
    carPlace(shown, plan, place);
    car.group.visible = place.visible;
    // The car itself is never mirrored, only where it is: everything else of the stop is in the pit's mirrored group.
    const side = pit.mirrored ? -1 : 1;
    car.group.position.set(side * place.x, place.y + place.lift, place.z);
    car.group.rotation.set(place.pitch + place.climb, side * place.yaw, 0, 'YXZ');
    car.farPort.visible = side < 0;
    crew.mirror(side < 0);
    // Where a slope begins the road ahead is higher than the car's plane.
    headlights.mesh.position.y = place.climb === 0 ? 0 : 0.04;
    // Up close the glare would only hide the car.
    if (phase === 'arriving') headlights.shine(glare * Math.min(1, Math.max(0, (ARRIVE_TIME - 0.7 - t) / 1.9)));
    else headlights.shine(phase === 'leaving' || phase === 'over' ? glow * Math.min(1, t / 0.4 + (phase === 'over' ? 1 : 0)) : 0, true);
    carNow.x = place.x;
    carNow.z = place.z;
    for (let i = 0; i < 4; i++) carNow.wheelY[i] = place.ground[i]! + CORNERS[i]!.axle.y + Math.max(0, place.lift - DROOP);
    carNow.port.x = FUEL_PORT[0];
    carNow.port.y = FUEL_PORT[1] + place.lift;
    carNow.port.z = FUEL_PORT[2];

    // Once all is done nobody moves on before the car does, however long the player takes.
    const since = phase === 'stopped' ? Math.min(t, plan.done) : phase === 'leaving' ? plan.done + t : phase === 'over' ? plan.done + 10 : 0;
    const { up, down } = plan;
    const out = phase === 'stopped' ? Math.min(1, Math.max(0, (t - up.from) / JACK_TIME + 1)) * (1 - Math.min(1, Math.max(0, (t - down.to) / JACK_TIME))) : 0;
    car.wheels.jacks(place, place.visible ? out : null);
    crew.show(phase, t, since, carNow, idle - (1 - blend) * step, patting(shown), phase === 'stopped' ? t - plan.done : 0, freeBefore + (free - freeBefore) * blend);
    mounted(since);

    frame++;
    const moving = phase === 'stopped' ? frame % 2 === 0 : place.visible && Math.abs(place.z) < SHADOW_REACH;
    changed = moving || phase !== lastPhase;
    lastPhase = phase;
  }

  function take(o: RoundMoment, from: RoundMoment): void {
    o.phase = from.phase;
    o.t = from.t;
    o.stop = from.stop;
    o.seed = from.seed;
    o.off = from.off;
    o.aboard = from.aboard;
  }

  crew.setPlan(plan);
  draw();
  return {
    setCar(next) {
      pit.group.remove(car.wheels.mesh);
      car = next;
      pit.group.add(car.wheels.mesh);
      car.group.add(headlights.mesh);
      // Its glare is as far apart, and as far out at both ends, as the car is.
      const { halfWidth, halfLength } = carShape();
      headlights.mesh.scale.set(halfWidth / LMP2.halfWidth, 1, halfLength / LMP2.halfLength);
      crew.setWheels(car.wheels);
      // Laid out anew around it, for the same stop.
      plan = stopPlan(now.stop || 30, now.seed);
      crew.setPlan(plan);
      draw();
    },
    step(dt, moment) {
      if (moment.stop !== now.stop || moment.seed !== now.seed) {
        plan = stopPlan(moment.stop, moment.seed);
        crew.setPlan(plan);
      }
      // Straight to its place if the moment does not follow the last one.
      const on = moment.phase === now.phase && Math.abs(moment.t - now.t - dt) < 1e-6;
      const target = releasing(moment, plan) ? 1 : 0;
      freeBefore = free;
      free = !on || moment.phase !== 'stopped' ? target : free + Math.max(-dt / BOARD_LIFT, Math.min(dt / BOARD_LIFT, target - free));
      if (!on && moment.phase !== 'leaving') freeBefore = free;
      take(before, now);
      take(now, moment);
      idle += dt;
      step = dt;
    },
    apply(alpha) {
      take(shown, now);
      if (before.phase === now.phase && before.t < now.t) shown.t = before.t + (now.t - before.t) * alpha;
      blend = alpha;
      draw();
    },
    get headlights() {
      return glare;
    },
    set headlights(strength) {
      glare = strength;
    },
    get tail() {
      return glow;
    },
    set tail(strength) {
      glow = strength;
    },
    get shadowsChanged() {
      return changed;
    },
  };
}
