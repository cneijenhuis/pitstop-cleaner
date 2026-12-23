# Proposal

## Why

Cleaning is only interesting if the dirt is varied and the game can measure, precisely and fairly, how much of it is gone and how well. That model should be pure logic, independent of rendering, so it can be tested and tuned.

## What Changes

- A windscreen dirt model: a grid of about 5 mm cells over the windscreen's UV space where each cell stores amounts of several dirt types, smearing and cleaning fluid. Cells outside the tapered glass (`isOnGlass`) hold nothing and do not count in any measurement.
- Three dirt types that look clearly different:
  - **Dust**: a light film over the whole glass.
  - **Bugs**: small pale sprays, some with a thin trace pointing up the glass.
  - **Rubber**: small dark specks and short smudges from the tyres of the cars ahead.
- A seeded generator that splatters a believable pattern with a dirtiness level from 0 to 1. The same seed and level always give the same windscreen; different seeds at the same level are about equally dirty.
- Measurements for the later score: **coverage** (share of the starting dirt that is gone) and **quality** (how little is smeared), both weighted towards the driver's sight zone. The zone is not shown during play, only on the results screen.
- The windscreen is drawn with this dirt, from both poses, at no extra draw call. Every page load gives a new pattern; `?seed=` and `?dirt=` fix it for testing.

## Out of scope

How each type reacts to fluid and wiping, and how fluid and smears look, come with `spray-and-wipe`, where they can be made and judged. The fields for them exist from the start.

## Capabilities

### New Capabilities
- `windscreen-dirt`: Dirt grid, dirt types, the seeded generator, the driver's sight zone and the coverage/quality measurements.
- `windscreen-rendering`: How the dirt grid is shown on the windscreen mesh.

### Modified Capabilities
None.

## Impact

`src/dirt/` (pure model, fully unit tested), `src/scene/windscreen-material.ts`, the windscreen's material in `src/scene/car.ts`, wiring in `src/scene.ts`. The rendering part comes after `cockpit`, because the look depends on what is behind the glass. Tools that change the grid come in `spray-and-wipe`.
