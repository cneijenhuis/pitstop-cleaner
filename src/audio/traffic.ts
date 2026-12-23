/* The cars on the main straight: each gets an engine voice for its few seconds, planned when it sets off. */
import { motorVoice } from './motor-voice.ts';
import type { MotorParts, MotorVoice } from './motor-voice.ts';
import { cycleHz, MOTORS } from './motors.ts';
import { brightness, doppler, LEAD, loudness, place, revs, rush, TAIL } from './pass.ts';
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
    const motor = MOTORS[car.kind];
    // A little ahead: the audio clock may run on while this is planned, and a curve must not start behind it.
    const from = Math.max(now + 0.05, at - LEAD);
    const length = at + TAIL - from;
    const curve = (value: (t: number) => number) => {
      const out = new Float32Array(POINTS);
      for (let i = 0; i < POINTS; i++) out[i] = value(from - at + (i / (POINTS - 1)) * length);
      return out;
    };
    const entry = { car, at, pan: 0, voice: undefined as unknown as MotorVoice };
    entry.voice = motorVoice(this.ctx, this.parts, motor, this.out, from, this.made++, () => {
      this.cars.splice(this.cars.indexOf(entry), 1);
    });
    const { voice } = entry;
    const { along, abeam } = place(car.speed, from - at);
    entry.pan = straightPan(along, abeam, yaw);
    voice.pan?.setValueAtTime(entry.pan, from);
    voice.pitch.setValueCurveAtTime(curve((t) => cycleHz(motor.rpm) * revs(car, t) * doppler(car.speed, t)), from, length);
    voice.level.setValueCurveAtTime(curve((t) => car.strength * loudness(t)), from, length);
    voice.bright.setValueCurveAtTime(curve(brightness), from, length);
    voice.rush.setValueCurveAtTime(curve((t) => RUSH * car.strength * rush(t)), from, length);
    voice.stop(from + length + 0.02);
    this.cars.push(entry);
  }
}
