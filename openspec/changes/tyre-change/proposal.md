# Proposal

## Why

Four mechanics each change one wheel at the same time. In a real endurance stop two pairs do it, one at the front and one at the rear, one wheel after the other. The user described how it goes and supplied a photograph of the board ("lollipop") the car controller holds.

## What Changes

- **Two pairs**, front and rear, each with one mechanic with an air gun and one who carries tyres. Both wait on the side of the garages.
- For each wheel: the gun mechanic loosens the nut and pulls the old wheel off; the carrier puts the new one on and takes the old one away to the garage side of the box; the gun mechanic tightens the nut and goes on to the wheel on the other side, where the carrier arrives with the next tyre.
- **Hands up** come from the two gun mechanics when their second wheel is tight; the carriers are then on their way back or back with the last old wheel.
- **Board** as in the photograph: black board with rounded corners, name and number of the team, below it a long red arrow with a black edge, on a pole fixed at its side. Its tip marks where the car has to stop.
- Sounds follow the new timetable.

## Out of scope

- Length of the stop, points and cleaning. Refuelling goes on at the same time, as now.

## Capabilities

### Modified Capabilities
- `pitstop-scene`: Work at the wheels, signals, board.
- `pitstop-round`: Shortest stop that can be set by the address, if the work needs it.

## Impact

`src/round/stop-plan.ts`, `src/scene/crew-plan.ts`, `crew.ts`, `wheels.ts`, `play.ts`, textures, sounds that follow the plan. Depends on `pit-choreography`.
