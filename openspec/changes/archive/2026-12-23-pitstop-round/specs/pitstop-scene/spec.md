# pitstop-scene

## ADDED Requirements

### Requirement: Arrival and departure
The car SHALL drive into the box along the pit lane within 3 to 5 seconds, brake visibly and stand still at its mark, and SHALL drive away within 4 seconds. Its wheels SHALL turn with its speed, and its shadow SHALL move with it. It SHALL NOT pass through crew, equipment or the player. On a narrow screen the resting view SHALL turn part of the way towards the arriving car, and be exactly at rest when the car stands.

#### Scenario: Stopping at the mark
- **WHEN** the car has stopped
- **THEN** it stands exactly where the hood pose expects it and does not move until it is released

#### Scenario: Seen coming in portrait
- **WHEN** the car drives in on an upright phone
- **THEN** it is in the picture from the way in on, and a drag by the player still turns the view as usual

### Requirement: Air jacks
Right after the car has stopped, its built-in air jacks SHALL lift it by 6 to 12 cm with a quick, soft movement; wheels SHALL only be changed while it is up. It SHALL be let down again before the crew is done. The view of a player on the hood SHALL move with the car, and aiming at the windscreen SHALL stay exact during the movement.

#### Scenario: Cleaning while the car goes down
- **WHEN** the car is let down while the player wipes
- **THEN** the view sinks with it, and the cloth stays at the point the player touches

#### Scenario: Jumping on while it goes up
- **WHEN** the player jumps on at the moment the car stops
- **THEN** they land on the raised hood without a jolt

### Requirement: Crew at work
The crew SHALL wait clear of the car's path, step up when it stands, work with moving wheel guns and the fuel hose connected for the length of the stop, and step back when they are done. While the player then still keeps the car waiting, one of them SHALL pat the car beside the windscreen, seen and heard, until the player hops off. Nobody SHALL be in the car's path when it leaves.

#### Scenario: Seen from the hood
- **WHEN** the crew finishes while the player is on the hood
- **THEN** the mechanics have stepped back within one second, and a hand pats the car next to the windscreen, twice and again after a pause, in view in portrait and landscape and never on the glass

#### Scenario: Making room
- **WHEN** the player hops off after the crew is done
- **THEN** the patting ends, and the crew member is clear of the car before it moves

## MODIFIED Requirements

### Requirement: Pit box surroundings
The scene SHALL show a pit lane with painted box markings, a pit wall on one side, a garage front with floodlights on the other, and at least four crew members with a fuel rig and wheel guns.

#### Scenario: Looking around while standing
- **WHEN** the player looks around from the standing pose
- **THEN** pit lane markings, pit wall, garage front with lights and crew figures are visible
