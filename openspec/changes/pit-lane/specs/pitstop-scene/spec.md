# pitstop-scene

## MODIFIED Requirements

### Requirement: Pit box surroundings
The scene SHALL show a pit lane modelled on that of Le Mans, all built in code. In the driving direction of the car the garages SHALL be on its right, the lane, the pit wall and the main straight on its left. The box SHALL have painted marks, a fuel rig and at least four crew members with wheel guns. Advertising SHALL be invented: no real names, logos or sponsors.

#### Scenario: Looking around while standing
- **WHEN** the player looks around from the standing pose
- **THEN** pit lane markings, pit wall, garage front with lights and crew figures are visible

#### Scenario: Which side
- **WHEN** the player stands in front of the car and faces it
- **THEN** the garages are on the left and the pit wall with the main straight is on the right

## ADDED Requirements

### Requirement: Layers of the pit lane
From the garage outwards the player SHALL recognise: garages with panels and number boards under a glazed gallery and a grandstand with a large sloping roof lit from below; steel trusses with lamps and hose booms over light concrete; a wide yellow and blue band; dark asphalt with double dashed white lines; the pit wall with stands and fence; the main straight and open grandstands with people. Neighbouring boxes SHALL continue into the distance.

#### Scenario: Beside a photograph
- **WHEN** a picture from the standing pose is laid beside photographs of the pit lane of Le Mans at dusk
- **THEN** a person who knows the race recognises the place without being told

#### Scenario: In a narrow picture
- **WHEN** the player stands in front of the car on an upright phone without turning the view
- **THEN** the garage side with trusses and grandstand roof, the band and the lane can be seen beside the car

### Requirement: The car stays the main thing
The surroundings SHALL NOT compete with the car, the crew and the windscreen: the box SHALL be the brightest place, distant parts SHALL lose contrast, and what is reflected or seen past the windscreen SHALL NOT make dirt harder to see from the hood. Red SHALL NOT be used as a fill.

#### Scenario: Cleaning
- **WHEN** the player looks for leftover dirt from the hood pose
- **THEN** it is as easy to see as before the change

### Requirement: Cost of the surroundings
The whole scene SHALL render with at most 36 draw calls and 200,000 triangles in any frame, with one shadow-casting light, and the surroundings SHALL cost no work on the main thread per frame while nothing in them moves.

#### Scenario: Counting
- **WHEN** a whole stop is played in both formats, looking around while standing
- **THEN** no frame has more than 36 draw calls or 200,000 triangles
