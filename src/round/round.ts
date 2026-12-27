/*
 * One pit stop as a state machine: the car's way in and out, the crew's time, the player's jumps and what is
 * recorded of it. Pure and stepped with the game, so that the same settings and inputs give the same round.
 * The camera, tools, car, crew and sounds only read it.
 */
import { JUMP_TIME, jumpProgress } from '../camera/jump.ts';
import { passing } from './passing.ts';
import { ARRIVE_TIME, LEAVE_TIME } from './phase.ts';
import { SHORTEST, stopPlan } from './stop-plan.ts';
import type { RoundMoment, RoundPhase } from './phase.ts';
import type { Level } from '../dirt/levels.ts';

export const DEFAULT_STOP = 30;
export const MIN_STOP = SHORTEST;
export const MAX_STOP = 120;
/** A stumble makes the jump start this long after the car stands. */
export const STUMBLE_DELAY = 1;
/** How long the trip and the recovery from it are seen (s). */
export const STUMBLE_TIME = 1;
/** After this much overrun the crew pulls the player off. */
export const PULL_OFF = 15;
/** The end card takes no input for this long (s). */
export const CARD_GUARD = 0.4;
/** Sums of fixed steps are not exact. */
const EPS = 1e-9;

export interface RoundSettings {
  /** Seconds the crew works. */
  stop: number;
  dirtiness: number;
  seed: number;
  /** Normal where not said. */
  level?: Level;
}

export interface RoundRecord {
  coverage: number;
  quality: number;
  /** The cleaned share inside the driver's sight zone, and outside it. */
  zoneCoverage: number;
  restCoverage: number;
  /** Seconds the player held the car beyond the crew's work, at most `PULL_OFF`. */
  overrun: number;
  stumbles: number;
  /** Seconds on the hood. */
  hoodTime: number;
}

/** What is measured on the windscreen. */
export type Measured = Pick<RoundRecord, 'coverage' | 'quality' | 'zoneCoverage' | 'restCoverage'>;

/** Where the player is. */
export type Stance =
  | { at: 'standing'; /** Progress 0 to 1 of a stumble, or null. */ stumble: number | null }
  | { at: 'hood' }
  | { at: 'jumping'; to: 'hood' | 'standing'; progress: number };

/** `?stop=` in seconds, from 20 to 120; with anything else the class of the car says how long (see `CarShape`). */
export function parseStop(search: string): number | undefined {
  const value = new URLSearchParams(search).get('stop') ?? '';
  const stop = /^\d{1,3}(\.\d+)?$/.test(value) ? Number(value) : NaN;
  return stop >= MIN_STOP && stop <= MAX_STOP ? stop : undefined;
}

export class Round {
  private current: RoundPhase = 'ready';
  private t = 0;
  private place: 'standing' | 'hood' | 'jumping' = 'standing';
  private to: 'hood' | 'standing' = 'hood';
  private jumped = 0;
  /** How long this jump takes in all: longer or shorter than usual if somebody passes before the car. */
  private jumpTime = JUMP_TIME.hood;
  /** Asks the timetable of this stop for that; made with the first jump. */
  private pass: ReturnType<typeof passing> | null = null;
  /** Seconds since the player stumbled, or null if they never did. */
  private stumbled: number | null = null;
  /** The jump a stumble has put off. */
  private pending = false;
  /** When the player's jump off the car began, while there has been none back on. */
  private off: number | undefined;
  private late = 0;
  private hoodTime = 0;
  private result: RoundRecord | null = null;

  /** `measure` is asked for the state of the windscreen when the car is released. */
  private options: RoundSettings;

  constructor(
    settings: RoundSettings,
    private readonly measure: () => Measured,
  ) {
    this.options = settings;
  }

  get settings(): Readonly<RoundSettings> {
    return this.options;
  }

  get phase(): RoundPhase {
    return this.current;
  }

  get moment(): RoundMoment {
    const moment: RoundMoment = { phase: this.current, t: this.t, stop: this.settings.stop, seed: this.settings.seed };
    if (this.current === 'stopped' && this.off !== undefined) moment.off = this.off;
    if (this.place === 'hood' || (this.place === 'jumping' && this.to === 'hood')) moment.aboard = true;
    return moment;
  }

  get stance(): Stance {
    if (this.place === 'hood') return { at: 'hood' };
    if (this.place === 'jumping') return { at: 'jumping', to: this.to, progress: jumpProgress(this.to, this.jumped, this.jumpTime) };
    const s = this.stumbled;
    return { at: 'standing', stumble: s !== null && s < STUMBLE_TIME ? s / STUMBLE_TIME : null };
  }

