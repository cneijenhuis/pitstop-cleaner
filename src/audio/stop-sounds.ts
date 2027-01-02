/*
 * Our own stop: the car's engine and its crew, all taken from the moment of the round. Nothing runs on a
 * clock of its own: what lasts is cut to end with its stretch, what is short plays only if it is due now, and
 * when the moment jumps (a new round, a stall, sound that slept) everything is dropped and taken up afresh.
 */
import { STAND_POSITION } from '../camera/pose.ts';
import { carShape } from '../cars/current.ts';
import type { Engine } from '../cars/shape.ts';
import { SLIP, SLIP_BLOWS, blowForce, lastPat, stopPlan } from '../round/stop-plan.ts';
import type { StopPlan } from '../round/stop-plan.ts';
import type { RoundMoment, RoundPhase } from '../round/phase.ts';
import { crewCues } from './crew-cues.ts';
import { PAT_CUE } from './crew-cues.ts';
import type { LastingCue, Shot, ShotCue } from './crew-cues.ts';
import { motorVoice } from './motor-voice.ts';
import type { MotorParts, MotorVoice } from './motor-voice.ts';
import { cycleHz, MOTORS } from './motors.ts';
import { filter, gain, keep, loop, panner, release } from './nodes.ts';
import type { Kept } from './nodes.ts';
import { ownEngine } from './own-car.ts';
import type { OwnEngine } from './own-car.ts';
import { clunk, fuel, gun, knock, ratchet, starter, swish, thud } from './samples.ts';
import { panAt } from './stereo.ts';

/** A short sound later than this after its time is not played at all (s). */
export const LATE = 0.05;
/** The moment and the audio clock may drift apart by this much before all is taken up afresh (s). */
const DRIFT = 0.1;
/** Where the player listens from on the car. Beside it, it is from where he stands. */
const ON_HOOD = { x: 0, z: -0.5 };
type Ear = typeof ON_HOOD;
/** How loud a gun at work is, and one that does not catch: its single blows have to be heard over all the rest. */
export const GUN_LEVEL = 1.05;
export const SLIP_LEVEL = 0.9;

const SHOT_GAIN: Record<Shot, number> = { clunk: 0.6, thud: 1, knock: 0.6, starter: 0.5, swish: 0.22 };
/** Gain of the own engine at level 1, and of its tyres. */
const ENGINE = 0.65;
const TYRES = 0.2;
/** Gain of the electric motor at level 1: soft. Its second tone, so much higher, and so much weaker. */
const WHINE = 0.16;
const OVERTONE = 1.5;
const OVER_LEVEL = 0.35;

/** The electric motor: two pure tones. */
interface Whine {
  tones: OscillatorNode[];
  level: GainNode;
  pan: AudioParam | null;
}

interface Running {
  cue: LastingCue;
  source: AudioScheduledSourceNode;
  level: GainNode;
  pan: AudioParam | null;
}

export class StopSounds {
  private readonly shots: Record<Shot, AudioBuffer>;
  private readonly gunSample: AudioBuffer;
  private readonly slipSample: AudioBuffer;
  private readonly fuelSample: AudioBuffer;
  private readonly running: Running[] = [];
  /** The one-off sounds under way, with their loudness. */
  private readonly short = new Map<AudioBufferSourceNode, GainNode>();
  private plan: StopPlan = stopPlan(30);
  private cues = crewCues(this.plan);
  private stop = 30;
  private seed = 0;
  /** The car the cues were laid out around. */
  private shape = carShape();
  private phase: RoundPhase | null = null;
  private t = 0;
  /** The last beat of the wave that was due. */
  private pat: number | null = null;
  /** Audio clock less the moment's time, when they were last in step. */
  private offset = 0;
  private ear: Ear = STAND_POSITION;
  private readonly heard = { x: 0, z: 0 };
  private motor: MotorVoice | null = null;
  private whine: Whine | null = null;
  private readonly car: OwnEngine = { rpm: 0, level: 0, bright: 0, rush: 0, whine: 0, whineHz: 0, x: 0, z: 0 };
  private readonly sent = { rpm: 0, level: -1, bright: 0, rush: -1, pan: 2 };
  private readonly humming = { level: -1, hz: 0, pan: 2 };

