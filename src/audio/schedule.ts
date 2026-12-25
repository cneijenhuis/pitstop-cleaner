/*
 * What happens around the pit box and when: single events in the background and groups of cars on the main
 * straight, handed out one after the other by a seeded generator. Times in seconds from the start. Pure.
 */
import type { ClassId } from '../cars/shape.ts';
import { mulberry32 } from '../dirt/random.ts';

export type EventKind = 'gun' | 'clank' | 'putdown' | 'cheer';

export interface PitEvent {
  at: number;
  kind: EventKind;
  /** 0.4 to 1. */
  strength: number;
  /** Seconds it lasts, for guns and cheers. */
  length: number;
  /** Along the pit lane, -1 to 1: which garage, or which part of the grandstand. */
  side: number;
}

export type EngineKind = 'v6' | 'flat6' | 'v8' | 'v6rough';

export interface PassingCar {
  /** When it is level with the box. */
  at: number;
  /** Its class: all of them share the road, whatever is played. */
  cls: ClassId;
  kind: EngineKind;
  /** Metres per second, 60 to 80: the faster the class, the faster. */
  speed: number;
  /** Its revs against the usual of its engine. */
  tune: number;
  strength: number;
  /** When it changes up, in seconds from `at`, or null. */
  shift: number | null;
}

/** Seconds between the events of the garages, and between cheers. */
export const EVENT_GAP = { least: 2, most: 8 };
export const CHEER_GAP = { least: 11, most: 28 };
/** Seconds from the last car of a group to the first of the next, and between the cars of a group. */
export const GROUP_GAP = { least: 5, most: 20 };
export const CAR_GAP = { least: 0.6, most: 1.5 };
export const GROUP_MOST = 5;

const KINDS: readonly EngineKind[] = ['v6', 'flat6', 'v8', 'v6rough'];
/** The turbo V6s are Hypercars and the flat six is a GT3; a V8 is an LMP2 or, as often, a GT3. */
const CLASS_OF: Record<EngineKind, ClassId> = { v6: 'hypercar', v6rough: 'hypercar', flat6: 'gt3', v8: 'lmp2' };
/** The least metres per second of each class; up to 4 more. */
export const CLASS_SPEED: Record<ClassId, number> = { gt3: 60, lmp2: 68, hypercar: 74 };
const GARAGE: readonly EventKind[] = ['gun', 'clank', 'putdown', 'gun', 'clank'];

/** The events of the background in order of time. */
export function eventSchedule(seed: number): () => PitEvent {
  const random = mulberry32(seed);
  const between = (least: number, most: number) => least + (most - least) * random();
  let garage = between(1, 3);
  let cheer = between(6, 14);
  return () => {
    const cheering = cheer < garage;
    const at = cheering ? cheer : garage;
    const kind = cheering ? 'cheer' : GARAGE[Math.floor(random() * GARAGE.length)]!;
    if (cheering) cheer += between(CHEER_GAP.least, CHEER_GAP.most);
    else garage += between(EVENT_GAP.least, EVENT_GAP.most);
    const length = kind === 'cheer' ? between(2, 4) : between(0.25, 0.7);
    return { at, kind, length, strength: between(0.4, 1), side: between(-1, 1) };
  };
}

/** The groups of cars in order of time; a single car is a group of one. */
export function trafficSchedule(seed: number): () => PassingCar[] {
  const random = mulberry32(seed ^ 0x5ca1ab1e);
  const between = (least: number, most: number) => least + (most - least) * random();
  let last: number | null = null;
  let kind = Math.floor(random() * KINDS.length);
  return () => {
    // The first one soon: the player should not wait for it.
    let at = last === null ? between(3, 5) : last + between(GROUP_GAP.least, GROUP_GAP.most);
    const size = random() < 0.45 ? 1 : 2 + Math.floor(random() * (GROUP_MOST - 1));
    return Array.from({ length: size }, (_, i) => {
      if (i) at += between(CAR_GAP.least, CAR_GAP.most);
      last = at;
      // Never the same engine twice running: cars close together are told apart.
      kind = (kind + 1 + Math.floor(random() * (KINDS.length - 1))) % KINDS.length;
      const motor = KINDS[kind]!;
      const cls = motor === 'v8' && random() < 0.5 ? 'gt3' : CLASS_OF[motor];
      return {
        at,
        cls,
        kind: motor,
        speed: CLASS_SPEED[cls] + between(0, 4),
        tune: between(0.93, 1.07),
        strength: between(0.75, 1),
        shift: random() < 0.4 ? between(-1.4, -0.6) : null,
      };
    });
  };
}
