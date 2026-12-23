# Proposal

## Why

The score has to reward three things the player can feel: cleaning a lot of the screen, cleaning it well, and not holding up the car. It must be explainable at a glance so players know what to improve.

## What Changes

- **Score** from three parts, all computed from the round result by pure functions:
  - **Coverage** points: how much of the screen is clean, weighted towards the driver's sight zone.
  - **Quality** points: fewer smears score more, but only in proportion to coverage, so an untouched windscreen scores 0.
  - **Overrun penalty**: heavy penalty points per second the car was held after the crew finished. (The early-jump stumble needs no separate penalty: it costs cleaning time.)
- The total is shown as points from 0 to 100: coverage and quality together make up the 100, the overrun penalty is subtracted, and the total never goes below 0.
- Exact weights in the design, tuned so that a sloppy on-time stop and a perfect stop with a few seconds of overrun both score less than a good on-time stop.
- Grade from the total (for example D to S) and a short driver radio line as feedback ("Can't see a thing!" up to "Crystal clear, thanks!").
- **Results screen** over the scene: total, grade, the three parts with their values, a before/after view of the windscreen with the sight zone, and buttons to retry the same stop or start a new one.
- HUD during cleaning shows only the stop gauge (overrun counter after it). There is no coverage or quality meter: like a real cleaner, the player judges the glass by eye, and both are revealed on the results screen.

## Capabilities

### New Capabilities
- `scoring`: Score parts, weights, penalties and grade.
- `results-screen`: The results overlay, before/after view, radio line, retry and next actions.
- `cleaning-hud`: The stop gauge and overrun counter.

### Modified Capabilities
None.

## Impact

`src/score/` (pure, unit tested), `src/ui/results.ts`, `src/ui/hud.ts`. Depends on `pitstop-round` and `windscreen-dirt`.
