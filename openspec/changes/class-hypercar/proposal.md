# Proposal

## Why

There is one car, modelled on an LMP2. Endurance races are driven by several classes at once, and cleaning their windscreens is not the same job. A choice of class gives the game a ladder that racing fans know: the faster the car, the harder the job. The Hypercar comes first, because its shape is closest to the present car; GT3 follows in `class-gt3`.

## What Changes

- **Choice of class** in the menu beside the track, for Quick Stop and Race alike. LMP2 is the first choice, the last one chosen is remembered, every class is allowed on every track.
- **LMP2** is today's car and today's game, unchanged. All results so far are kept as those of LMP2.
- **Hypercar**: a wider, sharper prototype with a hybrid drive. Many baked-on insects that need more spray, time and passes: the hardest class.
- **Best results** for each track and class. A race keeps its class from its first stop to its last.
- **Passing cars** on the main straight are heard as a mix of the classes, GT3 included.
- Everything that depends on the car's shape moves behind one description of a class, so that GT3 is only a further one.

## Out of scope

- GT3 as a car to clean (`class-gt3`).
- Other classes seen in the neighbouring boxes; other teams, liveries or crews.
- Another length of the stop, other rules of points, a choice of difficulty beside the class.
- Names, badges, sponsors and liveries of real cars and teams.

## Capabilities

### New Capabilities
- `car-classes`: Which classes there are, choosing one, how they differ and what stays the same.

### Modified Capabilities
- `pitstop-scene`: The car is that of the chosen class.
- `start-menu`: Choice of class; the hidden difficulty belongs to LMP2.
- `game-persistence`: Best results for each track and class, the class chosen.
- `race`: One class for a whole race.
- `pit-sounds`: Engines of the classes; the Hypercar rolls away on its electric motor.

## Impact

`src/scene/car.ts` and its parts, `src/scene/windscreen.ts`, `glass*.ts`, `cockpit*.ts`, `driver*.ts`, `hood.ts`, `headlights.ts`, `wheels.ts`, `src/scene/crew-plan.ts`, `cleaner-*.ts`, `src/dirt/*`, `src/camera/pose.ts`, `src/tools/glass-hit.ts`, `src/replay/angles.ts`, `src/audio/*`, `src/ui/menu.ts`, `src/app/*`, `src/storage.ts`, `src/race/course.ts`. Builds on the three track changes, which are to be archived first.
