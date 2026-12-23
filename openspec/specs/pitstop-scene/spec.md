# pitstop-scene Specification

## Purpose
The pit box the player works in: a generic LMP2 car with a windscreen ready for dirt and cleaning, the crew and garage around it, and lighting driven by a time of day, all built in code within a phone performance budget.

## Requirements

### Requirement: Original procedural car
The scene SHALL contain an endurance prototype car built in code from primitives and curves (no model files): low body, closed cockpit with a curved raked windscreen, four wheels, headlights, rear wing and an original livery with a race number. It SHALL NOT resemble a real team, sponsor or car model, and SHALL NOT use red as a fill colour.

#### Scenario: Car in the box
- **WHEN** the scene loads
- **THEN** the car stands in the pit box, recognisable as a closed-cockpit race car from the standing pose

#### Scenario: No model files
- **WHEN** the production build is inspected
- **THEN** it contains no 3D model files and the car is created by code

### Requirement: Windscreen mesh with UVs
The windscreen SHALL be its own mesh with its own material. Its UVs SHALL lie within 0 to 1, with u running left to right (0.5 on the centreline) and v from base to roof as seen from the hood pose, and texel size SHALL vary by at most 15% across the glass. The glass tapers, so it need not fill the UV square; a pure function SHALL tell whether a UV point lies on the glass.

#### Scenario: UV layout
- **WHEN** the windscreen geometry is created
- **THEN** its UVs reach 0 and 1 in both directions without exceeding them, u increases from left to right on screen as seen from the hood pose (from the car's right side to its left, because the player faces the car), and v increases from the base of the glass to the roof

#### Scenario: Even texel size
- **WHEN** the world-space size of a UV step is measured at the centre and at the corners of the glass
- **THEN** the sizes differ by at most 15%

#### Scenario: Points beside the glass
- **WHEN** the on-glass function is asked about the centre of the UV square and about a corner that the tapered glass does not reach
- **THEN** it answers yes for the centre and no for the corner

### Requirement: Pit box surroundings
The scene SHALL show a pit lane with painted box markings, a pit wall on one side, a garage front with floodlights on the other, and at least four crew members with a fuel rig and wheel guns.

#### Scenario: Looking around while standing
- **WHEN** the player looks around from the standing pose
- **THEN** pit lane markings, pit wall, garage front with lights and crew figures are visible

### Requirement: Time-of-day lighting
Lighting SHALL be derived from a time-of-day value by a pure function returning sun direction and colour, sky colours, ambient strength and floodlight strength. This change ships one setting, dusk, where the garage floodlights are the strongest light and the windscreen shows a visible reflection highlight from the hood pose.

#### Scenario: Dusk preset
- **WHEN** the scene is built with the dusk preset
- **THEN** the floodlights are brighter than the sun and the windscreen shows a reflection highlight from the hood pose

#### Scenario: Pure lighting parameters
- **WHEN** the lighting function is called with the same time of day twice
- **THEN** it returns identical parameters, without touching Three.js objects

### Requirement: Performance budget
The scene SHALL render with fewer than 100 draw calls from either pose, at most one shadow-casting light, and static scenery merged into few meshes.

#### Scenario: Draw calls
- **WHEN** a frame is rendered from the standing pose or the hood pose
- **THEN** the renderer reports fewer than 100 draw calls and at most one light casts shadows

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
