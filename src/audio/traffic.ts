/* The cars on the main straight: each gets an engine voice for its few seconds, planned when it sets off. */
import { motorVoice } from './motor-voice.ts';
import type { MotorParts, MotorVoice } from './motor-voice.ts';
import { cycleHz, MOTORS } from './motors.ts';
import type { Motor } from './motors.ts';
import { brightness, doppler, LEAD, loudness, place, quickness, revs, rush, TAIL } from './pass.ts';
import { GROUP_MOST, trafficSchedule } from './schedule.ts';
import type { PassingCar } from './schedule.ts';
import { straightPan } from './stereo.ts';

/** Points of each planned curve. */
const POINTS = 240;
const RUSH = 0.28;

export class Traffic {
  private readonly next: () => PassingCar[];
  private waiting: PassingCar[] = [];
  private readonly cars: { car: PassingCar; voice: MotorVoice; at: number; pan: number }[] = [];
  private made = 0;

  constructor(private readonly ctx: BaseAudioContext, private readonly parts: MotorParts, private readonly out: AudioNode, private readonly start: number, seed: number) {
    this.next = trafficSchedule(seed);
  }

  /** Cars being heard now. */
  get count(): number {
    return this.cars.length;
  }

  update(now: number, yaw: number): void {
    if (!this.waiting.length) this.waiting = this.next();
    const car = this.waiting[0]!;
    const at = this.start + car.at;
    if (now >= at - LEAD - 0.1) {
      this.waiting.shift();
      // Long past its time (the clock jumped): no late car.
      if (now < at - LEAD + 0.5 && this.cars.length < GROUP_MOST) this.send(car, at, now, yaw);
    }
    for (const c of this.cars) {
      const { along, abeam } = place(c.car.speed, now - c.at);
      const pan = straightPan(along, abeam, yaw);
      if (Math.abs(pan - c.pan) < 0.03) continue;
      c.pan = pan;
      c.voice.pan?.setTargetAtTime(pan, now, 0.05);
    }
  }

  private send(car: PassingCar, at: number, now: number, yaw: number): void {
    // A little ahead: the audio clock may run on while this is planned, and a curve must not start behind it.
    const from = Math.max(now + 0.05, at - LEAD);
    const { along, abeam } = place(car.speed, from - at);
    const pan = straightPan(along, abeam, yaw);
    const voice = passBy(this.ctx, this.parts, MOTORS[car.kind], this.out, car, at, from, pan, this.made++, () => {
      this.cars.splice(this.cars.indexOf(entry), 1);
    });
    const entry = { car, at, pan, voice };
    this.cars.push(entry);
  }
}

/** One car going by, level with the box at `at` and heard from `from` on; planned whole but for its side. */
export function passBy(
  ctx: BaseAudioContext, parts: MotorParts, motor: Motor, out: AudioNode, car: PassingCar,
  at: number, from: number, pan: number, seed: number, ended?: () => void,
): MotorVoice {
  const length = at + TAIL - from;
  const curve = (value: (t: number) => number) => {
    const values = new Float32Array(POINTS);
    for (let i = 0; i < POINTS; i++) values[i] = value(from - at + (i / (POINTS - 1)) * length);
    return values;
  };
  const voice = motorVoice(ctx, parts, motor, out, from, seed, ended);
  voice.pan?.setValueAtTime(pan, from);
  voice.pitch.setValueCurveAtTime(curve((t) => cycleHz(motor.rpm) * revs(car, t) * doppler(car.speed, t)), from, length);
  const quick = quickness(car.speed);
  voice.level.setValueCurveAtTime(curve((t) => car.strength * loudness(t, quick)), from, length);
  voice.bright.setValueCurveAtTime(curve(brightness), from, length);
  voice.rush.setValueCurveAtTime(curve((t) => RUSH * car.strength * rush(t, quick)), from, length);
  voice.stop(from + length + 0.02);
  return voice;
}