  /** A tap would put the player on the car now. */
  get canJump(): boolean {
    return this.current === 'stopped' && this.place === 'standing' && !this.pending && this.t < this.settings.stop - EPS;
  }

  get hasJumped(): boolean {
    return this.hoodTime > 0 || this.place !== 'standing';
  }

  /** The player has just tried to jump on before the car stood still. */
  get tooEarly(): boolean {
    return this.stumbled !== null && this.stumbled < STUMBLE_TIME + 0.4;
  }

  /** Seconds of overrun so far. */
  get overrun(): number {
    return this.late;
  }

  /** Set once the car has been released. */
  get record(): Readonly<RoundRecord> | null {
    return this.result;
  }

  start(): void {
    if (this.current === 'ready') this.enter('arriving', 0);
  }

  /**
   * Jump onto the car: possible while it stands and the crew still works (a late landing is overrun). Tried
   * while it is still driving in, the player stumbles.
   */
  jump(): void {
    if (this.current === 'arriving') {
      if (this.stumbled !== null) return;
      this.stumbled = 0;
      this.pending = true;
    } else if (this.canJump) {
      this.leap('hood');
    }
  }

  hopOff(): void {
    if (this.current === 'stopped' && this.place === 'hood') this.leap('standing');
  }

  /**
   * From the end card to the next stop, with the windscreen that `seed` chooses. Refused (false) until the
   * card has been up long enough that no tap meant for the game can press it.
   */
  next(seed: number = this.settings.seed): boolean {
    if (this.current !== 'over' || this.t < CARD_GUARD - EPS) return false;
    this.reset({ seed });
    return true;
  }

  /** Back to ready from anywhere: leaving a paused round, and starting one from the menu. */
  reset(settings: Partial<RoundSettings> = {}): void {
    this.options = { ...this.options, ...settings };
    this.pass = null;
    this.enter('ready', 0);
    this.place = 'standing';
    this.jumped = this.late = this.hoodTime = 0;
    this.stumbled = null;
    this.pending = false;
    this.off = undefined;
    this.result = null;
  }

  step(dt: number): void {
    if (this.current === 'ready') return;
    this.t += dt;
    if (this.stumbled !== null) this.stumbled += dt;
    if (this.current === 'arriving') {
      if (this.t >= ARRIVE_TIME - EPS) this.enter('stopped', Math.max(0, this.t - ARRIVE_TIME));
    } else if (this.current === 'stopped') {
      this.work(dt);
    } else if (this.current === 'leaving' && this.t >= LEAVE_TIME - EPS) {
      this.enter('over', Math.max(0, this.t - LEAVE_TIME));
    }
  }

  private work(dt: number): void {
    const { stop } = this.settings;
    if (this.place === 'hood') this.hoodTime += dt;
    // Overrun counts for every step that began away from the ground beside the car, the landing one too, but
    // not what the player lost on the way down by letting somebody pass.
    const lost = this.place === 'jumping' && this.to === 'standing' ? Math.max(0, this.jumpTime - JUMP_TIME.standing) : 0;
    if (this.place !== 'standing' && this.t - lost > stop + EPS) this.late = Math.min(PULL_OFF, this.t - lost - stop);
    if (this.place === 'jumping') {
      this.jumped += dt;
      if (this.jumped >= this.jumpTime - EPS) this.place = this.to;
    }
    if (this.pending && this.t >= STUMBLE_DELAY - EPS) {
      this.pending = false;
      this.leap('hood');
    }
    if (this.place === 'hood' && this.t >= stop + PULL_OFF - EPS) {
      this.late = PULL_OFF;
      this.leap('standing');
    }
    if (this.place === 'standing' && this.t >= stop - EPS) {
      this.result = { ...this.measure(), overrun: this.late, stumbles: this.stumbled === null ? 0 : 1, hoodTime: this.hoodTime };
      this.enter('leaving', 0);
    }
  }

  private leap(to: 'hood' | 'standing'): void {
    this.place = 'jumping';
    this.to = to;
    this.off = to === 'standing' ? this.t : undefined;
    this.jumped = 0;
    this.pass ??= passing(stopPlan(this.settings.stop, this.settings.seed));
    this.jumpTime = this.pass(to, this.t);
  }

  private enter(phase: RoundPhase, t: number): void {
    this.current = phase;
    this.t = t;
  }
}
