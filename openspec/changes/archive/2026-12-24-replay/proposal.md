# Proposal

## Why

The player only ever sees their own hands, and most of what the crew does happens behind them. A replay as on television shows the whole stop from outside, with the cleaner at its centre: how good or how clumsy it looked.

## What Changes

- **Behind the results** a replay of the stop just finished starts by itself once the car has left. "Watch replay" hides the results and shows it in full; a tap brings them back. It plays the stop as it happened: every squirt and every stroke, the time on the hood, a stumble, an overrun.
- **About 25 seconds**, cut like a broadcast: the car pulls in, the jump, parts of the cleaning and of the crew's work, the hop off, the car leaves. Long middle parts are shortened by cutting from one moment to a later one.
- **Several camera angles**, chosen at random each time from a set of prepared ones, most of them on the cleaner. The same stop looks different each time it is replayed.
- **The cleaner gets a body**: helmet, suit, gloves, bottle and cloth, moving as the player moved.
- Sound as heard from the camera, quieter behind the results. When a replay is over, the next one starts with other angles.

## Out of scope

- Saving or sharing a replay or a video, replays of earlier stops, slow motion, a camera moved by the player.

## Capabilities

### New Capabilities
- `replay`: What is recorded, how it is cut, cameras, controls.
- `cleaner-figure`: The cleaner seen from outside.

### Modified Capabilities
- `results-screen`: Replay behind the results, button to hide them.
- `pitstop-scene`: Surroundings complete enough for the replay's cameras.

## Impact

New `src/replay/` (recording, cut, choice of cameras: pure and tested), a figure beside `src/scene/crew*.ts`, `src/scene.ts`, `src/app/`, `src/ui/round-ui.ts`, sounds that depend on where one listens. Depends on `pit-choreography` and `tyre-change`.
