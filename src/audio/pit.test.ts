import { describe, expect, it } from 'vitest';
import { ARRIVE_TIME, LEAVE_TIME } from '../round/phase.ts';
import type { RoundMoment, RoundPhase } from '../round/phase.ts';
import { SLIP, SLIP_BLOWS, blowForce, stopPlan, carLift, DROOP, touchdown, PAT_EVERY, PAT_FIRST, PAT_SECOND } from '../round/stop-plan.ts';
import { limiterCurve, CEILING } from './balance.ts';
import { crewCues, PAT_CUE, WHEEL_PLACES } from './crew-cues.ts';
import { firingHz, FIRING_MOST, MOTORS } from './motors.ts';
import { motorParts } from './motor-voice.ts';
import { FIRE_AT, ownEngine } from './own-car.ts';
import { brightness, doppler, LEAD, loudness, place, TAIL } from './pass.ts';
import { PitSounds } from './pit.ts';
import { cheer, clank, clunk, fuel, gun, knock, putDown, ratchet, starter, swish, thud } from './samples.ts';
import type { ClassId } from '../cars/shape.ts';
import { useShape } from '../cars/current.ts';
import { LMP2 } from '../cars/lmp2.ts';
import { HYPERCAR } from '../cars/hypercar.ts';
import { HYPERCAR_ENGINE } from '../cars/hypercar-engine.ts';
import { quickness } from './pass.ts';
import type { PassingCar } from './schedule.ts';
import { CAR_GAP, CHEER_GAP, eventSchedule, EVENT_GAP, GROUP_GAP, GROUP_MOST, trafficSchedule } from './schedule.ts';
import { GUN_LEVEL, LATE, SLIP_LEVEL, StopSounds } from './stop-sounds.ts';
import { panAt, sidePan, straightPan } from './stereo.ts';
import { GARAGE, TRACK } from '../sides.ts';
import { GUNNERS, carrierKeys, gunnerKeys } from '../scene/crew-plan.ts';
import { CORNERS } from '../scene/wheels.ts';
import { goneAfter } from '../round/way.ts';
import { carPlace, newPlace } from '../scene/drive.ts';
import { standingPose } from '../camera/pose.ts';

const take = <T>(next: () => T, n: number) => Array.from({ length: n }, next);

describe('schedule', () => {
  const events = take(eventSchedule(3), 500);
  const groups = take(trafficSchedule(3), 500);

  it('gives the same for the same seed and other for another', () => {
    expect(take(eventSchedule(3), 500)).toEqual(events);
    expect(take(trafficSchedule(3), 500)).toEqual(groups);
    expect(take(eventSchedule(4), 20)).not.toEqual(events.slice(0, 20));
    expect(take(trafficSchedule(4), 20)).not.toEqual(groups.slice(0, 20));
  });

  it('spaces events irregularly, at least four in every minute', () => {
    const gaps = events.slice(1).map((e, i) => e.at - events[i]!.at);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(EVENT_GAP.most);
    expect(new Set(gaps.map((g) => g.toFixed(3))).size).toBeGreaterThan(400);
    for (let from = 0; from < 1000; from += 7) {
      expect(events.filter((e) => e.at >= from && e.at < from + 60).length).toBeGreaterThanOrEqual(4);
    }
    const cheers = events.filter((e) => e.kind === 'cheer');
    cheers.slice(1).forEach((c, i) => expect(c.at - cheers[i]!.at).toBeGreaterThanOrEqual(CHEER_GAP.least - 1e-9));
    expect(new Set(events.map((e) => e.kind))).toEqual(new Set(['gun', 'clank', 'putdown', 'cheer']));
  });

  it('sends single cars and groups of two to five', () => {
    expect(new Set(groups.map((g) => g.length))).toEqual(new Set([1, 2, 3, 4, GROUP_MOST]));
    groups.forEach((group, i) => {
      group.slice(1).forEach((car, k) => {
        const gap = car.at - group[k]!.at;
        expect(gap).toBeGreaterThanOrEqual(CAR_GAP.least - 1e-9);
        expect(gap).toBeLessThanOrEqual(CAR_GAP.most + 1e-9);
        expect(car.kind).not.toBe(group[k]!.kind);
      });
      if (!i) return;
      const gap = group[0]!.at - groups[i - 1]!.at(-1)!.at;
      expect(gap).toBeGreaterThanOrEqual(GROUP_GAP.least - 1e-9);
      expect(gap).toBeLessThanOrEqual(GROUP_GAP.most + 1e-9);
    });
  });

  it('has each class several times in ten minutes, a Hypercar faster than an LMP2 and that than a GT3', () => {
    for (const seed of [1, 3, 9]) {
      const next = trafficSchedule(seed);
      const cars: PassingCar[] = [];
      while ((cars.at(-1)?.at ?? 0) < 600) cars.push(...next());
      const of = (cls: ClassId) => cars.filter((c) => c.at < 600 && c.cls === cls).map((c) => c.speed);
      for (const cls of ['gt3', 'lmp2', 'hypercar'] as const) expect(of(cls).length, `${cls} of seed ${seed}`).toBeGreaterThanOrEqual(4);
      expect(Math.max(...of('gt3'))).toBeLessThan(Math.min(...of('lmp2')));
      expect(Math.max(...of('lmp2'))).toBeLessThan(Math.min(...of('hypercar')));
    }
    // The fast one is by sooner.
    const half = (speed: number) => Array.from({ length: 200 }, (_, i) => loudness(i / 100 - 1, quickness(speed))).filter((v) => v > 0.5).length;
    expect(half(76)).toBeLessThan(0.75 * half(62));
  });

  it('never has more cars in hearing than a group holds', () => {
    const times = groups.flat().map((c) => c.at);
    for (const at of times) {
      const now = at - LEAD;
      expect(times.filter((t) => t - LEAD <= now && t + TAIL > now).length).toBeLessThanOrEqual(GROUP_MOST);
    }
  });
});

