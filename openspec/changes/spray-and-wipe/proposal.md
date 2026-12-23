# Proposal

## Why

Spraying and wiping is the core verb of the game. It must feel physical and readable on a phone with a thumb as well as with a mouse, and it must create the skill the score rewards: spray before you wipe, and let stubborn dirt soak.

## What Changes

- **Two tools, spray and cloth.** On touch, two large tool buttons in the bottom corners (thumb reach) choose the active tool and the finger drags on the windscreen to use it; holding the spray button and dragging with the other hand also works. On desktop, left mouse wipes, right mouse (or holding Space) sprays, and the cursor aims.
- **Spray**: a cone of droplets raycast onto the windscreen, adding fluid around the hit point; holding longer adds more.
- **Soaking**: fluid loosens dirt over time, at a rate that depends on the dirt type (bugs slowest).
- **Wipe**: a cloth stroke along the drag path removes fluid and loosened dirt. Dry dirt only partly comes off and smears in the stroke direction; smears lower quality. This is the only mistake mechanic.
- **Cloth grip**: the right hand grips the bunched cloth at rest and only opens flat to press it against the glass while wiping (today it is always flat, so the cloth would fall out of the hand). This needs a second cloth shape and hand pose, and closes the gaps between the cloth layers that show once the hand tilts. The hands have 6 triangles left of their 14k budget, so the design must save some or raise it.
- First-person hands animate with the tools (bottle squeeze, cloth following the stroke); spray hiss and squeak sounds; short vibration where supported (not on iOS Safari).

## Out of scope

Kept out to keep the game simple: fluid running or dripping, leftover fluid drying into streaks, the cloth getting dirty or being flipped.

## Capabilities

### New Capabilities
- `cleaning-tools`: Tool selection and input mapping on touch and desktop, spray, soaking, wiping and smearing.
- `tool-feedback`: Hand animations, sounds and haptics for the tools.

### Modified Capabilities
- `windscreen-dirt`: Adds the transitions the tools apply to the grid (add fluid, soak, wipe, smear).

## Impact

`src/tools/`, extensions in `src/dirt/` (pure, unit tested), self-hosted audio files. Depends on `windscreen-dirt` and `first-person-camera`.
