# Proposal

## Why

GT3 cars are the slowest and most numerous class of the 24-hour races, and the ones closest to a road car. Their windscreen is large and upright: another job than on a prototype, with big strokes instead of small ones. It is the easiest class and a good way into the game.

## What Changes

- **GT3** as a third class in the menu, first in the list, built in code after a real car of the class.
- **A large windscreen**: at least 1.4 times the glass of the LMP2, flatter and more upright, seen from a pose of its own on a long hood.
- **Loose dirt**: mostly dust and rubber, few bugs, nearly all gone in one soaked wipe.
- **Crew, jump, replay and sound** follow the taller car with its front engine.

## Out of scope

- Everything that `class-hypercar` leaves out; other classes seen in the neighbouring boxes.
- A longer stop or a larger cloth for the large glass.

## Capabilities

### Modified Capabilities
- `car-classes`: The GT3 and its windscreen.
- `first-person-camera`: Pose in front of a windscreen that is wide and upright.

## Impact

A new description of a class with its builders, `src/camera/pose.ts`, poses in `src/scene/cleaner-*.ts`, `src/audio/*`. Depends on `class-hypercar`.