describe('a passing car', () => {
  it('drops in pitch from about 1.25 to 0.8', () => {
    expect(doppler(70, -2)).toBeGreaterThan(1.2);
    expect(doppler(70, 0)).toBeCloseTo(1, 5);
    expect(doppler(70, 2)).toBeLessThan(0.85);
  });

  it('is loudest and brightest at the pass and silent at both ends', () => {
    expect(loudness(0)).toBeCloseTo(1, 2);
    expect(loudness(-LEAD)).toBe(0);
    expect(loudness(TAIL)).toBe(0);
    expect(loudness(-1.5)).toBeGreaterThan(0.05);
    expect(loudness(2)).toBeGreaterThan(0.05);
    expect(brightness(0)).toBeGreaterThan(brightness(1.5) * 2);
  });

  it('goes from one side to the other, and the other way round for a turned head', () => {
    const pan = (t: number, yaw: number) => {
      const { along, abeam } = place(70, t);
      return straightPan(along, abeam, yaw);
    };
    for (const yaw of [0, 0.31]) {
      expect(pan(-2, yaw)).toBeLessThan(-0.6);
      expect(pan(2, yaw)).toBeGreaterThan(0.6);
    }
    expect(pan(-2, Math.PI)).toBeGreaterThan(0.6);
    expect(pan(2, Math.PI)).toBeLessThan(-0.6);
  });

  it('is heard from the right as it goes by, by someone who stands before the car and faces it', () => {
    const { along, abeam } = place(70, 0);
    const facing = standingPose(390 / 844).yaw;
    expect(straightPan(along, abeam, facing)).toBeGreaterThan(0.3);
    expect(straightPan(along, abeam, facing + Math.PI)).toBeLessThan(-0.3);
  });

  it('places the straight on the right and the garages on the left of someone facing +z', () => {
    for (const yaw of [0, standingPose(390 / 844).yaw]) {
      expect(sidePan(TRACK, yaw)).toBeGreaterThan(0.4);
      expect(sidePan(GARAGE, yaw)).toBeLessThan(-0.4);
    }
    expect(sidePan(TRACK, Math.PI)).toBeLessThan(0);
    expect(PAT_CUE.place.x * GARAGE).toBeGreaterThan(0);
    const { fuel } = stopPlan(30);
    const refuel = crewCues(stopPlan(30)).lasting.find((c) => c.from === fuel.from)!;
    expect(panAt(refuel.place.x, refuel.place.z, 0)).toBeLessThan(-0.4);
    expect(panAt(5, 0, 0)).toBeLessThan(-0.8);
    expect(panAt(0, 5, 0)).toBeCloseTo(0);
  });

  it('has four engines, none firing so fast that it sounds synthetic', () => {
    expect(firingHz(MOTORS.v8, 7000)).toBeCloseTo(466.7, 0);
    expect(Object.keys(MOTORS)).toHaveLength(4);
    for (const m of Object.values(MOTORS)) expect(firingHz(m, m.rpm)).toBeLessThan(FIRING_MOST);
    // The own car revs higher than when passing at speed.
    let most = 0;
    for (let t = 0; t < 3; t += 0.01) most = Math.max(most, ownEngine({ phase: 'leaving', t, stop: 30 }, stopPlan(30)).rpm);
    expect(firingHz(MOTORS.v8, most)).toBeLessThan(FIRING_MOST);
    const heard = new Set<string>();
    const next = trafficSchedule(3);
    for (let i = 0; i < 30; i++) for (const car of next()) heard.add(car.kind);
    expect(heard).toEqual(new Set(Object.keys(MOTORS)));
  });
});

