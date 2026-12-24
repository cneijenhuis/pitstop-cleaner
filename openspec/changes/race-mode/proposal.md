# Proposal

## Why

One stop after another at the same hour has no arc. A 24-hour race with five stops from afternoon through the night to the next noon gives one, and shows the pit lane in changing light. The harder level is not needed for now: the user finds Normal right.

## What Changes

- **Two ways to play**: "Quick Stop" (the present single stop) and "Race".
- **Race**: 24 hours with five stops, in daylight in the afternoon, at dusk, at night, at dawn and in full daylight again. Each has its light, with the sun where it really stands over Le Mans in mid-June.
- **Result of the race**: the five stops and their average, 0 to 100, with a best result of its own. A race can be left and continued.
- **Hard is hidden**, not removed.

## Out of scope

- Positions, rivals, weather, wear, stops that differ in length or dirt. Visible cars on the main straight.

## Capabilities

### New Capabilities
- `race`: Course, stops and result of a race.

### Modified Capabilities
- `start-menu`, `game-persistence`, `pause`, `results-screen`: Two modes, no choice of difficulty.
- `pitstop-scene`: Light for all times of day.

## Impact

`src/scene/time-of-day.ts`, `lighting.ts`, painted light in `src/scene/pit/`, `src/app/`, `src/ui/`, `src/storage.ts`, new `src/race/`. Depends on `replay` and `track-ends`.
