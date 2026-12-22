# Proposal

## Why

Cleaning is only interesting if the dirt is varied and the game can measure, precisely and fairly, how much of it is gone and how well. That model should be pure logic, independent of rendering, so it can be tested and tuned.

## What Changes

- A windscreen dirt model: a 2D grid over the windscreen's UV space (resolution chosen in design, around 128×64) where each cell stores amounts of several dirt types and of cleaning fluid. Cells outside the tapered glass (`isOnGlass`) hold no dirt and do not count in any measurement.
- Dirt types with different behaviour:
  - **Dust**: light film, partly comes off with a dry wipe.
  - **Bugs**: dense splats, must soak in fluid for a moment before they wipe off.
  - **Oil/rubber film**: dark streaky film from the car ahead, needs fluid and several passes.
- A seeded dirt generator that splatters a believable pattern (more bugs low and in the centre, rubber film in streaks, dust everywhere) with a dirtiness level so rounds can get harder.
- Measurements: **coverage** (how much of the screen is clean) and **quality** (how much smearing is left; leftover fluid does not count), both weighted towards the driver's sight zone (the area in front of the driver's eyes). The zone is not shown during play; it is only revealed on the results screen.
- A renderer bridge that uploads the grid to a texture each frame it changes, and a windscreen shader that draws dirt, smears and the wet sheen from it.

## Capabilities

### New Capabilities
- `windscreen-dirt`: Dirt types and their properties, the seeded generator, the driver's sight zone and the coverage/quality measurements.
- `windscreen-rendering`: How the dirt and fluid grid is shown on the windscreen mesh.

### Modified Capabilities
None.

## Impact

`src/dirt/` (pure model, fully unit tested), `src/scene/windscreen-material.ts`. Depends on `pitstop-scene` for the mesh. Tools that change the grid come in `spray-and-wipe`.