const STOPS = [20, 30, 120];
const moment = (phase: RoundPhase, t: number, stop = 30): RoundMoment => ({ phase, t, stop });

describe('own car', () => {
  const engine = (phase: RoundPhase, t: number) => ({ ...ownEngine(moment(phase, t), stopPlan(30)) });

  it('drives in from far off, slows to its mark and is switched off', () => {
    expect(engine('arriving', 0.5).z).toBeGreaterThan(40);
    expect(engine('arriving', 1).level).toBeLessThan(engine('arriving', ARRIVE_TIME - 0.5).level + 0.5);
    expect(engine('arriving', ARRIVE_TIME).z).toBe(0);
    expect(engine('arriving', ARRIVE_TIME).rpm).toBeLessThan(engine('arriving', 1).rpm);
    for (const t of [0.4, 5, 15, 29]) expect(engine('stopped', t).level).toBe(0);
  });

  it('idles far quieter in an overrun than it drives away, so that wiping is still heard', () => {
    const plan = stopPlan(30);
    const level = (phase: 'stopped' | 'leaving', t: number) => ownEngine({ phase, t, stop: 30 }, plan).level;
    expect(level('stopped', 35)).toBeLessThan(0.3 * level('leaving', 0.5));
  });

  it('fires again before it leaves, idles through an overrun and drives away', () => {
    expect(engine('stopped', 30).level).toBeGreaterThan(0.3);
    expect(engine('stopped', 44).level).toBeGreaterThan(0.1);
    expect(engine('leaving', 1).rpm).toBeGreaterThan(engine('stopped', 44).rpm + 2000);
    expect(engine('leaving', LEAVE_TIME).z).toBeLessThan(-25);
    expect(engine('leaving', LEAVE_TIME).level).toBeLessThan(engine('leaving', 0.5).level);
    expect(engine('over', 2).level).toBe(0);
    expect(engine('ready', 0).level).toBe(0);
  });
});

describe('where the crew is heard', () => {
  it('is where the car of the class has its wheels, fuel port and roof', () => {
    const places = () => {
      const { shots, lasting } = crewCues(stopPlan(30));
      return { wheels: WHEEL_PLACES.map((p) => [p.x, p.z]), fuel: { ...lasting.find((c) => c.sound === 'fuel')!.place }, pat: { ...PAT_CUE.place }, laid: Math.max(...shots.map((c) => c.place.x)) };
    };
    const lmp2 = places();
    expect([lmp2.wheels, lmp2.fuel, lmp2.pat, lmp2.laid]).toEqual([[[-0.85, -1.5], [0.85, -1.5], [-0.85, 1.5], [0.85, 1.5]], { x: 0.9, z: 0.6 }, { x: 0.4, z: -0.5 }, 2.7]);
    useShape(HYPERCAR);
    const other = places();
    expect(other.wheels[0]![0]).toBeLessThan(-0.89);
    expect(other.wheels[0]![1]).toBeCloseTo(-1.5 + HYPERCAR.front.z - LMP2.front.z);
    expect(other.wheels[3]![1]).toBeCloseTo(1.5 + HYPERCAR.rear.z - LMP2.rear.z);
    for (const [now, was] of [[other.fuel.x, lmp2.fuel.x], [other.fuel.z, lmp2.fuel.z], [other.pat.x, lmp2.pat.x], [other.laid, lmp2.laid]]) expect(now).not.toBe(was);
    useShape(LMP2);
    expect(places()).toEqual(lmp2);
  });
});

