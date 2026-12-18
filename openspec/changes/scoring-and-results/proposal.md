# Proposal

## Why

The score has to reward three things the player can feel: being fast, cleaning a lot of the screen, and cleaning it well. It must be explainable at a glance so players know what to improve.

## What Changes

- **Score** from four parts, all computed from the round result by pure functions:
  - **Coverage** points: how much of the screen is clean, weighted towards the driver's sight zone.
  - **Quality** points: fewer smears, streaks and leftover fluid score more.
  - **Time** points: seconds to spare when hopping off before the release, plus a small bonus for a quick jump when the car stops.
  - **Penalties**: early jump, still on the car at release.
- Exact weights in the design, tuned so that a fast-but-sloppy and a slow-but-perfect stop both score less than a good stop.
- Grade from the total (for example D to S) and a short driver radio line as feedback ("Can't see a thing!" up to "Crystal clear, thanks!").
- **Results screen** over the scene: total, grade, the four parts with their values, a before/after view of the windscreen with the sight zone, and buttons to retry the same stop or start a new one.
- Live HUD during cleaning: remaining stop time and a coverage meter (quality is revealed at the end).

## Capabilities

### New Capabilities
- `scoring`: Score parts, weights, penalties and grade.
- `results-screen`: The results overlay, before/after view, radio line, retry and next actions.
- `cleaning-hud`: Remaining time and live coverage meter.

### Modified Capabilities
None.

## Impact

`src/score/` (pure, unit tested), `src/ui/results.ts`, `src/ui/hud.ts`. Depends on `pitstop-round` and `windscreen-dirt`.
