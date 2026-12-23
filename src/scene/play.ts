import { FUEL_PORT } from './car.ts';
import type { Car } from './car.ts';
import { createCrew } from './crew.ts';
import type { CarNow } from './crew.ts';
import { carPlace } from './drive.ts';
import type { CarPlace } from './drive.ts';
import { createHeadlights } from './headlights.ts';
import type { PitScene } from './pit.ts';
import { CORNERS, DROOP, facing } from './wheels.ts';
import { ARRIVE_TIME } from '../round/phase.ts';
import { patting, stopPlan } from '../round/stop-plan.ts';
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
}

/**
 * Moves the car and the crew. Everything they show follows from the moment of the round, except for the small
 * motion of people who wait, and for how long the car was held after the crew was done.
 */
export function createPlay(car: Car, pit: PitScene): Play {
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
  /** Seconds from the crew being done to the departure. */
  let held = 0;

  const place: CarPlace = { visible: false, z: 0, pitch: 0, lift: 0 };
  const carNow: CarNow = { z: 0, wheelY: new Float64Array(4), port: { x: 0, y: 0, z: 0 } };
  const wheel = { x: 0, y: 0, z: 0, yaw: 0, tilt: 0 };
  let changed = true;
  let lastPhase = '';
  let frame = 0;
  let blend = 1;

  /** Wheels on the car roll with it. */
  function mounted(since: number): void {
    for (let i = 0; i < 4; i++) {
      const { axle, side } = CORNERS[i]!;
      const w = plan.wheels[i]!;
      const isNew = since >= w.tighten.to;
      if (!isNew && since > w.off.from) continue;
      if (!place.visible) {
        car.wheels.hide(isNew ? i + 4 : i);
        continue;
      }
      wheel.x = side * axle.x;
      wheel.y = carNow.wheelY[i]!;
      wheel.z = place.z + axle.z;
      wheel.yaw = facing(side);
      car.wheels.place(isNew ? i + 4 : i, wheel, (side * place.z) / axle.r);
    }
  }

  function draw(): void {
    const { phase, t } = shown;
    carPlace(shown, plan, place);
    car.group.visible = place.visible;
    car.group.position.set(0, place.lift, place.z);
    car.group.rotation.x = place.pitch;
    // Up close the glare would only hide the car.
    headlights.shine(phase === 'arriving' ? Math.min(1, Math.max(0, (ARRIVE_TIME - 0.7 - t) / 1.9)) : 0);
    carNow.z = place.z;
    for (let i = 0; i < 4; i++) carNow.wheelY[i] = CORNERS[i]!.axle.y + Math.max(0, place.lift - DROOP);
    carNow.port.x = FUEL_PORT[0];
    carNow.port.y = FUEL_PORT[1] + place.lift;
    carNow.port.z = FUEL_PORT[2];

    const since = phase === 'stopped' ? t : phase === 'leaving' ? plan.done + held + t : phase === 'over' ? plan.done + held + 10 : 0;
    const { up, down } = plan;
    const out = phase === 'stopped' ? Math.min(1, Math.max(0, (t - up.from) / JACK_TIME + 1)) * (1 - Math.min(1, Math.max(0, (t - down.to) / JACK_TIME))) : 0;
    car.wheels.jacks(place.z, place.visible ? out : null);
    crew.show(phase, t, since, carNow, idle - (1 - blend) * step, patting(shown));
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
    o.off = from.off;
  }

  crew.setPlan(plan);
  draw();
  return {
    step(dt, moment) {
      if (moment.stop !== now.stop) {
        plan = stopPlan(moment.stop);
        crew.setPlan(plan);
      }
      if (moment.phase === 'ready' || moment.phase === 'arriving') held = 0;
      else if (moment.phase === 'stopped') held = Math.max(0, moment.t - plan.done);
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
    get shadowsChanged() {
      return changed;
    },
  };
}