describe('own car with an electric motor', () => {
  const plan = stopPlan(30);
  const engine = (phase: RoundPhase, t: number) => ({ ...ownEngine(moment(phase, t), plan, undefined, true) });

  it('hums up where the others start, and no engine is heard', () => {
    expect([engine('stopped', 10).whine, engine('stopped', 30).level]).toEqual([0, 0]);
    expect(engine('stopped', 30).whine).toBeGreaterThan(0.1);
  });

  it('rolls away with a rising whine, and the engine fires while it is still seen', () => {
    expect(engine('leaving', FIRE_AT - 0.1).level).toBe(0);
    expect(engine('leaving', FIRE_AT - 0.1).whine).toBeGreaterThan(0.4);
    expect(engine('leaving', 1).whineHz).toBeGreaterThan(engine('leaving', 0.1).whineHz + 300);
    expect(FIRE_AT).toBeLessThan(0.5 * LEAVE_TIME);
    expect(engine('leaving', FIRE_AT + 0.2).level).toBeGreaterThan(0.3);
    expect(engine('leaving', FIRE_AT + 0.6).whine).toBe(0);
  });

  it('is heard so from the sounds of the stop, with no starter, and leaves nothing behind', () => {
    const fake = fakeContext();
    const stop = new StopSounds(fake.ctx, motorParts({ duration: 23 } as AudioBuffer), fake.ctx.createGain(), undefined, () => HYPERCAR_ENGINE);
    let now = 1;
    const run = (phase: RoundPhase, from: number, to: number) => {
      for (let i = 0; from + i / 60 <= to; i++) {
        fake.advance((now += 1 / 60));
        stop.update(now, moment(phase, from + i / 60), 0);
      }
    };
    run('stopped', 29.5, 30.5);
    // Two tones, and no engine.
    expect(stop.count).toBe(1);
    run('leaving', 0, LEAVE_TIME);
    expect(stop.count).toBe(1);
    run('over', 0, 3);
    fake.advance((now += 2));
    stop.update(now, moment('over', 5), 0);
    expect([stop.count, fake.playing().length]).toEqual([0, 0]);
    // The V6 at its highest is below what sounds synthetic.
    let most = 0;
    for (let t = 0; t < 5; t += 0.01) most = Math.max(most, engine('leaving', t).rpm);
    expect(firingHz(MOTORS.v6, most * (MOTORS.v6.rpm / MOTORS.v8.rpm))).toBeLessThan(FIRING_MOST);
  });
});

describe('cues of the crew', () => {
  it.each(STOPS)('follow the timetable of a %i s stop', (stop) => {
    const plan = stopPlan(stop);
    const { shots, lasting } = crewCues(plan);
    expect(lasting.filter((c) => c.sound === 'gun')).toHaveLength(8);
    expect(lasting.filter((c) => c.sound === 'gun').map((c) => c.from).sort()).toEqual(
      plan.wheels.flatMap((w) => [w.loosen.from, w.tighten.from]).sort(),
    );
    expect(lasting.find((c) => c.sound === 'fuel')).toMatchObject(plan.fuel);
    expect(shots.find((s) => s.sound === 'thud')!.at).toBe(touchdown(plan));
    // The tyres are down then, and not a moment before.
    const lift = (t: number) => carLift({ phase: 'stopped', t, stop });
    expect(lift(touchdown(plan))).toBeCloseTo(DROOP, 6);
    // The wheels are heard when the picture moves them.
    const knocks = shots.filter((s) => s.sound === 'knock').map((s) => s.at);
    GUNNERS.forEach((_, which) => {
      const [gunner, carrier] = [gunnerKeys(which as 0 | 1, plan), carrierKeys(which as 0 | 1, plan)];
      for (const i of [plan.pairs[which]!.first, plan.pairs[which]!.second]) {
        expect(knocks).toContain(gunner.find((k) => k.tyre === i && k.at === 'out')!.t);
        expect(knocks).toContain(carrier.find((k) => k.tyre === i + 4 && k.at === 'car')!.t);
        expect(knocks).toContain(carrier.find((k) => k.tyre === i && k.at === 'flat')!.t);
      }
    });
    for (const c of lasting) expect(c.to).toBeLessThanOrEqual(stop);
  });

  it('tell each mishap: a gun that rattles without catching, and dull knocks of a wheel that sticks or will not go on', () => {
    // The loudest twentieth of a second is louder than that of a gun at work, and there is next to nothing between the blows.
    const rate = 24000;
    const loud = (x: Float32Array, level: number, from: number, to: number) => level * Math.sqrt(x.subarray(from * rate, to * rate).reduce((sum, v) => sum + v * v, 0) / ((to - from) * rate));
    const [bad, good] = [ratchet(rate, SLIP, SLIP_BLOWS, blowForce), gun(rate)];
    expect(loud(bad, SLIP_LEVEL, 0, 0.05)).toBeGreaterThan(1.8 * loud(good, GUN_LEVEL, 0.2, 0.7));
    for (const at of SLIP_BLOWS.slice(3)) expect(loud(bad, 1, at - 0.012, at - 0.002), `before ${at}`).toBeLessThan(0.3 * loud(bad, 1, at, at + 0.02));
    expect(loud(bad, 1, 0.4, 0.45)).toBeLessThan(0.6 * loud(bad, 1, 0, 0.05));
    for (let seed = 0; seed < 60; seed++) {
      const plan = stopPlan(30, seed);
      const { shots, lasting } = crewCues(plan);
      const slips = lasting.filter((c) => c.sound === 'slip');
      expect(slips).toHaveLength(plan.mishaps.filter(({ kind }) => kind === 'loosen' || kind === 'tighten').length);
      const dull = (from: number, to: number) => shots.filter((c) => c.sound === 'knock' && c.rate < 0.75 && c.level < 0.7 && c.at > from && c.at < to).length;
      plan.wheels.forEach((w, i) => {
        const has = (kind: string) => plan.mishaps.some((m) => m.wheel === i && m.kind === kind);
        const place = CORNERS[i]!.side;
        for (const kind of ['loosen', 'tighten'] as const) {
          const slip = w.slips[kind];
          expect(slip !== null, `${kind} of ${i}`).toBe(has(kind));
          if (slip) expect(slips.some((c) => c.from === slip.from && c.to === slip.to && c.place.x * place > 0)).toBe(true);
        }
        if (has('off')) expect(dull(w.off.from, w.free)).toBeGreaterThan(0);
        if (has('on')) expect(dull(w.on.from, w.seated)).toBeGreaterThan(1);
      });
    }
  });
});

