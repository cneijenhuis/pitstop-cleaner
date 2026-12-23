# Proposal

## Why

The cleaning needs the pressure of a real stop: the car arrives, you jump on, the crew refuels and changes tyres around you, and every second you hold the car beyond their work costs the team. This turns cleaning into a time trade-off.

## What Changes

- **Round flow** as a pure state machine: *ready* (tap to start) → *arriving*: the car drives into the box and stops → *stopped*: the crew works while the player jumps on, cleans and hops off → *leaving* → *over*, with a button for the next stop.
- **Early jump**: trying to jump before the car has stopped makes you stumble; you land on the nose about a second later than you could have.
- **Stop length**: the crew's work takes 30 seconds, shown as a gauge. Hopping off early brings nothing; you may jump back on while the crew still works.
- **Overrunning**: the car is never released while you are on it. Once the crew is done the gauge turns into an overrun counter; every extra second is recorded for the score. After 15 seconds the crew pulls you off.
- The car drives in and out, and the crew moves: they wait, step up to the car, work, and step back when done. Their sounds come with `pit-sounds`.
- The car is lifted on its air jacks at the beginning of the stop and let down at the end; the player on the hood goes up and down with it.
- The player waits beside the car's path instead of in front of the nose, so the car can drive in and leave without running them over.
- Every stop has a new windscreen. Settings (stop length, dirtiness, seed) are values of the round, so that a stop can be repeated, difficulties can vary, and a later 24-hour mode can chain stops.
- A small provisional end card shows how much was cleaned, how much is smeared and the overrun, until `scoring-and-results` replaces it.
- **Soaking under time pressure**: the user was not sure about the bug mechanic in the first free test. It is judged again here, with the clock running.

## Out of scope

Points and grades (`scoring-and-results`), menu, difficulties and pause button (`game-shell`), better looking crew figures.

## Capabilities

### New Capabilities
- `pitstop-round`: Round states and transitions, jump and stumble, stop gauge, hop-off, overrun, the end of a round.

### Modified Capabilities
- `first-person-camera`: Where the player stands; jump and hop-off follow the round.
- `pitstop-scene`: Car and crew move.
- `windscreen-rendering`: A new windscreen for every stop.

## Impact

`src/round/` (pure state machine, unit tested), car and crew animation in `src/scene/`, `src/ui/` for gauge and end card. Depends on `hands-and-sound`.
