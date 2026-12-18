# Proposal

## Why

Spraying and wiping is the core verb of the game. It must feel physical and readable on a phone with a thumb as well as with a mouse, and it must create the skill the score rewards: spray enough, let it soak, wipe in clean strokes, don't leave it wet.

## What Changes

- **Two tools, spray and cloth.** On touch, two large tool buttons in the bottom corners (thumb reach) choose the active tool and the finger drags on the windscreen to use it; holding the spray button and dragging with the other hand also works. On desktop, left mouse wipes, right mouse (or holding Space) sprays, and the cursor aims.
- **Spray**: a cone of droplets raycast onto the windscreen, adding fluid around the hit point; holding longer adds more. Too much fluid runs down the screen (a cheap drip simulation in the grid) and makes extra work.
- **Soaking**: fluid loosens dirt over time, at a rate that depends on the dirt type (bugs slowest).
- **Wipe**: a cloth stroke along the drag path removes fluid and loosened dirt. Dry dirt only partly comes off and smears in the stroke direction. The cloth gets dirtier with use and smears more; a quick "flip cloth" gesture (tap the cloth button) gives a clean side once per stop.
- **Leftover fluid** dries into streaks after a few seconds, which lowers quality.
- First-person hands animate with the tools (bottle squeeze, cloth following the stroke); spray hiss and squeak sounds; short vibration on touch devices that support it.

## Capabilities

### New Capabilities
- `cleaning-tools`: Tool selection and input mapping on touch and desktop, spray, soaking, wiping, smearing, cloth dirtiness, drips and drying.
- `tool-feedback`: Hand animations, sounds and haptics for the tools.

### Modified Capabilities
- `windscreen-dirt`: Adds the transitions the tools apply to the grid (add fluid, soak, wipe, smear, dry).

## Impact

`src/tools/`, extensions in `src/dirt/` (pure, unit tested), self-hosted audio files. Depends on `windscreen-dirt` and `first-person-camera`.
