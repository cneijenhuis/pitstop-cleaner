/*
 * Which side is which. The car drives towards -z, so +x is on its right. Everything that stands, sounds or works on
 * one side of it takes its sign from here. Pure.
 *
 * All of the stop is planned like this, with the box on the right of the car. A track whose box is on its left
 * (`Track.mirrored`) changes nothing of the plan: the finished places, directions and pictures are mirrored where they
 * are handed out (the pit's group, the car's place, the camera, the replay's figure and the two channels of sound).
 * The car itself, what is written anywhere, and the player's hands are not mirrored.
 */

export type Side = 1 | -1;

/** The side of the garages, and of the fuel port. */
export const GARAGE: Side = 1;
/** The side of the lane, the pit wall and the main straight; the player stands there too. */
export const TRACK = -GARAGE as Side;