  /** `engine`: of the car there is; asked whenever needed, as the class may be changed between stops. */
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly parts: MotorParts,
    private readonly out: AudioNode,
    kept?: Kept,
    private readonly engine: () => Readonly<Engine> = () => carShape().engine,
  ) {
    const rate = ctx.sampleRate;
    const make = (name: string, sample: (rate: number) => Float32Array<ArrayBuffer>) => keep(kept, ctx, name, () => sample(rate));
    this.shots = {
      clunk: make('clunk', clunk),
      thud: make('thud', thud),
      knock: make('knock', knock),
      starter: make('starter', starter),
      swish: make('swish', swish),
    };
    this.gunSample = make('gun', gun);
    this.slipSample = make('slip', (r) => ratchet(r, SLIP, SLIP_BLOWS, blowForce));
    this.fuelSample = make('fuel', fuel);
  }

  /** Lasting sounds and engine under way: none once the box is quiet. */
  get count(): number {
    return this.running.length + (this.motor ? 1 : 0) + (this.whine ? 1 : 0);
  }

  /** Drop everything now; the next moment takes it up again. */
  hush(now: number): void {
    for (const r of this.running) this.end(r, now);
    this.running.length = 0;
    for (const [source, level] of this.short) {
      // Let go over 20 ms: a cut clicks.
      level.gain.setValueAtTime(level.gain.value, now);
      level.gain.linearRampToValueAtTime(0, now + 0.02);
      source.stop(now + 0.02);
    }
    this.short.clear();
    this.motor?.level.cancelScheduledValues(0);
    // Let go, not cut: a cut clicks.
    this.motor?.level.setTargetAtTime(0, now, 0.01);
    this.motor?.stop(now + 0.08);
    this.motor = null;
    this.whine?.level.gain.cancelScheduledValues(0);
    this.still(now, 0.01);
    this.phase = null;
  }

  /** `from`: where it is heard from, if not from where the player is. */
  update(now: number, moment: RoundMoment | undefined, yaw: number, from?: Readonly<Ear>): void {
    if (!moment) {
      if (this.phase) this.hush(now);
      return;
    }
    const { phase, t, stop, seed = 0 } = moment;
    const ear = from ?? (moment.aboard ? ON_HOOD : STAND_POSITION);
    // What already runs moves over with the listener, who may be a camera that jumps.
    if (Math.hypot(ear.x - this.heard.x, ear.z - this.heard.z) > 0.2) {
      this.heard.x = ear.x;
      this.heard.z = ear.z;
      for (const r of this.running) r.pan?.setTargetAtTime(this.side(r.cue.place, yaw, ear), now, 0.05);
    }
    this.ear = ear;
    if (stop !== this.stop || seed !== this.seed || carShape() !== this.shape) {
      this.shape = carShape();
      this.stop = stop;
      this.seed = seed;
      this.plan = stopPlan(stop, seed);
      this.cues = crewCues(this.plan);
      this.phase = null;
    }
    const same = phase === this.phase && t >= this.t;
    if (same && t === this.t) return this.drive(now, moment, yaw);
    if (this.phase !== null && (!same || Math.abs(now - t - this.offset) > DRIFT)) {
      const next = same || (this.phase === 'arriving' && phase === 'stopped') || (this.phase === 'stopped' && phase === 'leaving') || (this.phase === 'leaving' && phase === 'over');
      // The round going on keeps the engine; anything else drops it too.
      for (const r of this.running) this.end(r, now);
      this.running.length = 0;
      if (!next) this.hush(now);
      this.offset = now - t;
    } else if (this.phase === null) this.offset = now - t;
    const after = same ? this.t : -1;
    this.phase = phase;
    this.t = t;

    if (phase === 'stopped') {
      // An electric car has no starter to be heard.
      const silent = this.engine().electric ? 'starter' : null;
      for (const cue of this.cues.shots) if (cue.sound !== silent && cue.at > after && cue.at <= t && t - cue.at <= LATE) this.shot(cue, now, yaw, ear);
      const pat = lastPat(moment);
      if (pat !== null && pat !== this.pat && t - pat <= LATE) this.shot(PAT_CUE, now, yaw, ear);
      this.pat = pat;
      for (const cue of this.cues.lasting) {
        if (t < cue.from || t >= cue.to || this.running.some((r) => r.cue === cue)) continue;
        this.running.push(this.start(cue, now, t, yaw, ear));
      }
    }
    for (let i = this.running.length - 1; i >= 0; i--) {
      if (phase === 'stopped' && t < this.running[i]!.cue.to) continue;
      this.end(this.running[i]!, now);
      this.running.splice(i, 1);
    }
    this.drive(now, moment, yaw);
  }

  private side(place: { x: number; z: number }, yaw: number, ear: Ear): number {
    return panAt(place.x - ear.x, place.z - ear.z, yaw);
  }

  private shot(cue: ShotCue, now: number, yaw: number, ear: Ear): void {
    const source = this.ctx.createBufferSource();
    source.buffer = this.shots[cue.sound];
    source.playbackRate.value = cue.rate;
    const to = panner(this.ctx, this.side(cue.place, yaw, ear), this.out);
    const level = gain(this.ctx, SHOT_GAIN[cue.sound] * cue.level, to.input);
    source.connect(level);
    source.start(now);
    this.short.set(source, level);
    release(source, level, to.input);
    const done = source.onended!;
    source.onended = (e) => {
      this.short.delete(source);
      done.call(source, e);
    };
  }

  /** A lasting sound from `t` to the end of its stretch, planned whole, so that it stops by itself. */
  private start(cue: LastingCue, now: number, t: number, yaw: number, ear: Ear): Running {
    const ctx = this.ctx;
    const end = now + (cue.to - t);
    const to = panner(ctx, this.side(cue.place, yaw, ear), this.out);
    const level = gain(ctx, 0, to.input);
    const envelope = (value: number, attack: number, release: number) => {
      level.gain.setValueAtTime(0, now);
      level.gain.linearRampToValueAtTime(value, Math.min(now + attack, end));
      level.gain.setValueAtTime(value, Math.max(now + attack, end - release));
      level.gain.linearRampToValueAtTime(0, Math.max(now + attack + 0.005, end));
    };
    let source: AudioBufferSourceNode;
    const between: AudioNode[] = [level, to.input];
    if (cue.sound === 'gun') {
      source = loop(ctx, this.gunSample, level, cue.rate, 0, now);
      // It spins up as it bites.
      source.playbackRate.setValueAtTime(cue.rate * 0.8, now);
      source.playbackRate.linearRampToValueAtTime(cue.rate, now + 0.12);
      envelope(GUN_LEVEL, 0.012, 0.03);
    } else if (cue.sound === 'slip') {
      // In step with the picture: neither slower nor faster, and from where it is now.
      source = loop(ctx, this.slipSample, level, 1, t - cue.from, now);
      envelope(SLIP_LEVEL, 0.002, 0.02);
    } else if (cue.sound === 'fuel') {
      source = loop(ctx, this.fuelSample, level, 1, 0, now);
      envelope(0.22, 0.15, 0.12);
    } else {
      // Compressed air: broad noise whose colour rises as the jacks push up, and falls as they let go.
      const rising = cue.sound === 'liftUp';
      const band = filter(ctx, 'bandpass', 1000, 0.7, level);
      const edge = filter(ctx, 'highpass', 500, 0.7, band);
      const [low, high] = [900, 3800];
      band.frequency.setValueAtTime(rising ? low : high, now);
      band.frequency.exponentialRampToValueAtTime(rising ? high : low, Math.max(end, now + 0.02));
      source = loop(ctx, this.parts.noise, edge, 1, rising ? 0 : 4, now);
      between.push(band, edge);
      envelope(1, 0.025, 0.14);
    }
    source.stop(end + 0.03);
    release(source, ...between);
    return { cue, source, level, pan: to.pan };
  }

  private end({ source, level }: Running, now: number): void {
    level.gain.cancelScheduledValues(0);
    level.gain.setTargetAtTime(0, now, 0.008);
    source.stop(now + 0.05);
  }

  /** The engine follows the moment; it is made when it fires and taken away once it is off. */
  private drive(now: number, moment: RoundMoment, yaw: number): void {
    const { motor: kind, electric } = this.engine();
    const car = ownEngine(moment, this.plan, this.car, electric);
    const pan = panAt(car.x - this.ear.x, car.z - this.ear.z, yaw, 1.5);
    this.hum(now, car, pan);
    const sent = this.sent;
    // Without its engine an electric car still has tyres.
    if (car.level <= 0 && !(electric && car.rush > 0)) {
      if (this.motor) {
        this.motor.level.setTargetAtTime(0, now, 0.03);
        this.motor.stop(now + 0.2);
        this.motor = null;
      }
      return;
    }
    const motor = MOTORS[kind];
    if (!this.motor) {
      this.motor = motorVoice(this.ctx, this.parts, motor, this.out, now, 7);
      sent.rpm = sent.bright = 0;
      sent.level = sent.rush = -1;
      sent.pan = 2;
    }
    const m = this.motor;
    // The revs are those of the deep V8; another engine turns as much faster as it does at speed.
    if (Math.abs(car.rpm - sent.rpm) > 15) m.pitch.setTargetAtTime(cycleHz((sent.rpm = car.rpm) * (motor.rpm / MOTORS.v8.rpm)), now, 0.03);
    if (Math.abs(car.level - sent.level) > 0.01) m.level.setTargetAtTime(ENGINE * (sent.level = car.level), now, 0.02);
    if (Math.abs(car.bright - sent.bright) > 40) m.bright.setTargetAtTime((sent.bright = car.bright), now, 0.05);
    if (Math.abs(car.rush - sent.rush) > 0.02) m.rush.setTargetAtTime(TYRES * (sent.rush = car.rush), now, 0.05);
    if (Math.abs(pan - sent.pan) > 0.03) m.pan?.setTargetAtTime((sent.pan = pan), now, 0.05);
  }

  private hum(now: number, car: OwnEngine, pan: number): void {
    if (car.whine <= 0) return this.still(now, 0.05);
    const sent = this.humming;
    if (!this.whine) {
      const to = panner(this.ctx, pan, this.out);
      const level = gain(this.ctx, 0, to.input);
      const over = gain(this.ctx, OVER_LEVEL, level);
      const tones = [level, over].map((into) => {
        const tone = this.ctx.createOscillator();
        tone.connect(into);
        return tone;
      });
      tones[0]!.frequency.value = car.whineHz;
      tones[1]!.frequency.value = car.whineHz * OVERTONE;
      for (const tone of tones) tone.start(now);
      release(tones[1]!, over);
      release(tones[0]!, level, to.input);
      this.whine = { tones, level, pan: to.pan };
      sent.level = -1;
      sent.hz = car.whineHz;
      sent.pan = pan;
    }
    const w = this.whine;
    if (Math.abs(car.whine - sent.level) > 0.01) w.level.gain.setTargetAtTime(WHINE * (sent.level = car.whine), now, 0.03);
    if (Math.abs(car.whineHz - sent.hz) > 5) {
      sent.hz = car.whineHz;
      w.tones[0]!.frequency.setTargetAtTime(sent.hz, now, 0.03);
      w.tones[1]!.frequency.setTargetAtTime(sent.hz * OVERTONE, now, 0.03);
    }
    if (Math.abs(pan - sent.pan) > 0.03) w.pan?.setTargetAtTime((sent.pan = pan), now, 0.05);
  }

  /** Lets the electric motor die away. */
  private still(now: number, over: number): void {
    if (!this.whine) return;
    this.whine.level.gain.setTargetAtTime(0, now, over);
    for (const tone of this.whine.tones) tone.stop(now + over * 8);
    this.whine = null;
  }
}
