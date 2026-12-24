# pitstop-scene

## MODIFIED Requirements

### Requirement: Time-of-day lighting
Lighting SHALL be derived from a time-of-day value by a pure function returning sun direction and colour, sky colours, ambient strength and strength of the lamps. The sun SHALL stand where it stands over Le Mans in mid-June, with the pit lane running from south to north and the garages in the east. Quick Stop SHALL keep the present dusk. Lamps SHALL be the strongest light from dusk to dawn, and off or unnoticed in daylight.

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
