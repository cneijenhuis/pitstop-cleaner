# Proposal

## Why

Third of the new tracks, and the one that differs most: no garages, everything the other way round.

## What Changes

- **Daytona** as a fourth track: pit road along a low wall with canopies, carts and stacks of tyres behind it, no building; on the other side grass, the track and an enormous stand with coloured seats and light masts; banked turns with blue walls at both ends, a tall scoring pylon, palms and flags.
- **Mirrored box**: the car stands with its left side to the wall. Crew, player's place, the car's way, hose, sounds and replay angles change sides with it.

## Out of scope

- Crew climbing over the wall, other numbers of mechanics, American rules of refuelling. Driving on the banking.

## Capabilities

### Modified Capabilities
- `tracks`: Daytona, and a box whose sides are swapped.

## Impact

`src/sides.ts` becomes a property of the track, so all that takes its side from there: way, crew, passing, player's place and jump, replay angles, lamps, stereo. The car model gets a fuel port on both sides.
