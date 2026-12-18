# Proposal

## Why

The game lives in one place: a pit box during an endurance race, seen through the eyes of the window cleaner. The scene has to read immediately as "pit stop" on a small screen while staying light enough for phones, and it has to be original (no real cars, teams or liveries).

## What Changes

- A procedurally built, low-poly endurance prototype car (closed cockpit, curved windscreen, headlights, race number on an original livery), built in code from Three.js primitives and curves so no model files are needed.
- The windscreen is a separate mesh with its own UV-mapped material so later changes can paint dirt and fluid onto it.
- Pit lane and box: painted box markings, pit wall, garage front with floodlights, a few static crew silhouettes with tools (fuel rig, wheel guns). Dusk lighting with the garage lights as key light, so the windscreen gets readable reflections.
- First-person camera rig with two poses: standing in the box waiting for the car, and crouched on the car's nose looking down at the windscreen. A smooth jump animation moves between them. Small head bob and limited look-around (drag on touch, mouse on desktop) in each pose.
- First-person hands: one holding a spray bottle, one holding a cloth, positioned in the lower corners and animated later by `spray-and-wipe`.
- Performance budget: one shadow-casting light at most, merged static geometry, target under 100 draw calls.

## Capabilities

### New Capabilities
- `pitstop-scene`: The car, windscreen mesh, pit box and lighting, and their performance budget.
- `first-person-camera`: Standing and on-hood poses, the jump transition, look-around limits and first-person hands.

### Modified Capabilities
None.

## Impact

`src/scene/` (car, pit, lighting builders), `src/camera/`. Depends on `project-foundation`. The car arriving and leaving is driven by `pitstop-round`; here the car can be placed in the box statically.
