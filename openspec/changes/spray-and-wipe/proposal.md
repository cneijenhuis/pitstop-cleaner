# Proposal

## Why

Spraying and wiping is the core verb of the game. It must feel physical and readable on a phone with a thumb as well as with a mouse, and it must create the skill the score rewards: spray before you wipe, and let stubborn dirt soak.

## What Changes

- **Two tools, spray and cloth, on the hood.** The finger or cursor on the glass uses the active tool. The hands are the tool buttons: tap the bottle or the cloth to make it active; hold the bottle with one thumb and drag with the other hand to spray for as long as it is held. On desktop left mouse wipes, right mouse or held Space sprays.
- **Spray** adds fluid in a round cone around the aimed point; holding longer adds more.
- **Soaking**: fluid loosens dirt over time, dust at once, rubber within about a second, bugs slowest.
- **Wipe**: a cloth stroke along the drag removes fluid and loosened dirt. Dry dirt only partly comes off and smears. This is the only mistake mechanic, and it can be repaired by spraying and wiping again.
- **Hopping off** moves to its own button (and the E key), because a tap on the glass now uses a tool. Jumping on stays as it is.
- **Cloth grip**: the right hand grips the bunched cloth at rest and only opens flat to press it against the glass while wiping. The bottle hand aims and squeezes the trigger.
- Wet glass and soaking dirt can be seen, so the player can judge by eye when to wipe.
- Spray hiss and cloth squeak, made in code; short vibration where supported (not on iOS).

## Out of scope

Kept out to keep the game simple: fluid running or dripping, leftover fluid drying into streaks, the cloth getting dirty or being flipped, an empty bottle. A sound switch comes with `game-shell`, the time limit with `pitstop-round`.

## Capabilities

### New Capabilities
- `cleaning-tools`: Tool selection and input mapping on touch and desktop, spray, soaking, wiping and smearing.
- `tool-feedback`: Hand animations, look of fluid, sounds and haptics for the tools.

### Modified Capabilities
- `windscreen-dirt`: Each cell also stores how long it has soaked.
- `first-person-camera`: A tap on the hood no longer jumps off; hands may leave their corners while a tool is used.

## Impact

`src/tools/` (pure, unit tested), `src/dirt/grid.ts`, `src/camera/input.ts`, `src/scene/hands.ts` and the hand models, `src/scene/windscreen-material.ts`, `src/audio/`, the overlay.
