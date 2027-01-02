import type { EngineKind } from '../audio/schedule.ts';
import type { Vec3 } from '../camera/math.ts';
import type { Difficulty } from '../dirt/levels.ts';

/*
 * The measures of a class of car: all that anybody outside its own builder has to know of its shape. Car-local
 * metres, y up, the nose points along -z, the garages are on the +x side (see `sides.ts`). Pure.
 *
 * Everything planned around the car (crew, player, cleaner, sight zones) was first planned around the LMP2 and takes
 * its places from the differences between the measures here and those of the LMP2 (see `fit.ts`).
 */

export type ClassId = 'lmp2' | 'hypercar' | 'gt3';

/** The windscreen, a patch of a cone lying on its back (see `scene/windscreen.ts`). Angles in radians. */
export interface GlassShape {
  /** Lower end of the centreline, where the glass meets the hood. */
  base: Vec3;
  /** Rake of the centreline above horizontal. */
  rake: number;
  /** Length of the centreline. */
  length: number;
  /** Section radius at the base and distance from the base to the apex (sets the taper). */
  radius: number;
  /** Height of the round section relative to its width: below 1 the glass is flatter across. */
  flat: number;
  /** Squareness of the section: 2 (or nothing) is an ellipse, more has a flatter top and steeper sides. */
  square?: number;
  apex: number;
  /** Angle around the section at the lower and upper corners. */
  phiBottom: number;
  phiTop: number;
  /** How much further back the upper corners sit than the middle of the upper edge. */
  topSweep: number;
  /** How far in from the edge the glass is hidden, metres, where the frame of the car reaches further in than the lip of the seal (`SEAL_LIP`). */
  lip?: number;
}

type Keys = [z: number, value: number][];
/** Cross-sections of the hood by z, from the nose to under the glass (see `sectionTrack` in `scene/loft.ts`). */
export interface HoodShape {
  hw: Keys;
  yt: Keys;
  yb: Keys;
  ym: Keys;
  n: Keys;
  nb: Keys;
}

/** The canopy behind the glass by z: roof line, half width at its foot, squareness of the roof; `deck`: height of its foot. */
export interface RoofShape {
  top: Keys;
  width: Keys;
  power: Keys;
  deck: number;
  /** Half width at its foot beside the glass and just behind it, where the glass itself is narrower there. */
  flank?: Keys;
}

/** An axle: z position, tyre radius and width, height of the wheel centre and half the track. */
export interface Axle {
  z: number;
  y: number;
  r: number;
  w: number;
  x: number;
}

/**
 * How the driver sits, for the builder of the cockpit: the body, the seat behind it and the hands on the wheel follow
 * from this and the eyes.
 */
export interface Posture {
  /** From the eyes (y up, z back): where the head turns, the neck and the hips. */
  head: { y: number; z: number };
  neck: { y: number; z: number };
  hips: { y: number; z: number };
  /** A knee: how far to either side of the driver's middle (x), how high and where along. */
  knee: Vec3;
  /** The steering wheel: its centre, half width and height, the radius of a grip and how far its top leans away. */
  wheel: { centre: Vec3; half: readonly [number, number]; rim: number; tilt: number };
}

/** What drives the car, as heard. */
export interface Engine {
  motor: EngineKind;
  /** It leaves the box on an electric motor, and the engine fires on the way down the lane. */
  electric: boolean;
}

export interface CarShape {
  /** Seconds a stop with it takes; 30 where not said. */
  stop?: number;
  /** How much later than usual its tyre carriers set out with the second new wheels (s). */
  secondWheelsLater?: number;
  id: ClassId;
  /** As the menu shows it. */
  name: string;
  glass: GlassShape;
  hood: HoodShape;
  roof: RoofShape;
  /** How much dirt it brings and how firmly that holds, on top of the level. */
  dirt: Readonly<Difficulty>;
  /** Midpoint between the driver's eyes. */
  eye: Vec3;
  driver: Posture;
  /** How the player gets to the glass: lying on the hood, or kneeling before an upright glass (comes with GT3). */
  cleanerPose: 'lie' | 'kneel';
  front: Axle;
  rear: Axle;
  /** Half the width over the wheels, half the length, the height. */
  halfWidth: number;
  halfLength: number;
  height: number;
  /**
   * Where the fuel man's hand is when it waves the player off, in the air beside the glass: how far out, how high, and
   * where along. `pat` for an upright screen, `patWide` for one wider than high.
   */
  pat: Vec3;
  patWide: Vec3;
  /** Feet of the air jacks. */
  jacks: readonly (readonly [x: number, z: number])[];
  /** Middle of each headlight and rear light, for their glare: `x` is half the distance between the two. */
  lamps: { front: Vec3; rear: Vec3 };
  engine: Readonly<Engine>;
  /** Where the fuel nozzle meets the flank towards the garages (+x), and the outward direction there. */
  port: { at: Vec3; normal: Vec3 };
}