/** Just enough of Web Audio to see which sources play when. */
function fakeContext() {
  const sources: { from: number; to: number; buffer: unknown; alive: boolean; onended: null | ((e?: unknown) => void) }[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setValueCurveAtTime() {}, cancelScheduledValues() {} });
  /** Where each panner was last told to be. */
  const panners: { value: number }[] = [];
  const panner = () => {
    const pan = { ...param(), setTargetAtTime(value: number) {
      pan.value = value;
    } };
    panners.push(pan);
    return { ...node(), pan };
  };
  const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param(), pan: param(), detune: param(), playbackRate: param(), delayTime: param(), type: '', curve: null, setPeriodicWave() {} });
  const source = () => {
    const s = {
      ...node(),
      buffer: null as unknown,
      loop: false,
      from: Infinity,
      to: Infinity,
      alive: true,
      onended: null as null | ((e?: unknown) => void),
      start(at = 0) {
        s.from = Math.max(at, ctx.currentTime);
        if (!s.loop && s.buffer) s.to = s.from + (s.buffer as { duration: number }).duration;
      },
      stop(at = 0) {
        s.to = at;
      },
    };
    sources.push(s);
    return s;
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    createBuffer: (_: number, length: number) => ({ length, duration: length / 8000, copyToChannel() {} }),
    createBufferSource: source,
    createOscillator: source,
    createGain: node,
    createBiquadFilter: node,
    createStereoPanner: panner,
    createWaveShaper: node,
    createDelay: node,
    createPeriodicWave: () => ({}),
  };
  /** Moves the clock on and reports the sources that have ended. */
  const advance = (to: number) => {
    ctx.currentTime = to;
    for (const s of sources) {
      if (!s.alive || s.to > to) continue;
      s.alive = false;
      s.onended?.();
    }
  };
  /** Sources that are or will be heard. */
  const playing = () => sources.filter((s) => s.to > ctx.currentTime);
  return { ctx: ctx as unknown as AudioContext, sources, advance, playing, panners };
}

function setup() {
  const fake = fakeContext();
  const parts = motorParts({ duration: 23 } as AudioBuffer);
  const out = fake.ctx.createGain();
  const stop = new StopSounds(fake.ctx, parts, out);
  let now = 1;
  /** One game step with the audio clock `dt` further on. */
  const step = (m: RoundMoment | undefined, dt = 1 / 60) => {
    fake.advance((now += dt));
    const before = fake.sources.length;
    stop.update(now, m, 0);
    return fake.sources.slice(before);
  };
  /** Steps through a phase and says at which moments sources were made. */
  const run = (phase: RoundPhase, from: number, to: number, length = 30) => {
    const made: { t: number; source: (typeof fake.sources)[number] }[] = [];
    for (let i = 0; from + i / 60 <= to; i++) {
      const t = from + i / 60;
      for (const source of step(moment(phase, t, length))) made.push({ t, source });
    }
    return made;
  };
  return { ...fake, stop, step, run };
}

