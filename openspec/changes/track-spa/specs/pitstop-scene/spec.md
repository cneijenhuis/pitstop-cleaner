# pitstop-scene

## MODIFIED Requirements

### Requirement: Pit box surroundings
The scene SHALL show the pit lane of the chosen track, all built in code. In the driving direction of the car the garages SHALL be on its right, the lane, the pit wall and the main straight on its left. The box SHALL have painted marks, a fuel rig and at least four crew members with wheel guns. Advertising SHALL be invented: no real names, logos or sponsors.

#### Scenario: Looking around while standing
- **WHEN** the player looks around from the standing pose
- **THEN** pit lane markings, pit wall, garage front with lights and crew figures are visible

#### Scenario: Which side
- **WHEN** the player stands in front of the car and faces it
- **THEN** the garages are on the left and the pit wall with the main straight is on the right

### Requirement: Time-of-day lighting
Lighting SHALL be derived from a time-of-day value by a pure function returning sun direction and colour, sky colours, ambient strength and strength of the lamps. On every track the sun SHALL stand to the box as it does at Le Mans in mid-June, with the lane running from south to north and the garages in the east. Quick Stop SHALL keep the present dusk. Lamps SHALL be the strongest light from dusk to dawn, and off or unnoticed in daylight.

#### Scenario: Dusk preset
- **WHEN** the scene is built with the dusk preset
- **THEN** the floodlights are brighter than the sun and the windscreen shows a reflection highlight from the hood pose

#### Scenario: Pure lighting parameters
- **WHEN** the lighting function is called with the same time of day twice
- **THEN** it returns identical parameters, without touching Three.js objects

#### Scenario: Five times of day
- **WHEN** the player, who looks south, sees the five stops of a race
- **THEN** the light comes high from the west at 18:00, low from the north-west at 21:45, from lamps under a dark sky at 1:30, low from the north-east at 6:20 with the garages throwing a long shadow, and high from the south-east at 12:30

#### Scenario: Looks of the hours
- **WHEN** pictures of the five stops are laid side by side
- **THEN** everybody can tell afternoon, dusk, night, dawn and noon apart, shadows agree with the sun, and headlights, lamps and lit windows are on when it is dark

#### Scenario: Fair at any hour
- **WHEN** the contrast of dirt against clean glass is measured from the hood at all five
- **THEN** it is nowhere more than 20% weaker than at the present dusk

### Requirement: Layers of the pit lane
At Me Lons, from the garage outwards, the player SHALL recognise: garages with panels and number boards under a glazed gallery and a grandstand with a large sloping roof lit from below; steel trusses with lamps and hose booms over light concrete; a wide yellow and blue band; dark asphalt with double dashed white lines; the pit wall with stands and fence; the main straight and open grandstands with people. Neighbouring boxes SHALL continue into the distance.

#### Scenario: Beside a photograph
- **WHEN** a picture from the standing pose is laid beside photographs of the pit lane of Le Mans at dusk
- **THEN** a person who knows the race recognises the place without being told

#### Scenario: In a narrow picture
- **WHEN** the player stands in front of the car on an upright phone without turning the view
- **THEN** the garage side with trusses and grandstand roof, the band and the lane can be seen beside the car

### Requirement: Ends of the pit lane
Pit lane and main straight SHALL go on believably as far as they can be seen. At Me Lons, to the south, where cars come from, the pit entry SHALL come out of a right turn off the track; to the north the lane SHALL run on past the end of the pit wall and SHALL follow, with the track, a very wide right turn with gravel on its outside, fences, stands, trees and low hills. A tall leaning sign SHALL stand at the end of the pit wall and an arch over the lane, with invented names only.

#### Scenario: Looking along the lane
- **WHEN** the player looks south or north from any pose, during arrival and departure, in both formats
- **THEN** no end of the ground, no gap and no thing hanging in the air is seen

#### Scenario: Beside the photographs
- **WHEN** pictures towards both ends are laid beside the user's photographs and satellite pictures
- **THEN** turns, widths, order of the surfaces and the main landmarks agree

#### Scenario: From the replay's cameras
- **WHEN** any camera of the replay looks along the lane
- **THEN** the same holds
