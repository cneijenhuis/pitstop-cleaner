# Proposal

## Why

Feedback of the user after playing with the new tyre change: the player jumps far too high; a cleaner walks up to the car and hops forward and a little up. The mechanics walk where they should jog. And everything goes too smoothly: guns that do not catch at once and wheels that need a wiggle would make it real.

## What Changes

- **Getting on**: a step or two to the car, then a low hop onto the nose; the way back alike. If a mechanic is just passing, the player lets them pass for a moment instead of jumping over them.
- **Jogging** crew, with and without wheels. They are done before the refuelling, raise a hand, and raise it again when the hose is off.
- **Mishaps**, one to four per stop, from the seed: gun does not catch (loosening or tightening), old wheel sticks, new wheel does not go on. Every new wheel is wiggled onto its hub.

## Out of scope

- Length of the stop: still 30 seconds, set by the fuel. Mishaps to the player. Scoring.

## Capabilities

### Modified Capabilities
- `first-person-camera`: Way onto the car and back.
- `pitstop-scene`: Pace of the crew, mishaps.

## Impact

`src/camera/`, `src/round/stop-plan.ts` (now depends on the seed), `src/scene/crew*`, sounds of the guns and wheels. The replay follows the same plan.
