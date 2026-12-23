# Proposal

## Why

The cleaning needs the pressure of a real stop: the car arrives, you jump on, the crew refuels and changes tyres around you, and every second you hold the car beyond their work costs the team. This turns cleaning into a time trade-off.

## What Changes

- **Round flow** as a pure state machine: *waiting* → car drives into the box and stops → *jump* (tap/click or Space) → *cleaning* → *hop off* (button, swipe down, or key) → *release* → car leaves.
- **Early jump**: jumping before the car has stopped makes you stumble; you land on the nose about a second later than you could have, losing that cleaning time. Logged in the round result.
- **Stop length**: the crew's work takes a set time per stop (around 30 s by default), shown as a gauge in the HUD. Crew silhouettes animate refuelling and tyre changes around the car.
- **Overrunning**: the car is never released while you are on it. Once the crew's work is done the gauge turns into an overrun counter; every extra second is recorded and scored as heavy penalty points. After a maximum overrun (about 15 s, set in design) the crew pulls you off and the round ends.
- No reward for hopping off before the crew is done: the time available is the stop itself.
- **Soaking under time pressure**: after the first free test the user was not sure about the bug mechanic (2.5 s of soaking). With the time limit in place, judge again whether waiting is a good decision to make, and shorten it, show it more clearly or drop it.
- Car arrival and departure animations and audio cues (engine, air guns, fuel rig).
- Round settings (stop length, dirtiness, seed) so stops can be retried exactly, difficulties can vary, and a later 24-hour mode can chain stops.

## Capabilities

### New Capabilities
- `pitstop-round`: Round states and transitions, jump and stumble, stop length gauge, hop-off, overrun counting and the maximum overrun.

### Modified Capabilities
- `first-person-camera`: Jump, stumble and hop-off are triggered by the round instead of being free.

## Impact

`src/round/` (pure state machine, unit tested), car and crew animation in `src/scene/`. Depends on `spray-and-wipe`.
