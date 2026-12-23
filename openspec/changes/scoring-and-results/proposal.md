# Proposal

## Why

A stop needs a result that says how good it was and what to do better. Practised players reach 96 to 98% cleaned, so points that simply follow the percentage would put nearly everyone above 90.

## What Changes

- **Points from 0 to 100**, computed by pure functions from the round's record:
  - *Clean glass*: a curve on the cleaned share in which the last few percent count most (90% gives 50 points, 96% gives 75, 98% gives 88).
  - *Smears* take points away as if that share of the glass were still dirty.
  - *Overrun* takes 10 points for every second started. The total never goes below 0.
- **Grade** S, A, B, C or D and one line from the driver on the radio, which names the main fault.
- **Results screen** in place of the provisional card: points, grade, radio line, the three parts, the windscreen before and after with the driver's sight zones, and buttons for the same stop again and a new one.
- **Two sight zones** instead of one: straight ahead counts three times, the wider area for corners, crests and dips twice, the rest once.
- Still nothing on the screen while cleaning: no timer, no coverage or quality.

## Out of scope

- Best scores, difficulty levels and the harder dirt (`game-shell`). The dirt of the normal stop stays as it is.

## Capabilities

### New Capabilities
- `scoring`: Points, penalties, grade and radio line.
- `results-screen`: What is shown after a stop and how it goes on from there.

### Modified Capabilities
- `pitstop-round`: The provisional end card goes.
- `windscreen-dirt`: Two sight zones.

## Impact

`src/score/` (pure, unit tested), `src/ui/`, `src/dirt/sight-zone.ts`, `src/scene.ts`. Depends on `pitstop-round` and `windscreen-dirt`.
