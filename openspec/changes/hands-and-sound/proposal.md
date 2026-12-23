# Proposal

## Why

Spraying and wiping feels good on the phone, but the cloth still lies under a flat hand and would fall out of it, the trigger does not move, and everything is silent. Grip and sound make the tools feel physical.

## What Changes

- The right hand grips the bunched cloth at rest and opens flat only while wiping.
- **Pump**: the spray bottle has a pump, so each tap, click or key press gives one squirt with one squeeze of the trigger; holding does nothing more (user feedback from the phone). One squirt wets a larger spot than before, so that the glass is covered in about 15 taps.
- Spray hiss, wet squeak and dry rub, made in code; a short vibration where supported (not on iOS).

## Out of scope

A sound switch (`game-shell`), car and crew sounds (`pitstop-round`). How long bugs need to soak is judged again once a stop has a time limit (`pitstop-round`).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `tool-feedback`: Cloth grip, trigger finger, sounds and vibration.
- `cleaning-tools`: One squirt per tap instead of spraying while held.

## Impact

Hand models and poses in `src/scene/`, `src/audio/` (new), wiring in `src/scene.ts` and `src/main.ts`.
