# Proposal

## Why

The cleaning needs the pressure of a real stop: the car arrives, you jump on, the crew refuels and changes tyres around you, and the car leaves whether you are done or not. This turns cleaning into a time trade-off.

## What Changes

- **Round flow** as a pure state machine: *waiting* → car drives into the box and stops → *jump* (tap/click or Space; jumping before the car has stopped is a fault) → *cleaning* → *hop off* (button, swipe down, or key) → *release* → car leaves.
- **Stop length**: the crew's work (refuelling, then tyres) takes a set time per stop, shown as a fuel gauge and a lollipop board in view. Its length comes from the round's settings (around 30 s by default).
- **Getting off in time**: hopping off before the release is required. Still on the car when the lollipop lifts is a big penalty and ends the round with a dramatic shove off the nose (no injury shown).
- Car arrival and departure animations, crew silhouettes animating their tasks, a few audio cues (engine, air guns, fuel rig).
- Round settings (stop length, dirtiness, seed) so the shell can offer difficulties and repeatable rounds.

## Capabilities

### New Capabilities
- `pitstop-round`: Round states and transitions, jump and hop-off timing, stop length, release and the penalty for staying on.

### Modified Capabilities
- `first-person-camera`: Jump and hop-off are triggered by the round instead of being free.

## Impact

`src/round/` (pure state machine, unit tested), car and crew animation in `src/scene/`. Depends on `spray-and-wipe`.
