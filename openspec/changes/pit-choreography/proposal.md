# Proposal

## Why

Played on the phone, three things are not as in a real stop: the car comes and goes in a straight line through the neighbours' boxes, the player stands on the lane side and far from the car, and the mechanics raise their arms only after the car has gone. A raised hand is how a mechanic tells the car controller that the wheel is done.

## What Changes

- The car comes down the driving lane, turns into the box and stands straight at its mark. It leaves by turning out into the lane again. The front wheels steer.
- The player stands on the side of the garages, close to the car's front tyre.
- Each mechanic raises a hand when the work is done and keeps it up. Only then is the car let down. The car controller watches them and lifts the board when all are done and the player is off the car; then the car goes.

## Out of scope

- Length of the stop, points, and how the windscreen is cleaned.

## Capabilities

### Modified Capabilities
- `pitstop-scene`: Way of the car, signals of the crew.
- `first-person-camera`: Where the player stands.

## Impact

`src/scene/drive.ts`, `play.ts`, `crew-plan.ts`, `crew.ts`, `src/camera/`, `src/round/stop-plan.ts`, places of things in the pit, stereo of the own car.
