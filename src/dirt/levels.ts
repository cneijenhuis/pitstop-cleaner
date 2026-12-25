/*
 * The two difficulties. Hard takes the same time: there are more bugs, and the dirt holds on, so that one
 * soaked pass of the cloth takes only a part of it.
 */
export type Level = 'normal' | 'hard';

/** For each kind, the share of a pass's work that is done on it: 1 is Normal. */
export interface Grip {
  dust: number;
  rubber: number;
  bugs: number;
}

export interface Difficulty {
  /** How many times the usual number of bugs, and of their dirt. */
  bugs: number;
  grip: Readonly<Grip>;
}

export const LEVELS: Readonly<Record<Level, Difficulty>> = {
  normal: { bugs: 1, grip: { dust: 1, rubber: 1, bugs: 1 } },
  hard: { bugs: 1.7, grip: { dust: 0.9, rubber: 0.45, bugs: 0.33 } },
};

/** A level on a car whose own dirt is `car`: more of it and holding more, as both say. */
export const levelOn = (level: Difficulty, car: Difficulty): Difficulty => ({
  bugs: level.bugs * car.bugs,
  grip: { dust: level.grip.dust * car.grip.dust, rubber: level.grip.rubber * car.grip.rubber, bugs: level.grip.bugs * car.grip.bugs },
});