describe('sounds of the stop', () => {
  it.each(STOPS)('start on time and leave nothing behind in a %i s stop', (length) => {
    const s = setup();
    s.run('arriving', 0, ARRIVE_TIME, length);
    const made = s.run('stopped', 0, length + 3, length);
    const plan = stopPlan(length);
    const { shots, lasting } = crewCues(plan);
    // The player stays on for three seconds more: the fuel man waves him off.
    const pats = [0, PAT_SECOND, PAT_EVERY, PAT_EVERY + PAT_SECOND].map((d) => length + PAT_FIRST + d).filter((at) => at <= length + 3);
    expect(pats.length).toBeGreaterThan(2);
    const due = [...shots.map((c) => c.at), ...lasting.map((c) => c.from), ...pats].sort((a, b) => a - b);
    // Every source but the engine's three belongs to a cue and comes within 0.05 s of it.
    const times = made.filter((m) => m.source.to !== Infinity).map((m) => m.t);
    expect(times.length).toBe(due.length);
    times.forEach((t, i) => {
      expect(t).toBeGreaterThanOrEqual(due[i]! - 1e-9);
      expect(t - due[i]!).toBeLessThanOrEqual(LATE);
    });
    // Over: only the engine idles.
    expect(s.stop.count).toBe(1);
    s.run('leaving', 0, LEAVE_TIME, length);
    s.run('over', 0, 3, length);
    s.step(moment('over', 3.1, length), 1);
    expect([s.stop.count, s.playing().length]).toEqual([0, 0]);
  });

  it('cuts each gun off with the end of its stretch, even if no step follows', () => {
    const s = setup();
    const loosen = stopPlan(30).wheels[1]!.loosen;
    s.run('stopped', 0, loosen.from + 0.1);
    const from = s.ctx.currentTime;
    const { fuel } = stopPlan(30);
    for (const source of s.playing()) expect(source.to - from).toBeLessThan(from > fuel.from ? Math.max(1.5, fuel.to) : 1.5);
    s.advance(from + 2);
    // Only the fuel flows on.
    expect(s.playing().length).toBeLessThanOrEqual(1);
  });

  it('lets a knock go over 20 ms when the box is hushed, not cut', () => {
    const fake = fakeContext();
    const ramps: [number, number][] = [];
    const create = fake.ctx.createGain.bind(fake.ctx);
    fake.ctx.createGain = () => {
      const made = create();
      made.gain.linearRampToValueAtTime = (value: number, at: number) => (ramps.push([value, at]), made.gain);
      return made;
    };
    const stop = new StopSounds(fake.ctx, motorParts({ duration: 23 } as AudioBuffer), fake.ctx.createGain());
    const knock = crewCues(stopPlan(30)).shots[0]!;
    stop.update(1, moment('stopped', knock.at - 0.01), 0);
    fake.advance(1.02);
    stop.update(1.02, moment('stopped', knock.at + 0.01), 0);
    const shot = fake.sources.find((s) => (s.buffer as { duration: number } | null) && s.to > 1.02 && !(s as unknown as { loop: boolean }).loop)!;
    ramps.length = 0;
    stop.hush(1.03);
    expect(shot.to).toBeCloseTo(1.05);
    expect(ramps).toContainEqual([0, expect.closeTo(1.05)]);
  });

  it('plays nothing late after a page hidden for a minute', () => {
    const s = setup();
    s.run('stopped', 0, 1.3);
    s.stop.hush(s.ctx.currentTime);
    s.advance(s.ctx.currentTime + 0.1);
    expect(s.playing()).toEqual([]);
    // Back with the round far on: only what runs at that moment, no knocks from in between.
    const made = s.step(moment('stopped', 24), 60);
    const running = crewCues(stopPlan(30)).lasting.filter((c) => c.from <= 24 && c.to > 24);
    expect(made.length).toBe(running.length);
  });

  it('drops what runs when the moment jumps, and plays no missed sound', () => {
    const s = setup();
    const { loosen, free, off } = stopPlan(30).wheels[3]!;
    s.run('stopped', 0, loosen.from + 0.2);
    expect(s.stop.count).toBeGreaterThan(0);
    // A jump past the loosening and the knocks.
    expect(free).toBeLessThan(off.to + 0.14);
    expect(s.step(moment('stopped', off.to + 0.14)).filter((x) => x.to - x.from < 0.5)).toEqual([]);
    s.advance(s.ctx.currentTime + 0.1);
    for (const source of s.playing()) expect(source.to - s.ctx.currentTime).toBeGreaterThan(1);
    // A slow frame: the moment falls behind the audio clock.
    s.step(moment('stopped', off.to + 0.16), 0.5);
    expect(s.stop.count).toBeGreaterThan(0);
  });

  it.each(['ready', 'arriving'] as const)('falls quiet at once for a new round (%s)', (phase) => {
    const s = setup();
    s.run('stopped', 0, 2);
    s.step(moment(phase, 0));
    s.advance(s.ctx.currentTime + 0.3);
    // At the start of an arrival the engine is not to be heard yet.
    expect(s.stop.count).toBe(0);
    expect(s.playing()).toEqual([]);
  });

  it('is silent without a round', () => {
    const s = setup();
    expect(s.step(undefined)).toEqual([]);
  });
});

