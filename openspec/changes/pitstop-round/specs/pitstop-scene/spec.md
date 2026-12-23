# pitstop-scene

## ADDED Requirements

### Requirement: Arrival and departure
The car SHALL drive into the box along the pit lane within 3 to 5 seconds, brake visibly and stand still at its mark, and SHALL drive away within 4 seconds. Its wheels SHALL turn with its speed, and its shadow SHALL move with it. It SHALL NOT pass through crew, equipment or the player.

#### Scenario: Stopping at the mark
- **WHEN** the car has stopped
- **THEN** it stands exactly where the hood pose expects it and does not move until it is released

### Requirement: Crew at work
The crew SHALL wait clear of the car's path, step up when it stands, work with moving wheel guns and the fuel hose connected for the length of the stop, and step back when they are done, so that the player can see that the car is ready.

#### Scenario: Seen from the hood
- **WHEN** the crew finishes while the player is on the hood
- **THEN** the crew has visibly stepped back within one second

## MODIFIED Requirements

### Requirement: Pit box surroundings
The scene SHALL show a pit lane with painted box markings, a pit wall on one side, a garage front with floodlights on the other, and at least four crew members with a fuel rig and wheel guns.

#### Scenario: Looking around while standing
- **WHEN** the player looks around from the standing pose
- **THEN** pit lane markings, pit wall, garage front with lights and crew figures are visible
