# Proposal

## Why

When the car comes in or drives off, the player sees the model of the track end in nothing. The user supplied four photographs and two satellite pictures of the real place: a right turn leads into the pit lane, and its exit is a very wide right turn.

## What Changes

- **South end (way in)**: pit lane and main straight go on to where they part; the car comes into sight out of the right turn of the pit entry.
- **North end (way out)**: the pit lane goes on beside the main straight, past its end the wall stops, and both follow a very wide right turn; gravel on the outside, stands and fences along it, trees and low hills behind. The big leaning sign over the end of the pit wall and the arch over the lane, both with invented brands.
- **The car** is seen coming out of the turn and leaving into the other one.
- No place from which the player or a replay camera sees an end or a hole.

## Out of scope

- Other cars on the track. A track one can drive round.

## Capabilities

### Modified Capabilities
- `pitstop-scene`: Ends of the pit lane and of the straight.

## Impact

`src/scene/pit/*`, `src/round/way.ts` (car's way beyond the straight part), arrival's start, replay cameras for arrival and departure.