describe('where the stop is heard from', () => {
  /** The pan of the panner made last (the engine's, once it has fired), facing along +z. */
  const last = (s: ReturnType<typeof setup>) => s.panners.at(-1)!.value;
  const ignited = stopPlan(30).ignition + 0.6;

  it('is the standing place: the car at its mark is heard from the right of someone who faces +z beside it', () => {
    const s = setup();
    s.run('stopped', ignited, ignited + 0.1);
    // From 1.65 m beside and 3.75 m ahead of the car's middle: 0.9 * 1.65 / hypot(1.65, 3.75, 1.5).
    expect(last(s)).toBeCloseTo(0.34, 2);
    // The same as the car pulls away: nothing jumps over.
    let pan = last(s);
    for (let i = 0; i <= 60; i++) {
      s.step(moment(i ? 'leaving' : 'stopped', i ? i / 60 : ignited + 0.2, 30));
      expect(Math.abs(last(s) - pan)).toBeLessThan(0.12);
      pan = last(s);
    }
  });

  it('is the nose of the car while the player is on it, also for what already runs', () => {
    const s = setup();
    // While fuel flows and no other sound begins, so that its panner is the last one made.
    const { shots, lasting } = crewCues(stopPlan(30));
    let from = stopPlan(30).fuel.from + 0.5;
    while (shots.some(({ at }) => Math.abs(at - from) < 0.3) || lasting.some((c) => c.sound !== 'fuel' && c.from < from + 0.3 && c.to > from - 0.3)) from += 0.1;
    s.run('stopped', from, from + 0.1);
    const fuel = s.panners.at(-1)!;
    const beside = fuel.value;
    s.step({ ...moment('stopped', from + 0.12), aboard: true });
    expect(Math.abs(fuel.value - beside)).toBeGreaterThan(0.1);
    // The ear on the hood: half a metre before the middle of the car.
    const hose = lasting.find((c) => c.sound === 'fuel')!.place;
    expect(fuel.value).toBeCloseTo(panAt(hose.x, hose.z + 0.5, 0), 3);
    s.step(moment('stopped', from + 0.14));
    expect(fuel.value).toBeCloseTo(beside, 6);
    const t = setup();
    for (let i = 0; i < 6; i++) t.step({ ...moment('stopped', ignited + i / 60), aboard: true });
    expect(last(t)).toBeCloseTo(0, 6);
  });

  it('hears from where a camera is, and moves what runs over at a cut', () => {
    const s = setup();
    const hose = crewCues(stopPlan(30)).lasting.find((c) => c.sound === 'fuel')!.place;
    const from = stopPlan(30).fuel.from + 0.1;
    let now = 1;
    /** As `step`, heard from a place of its own. */
    const hear = (t: number, ear: { x: number; z: number }, yaw: number) => {
      s.advance((now += 1 / 60));
      s.stop.update(now, moment('stopped', t), yaw, ear);
    };
    hear(from, { x: 0, z: -6 }, 0);
    const fuel = s.panners.at(-1)!;
    expect(fuel.value).toBeCloseTo(panAt(hose.x, hose.z + 6, 0), 3);
    // The same camera object, now on the other side of the car and turned round.
    const ear = { x: -3, z: 2 };
    hear(from + 1 / 60, ear, 0);
    expect(fuel.value).toBeCloseTo(panAt(hose.x + 3, hose.z - 2, 0), 3);
    ear.z = -6;
    hear(from + 2 / 60, ear, Math.PI);
    expect(fuel.value).toBeCloseTo(panAt(hose.x + 3, hose.z + 6, Math.PI), 3);
  });

  it('hears the leaving car from where the player stands, on its way out of the box', () => {
    const t = setup();
    for (let i = 0; i <= 125; i++) t.step(moment('leaving', i / 60));
    const car = carPlace(moment('leaving', 125 / 60), stopPlan(30), newPlace());
    expect(Math.abs(last(t) - panAt(car.x - 1.65, car.z + 3.75, 0, 1.5))).toBeLessThan(0.05);
    expect(Math.abs(car.x)).toBeGreaterThan(0.5);
  });

  it('hears each gun and wheel on the side where the wheel is', () => {
    const { shots, lasting } = crewCues(stopPlan(30));
    stopPlan(30).wheels.forEach((w, i) => {
      const { axle, side } = CORNERS[i]!;
      const cues = [...lasting.filter((c) => c.sound === 'gun' && (c.from === w.loosen.from || c.from === w.tighten.from)), ...shots.filter((c) => c.at === w.off.to)];
      expect(cues).toHaveLength(3);
      for (const { place } of cues) expect(Math.hypot(place.x - side * axle.x, place.z - axle.z)).toBeLessThan(0.3);
    });
  });

  it('runs the same way for eye and ear', () => {
    for (const [phase, t] of [['leaving', 0.5], ['leaving', 2], ['leaving', LEAVE_TIME], ['over', 1]] as const) {
      const seen = carPlace(moment(phase, t), stopPlan(30), newPlace());
      const heard = ownEngine(moment(phase, t), stopPlan(30));
      expect([heard.x, heard.z]).toEqual([seen.x, seen.z]);
    }
    expect((goneAfter(2.5) - goneAfter(2)) / 0.5).toBeCloseTo(16.7, 6);
    expect((goneAfter(1.001) - goneAfter(0.999)) / 0.002).toBeCloseTo(8.35, 6);
  });
});

