# Proposal

## Why

Only the tools can be heard so far. A real pit lane is never quiet: other garages work, fans cheer across the main straight, and race cars fly past. This makes the place believable and the stop exciting (user request).

## What Changes

- **Background**: a constant, quiet bed of pit noise: other mechanics and garages (murmur, now and then a distant air gun, a clank, a tool put down) and the fans in the grandstand across the main straight, with a cheer from time to time.
- **Passing cars** on the main straight every now and then, alone or several close together, with the typical drop in pitch as they go by, moving from one side to the other.
- **Our own stop**: the car's engine as it drives in, stops and leaves, the air guns of our mechanics and the fuel flow. Beeps for the last five seconds were built and removed at the user's wish: the hose leaving is sign enough.
- The tools stay clearly audible over all of it.

## Out of scope

A sound switch and volume (`game-shell`), music, spoken words, seeing the passing cars.

## Capabilities

### New Capabilities
- `pit-sounds`: Background, passing cars, own car and crew, and the balance between them.

### Modified Capabilities
None.

## Impact

`src/audio/`. Reads the moment of the round (`src/round/phase.ts`) and the view direction. Takes over the sounds planned in `pitstop-round`.