describe('everything together', () => {
  it('lets its limiter lead where it is told, behind which left and right can change places', () => {
    const fake = fakeContext();
    const to: unknown[] = [];
    Object.assign(fake.ctx, { createWaveShaper: () => ({ curve: null, connect: (n: unknown) => to.push(n), disconnect() {} }) });
    const master = fake.ctx.createGain();
    const out = fake.ctx.createGain();
    new PitSounds(fake.ctx, master, 9, undefined, out);
    expect(to).toContain(out);
    expect(to).not.toContain(fake.ctx.destination);
  });

  it('keeps the number of sources bounded over ten minutes', () => {
    const fake = fakeContext();
    const pit = new PitSounds(fake.ctx, fake.ctx.createGain(), 9);
    let most = 0;
    for (let i = 0; i < 600 * 30; i++) {
      fake.advance(i / 30);
      pit.update(false, undefined, 0);
      most = Math.max(most, fake.playing().length);
    }
    expect(fake.sources.length).toBeGreaterThan(300);
    expect(most).toBeLessThan(45);
    expect(pit.count).toBeLessThanOrEqual(GROUP_MOST);
  });
});

describe('samples', () => {
  const rate = 48000;
  it.each([
    ['knock', knock(rate)],
    ['thud', thud(rate)],
    ['swish', swish(rate)],
    ['clunk', clunk(rate)],
    ['clank', clank(rate)],
    ['put down', putDown(rate)],
    ['gun', gun(rate)],
    ['starter', starter(rate)],
    ['cheer', cheer(rate)],
  ])('%s starts and ends in silence and stays within range', (_, data) => {
    expect(Math.abs(data[0]!) + Math.abs(data.at(-1)!)).toBe(0);
    expect(data.every((v) => Math.abs(v) <= 1)).toBe(true);
    expect(data.some((v) => Math.abs(v) > 0.5)).toBe(true);
  });

  it('waves the player off with a short soft swish, not with a blow on the car', () => {
    expect(PAT_CUE.sound).toBe('swish');
    const data = swish(rate);
    expect(data.length / rate).toBeLessThanOrEqual(0.25);
    // It swells: no blow at its start.
    const top = (from: number, to: number) => Math.max(...data.subarray(Math.round(from * data.length), Math.round(to * data.length)).map(Math.abs));
    expect(top(0, 0.1)).toBeLessThan(0.3);
    expect(top(0.3, 0.7)).toBeGreaterThan(0.6);
  });

  it('loops the fuel without a jump', () => {
    const data = fuel(rate);
    let step = 0;
    for (let i = 1; i < data.length; i++) step = Math.max(step, Math.abs(data[i]! - data[i - 1]!));
    expect(Math.abs(data[0]! - data.at(-1)!)).toBeLessThanOrEqual(step);
  });

  it('limits without touching what is moderate', () => {
    const curve = limiterCurve(4097);
    expect(curve[2048]).toBe(0);
    expect(curve[2048 + 1024]).toBeCloseTo(0.5, 6);
    expect(Math.max(...curve)).toBeLessThan(CEILING);
  });
});
