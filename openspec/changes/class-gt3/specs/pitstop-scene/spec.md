# pitstop-scene

## MODIFIED Requirements

### Requirement: Original procedural car
The scene SHALL contain the race car of the chosen class, built in code or from a packed mesh of our own: closed cockpit with a raked windscreen, four wheels, headlights, rear wing, and the livery and race number of the one team of the game. Its shape SHALL be modelled on a real car of the class. It SHALL NOT carry a real name, badge, sponsor or livery, and SHALL NOT use red as a fill colour.

#### Scenario: Car in the box
- **WHEN** the scene loads
- **THEN** the car stands in the pit box, recognisable as a closed-cockpit race car from the standing pose

#### Scenario: No model files
- **WHEN** the production build is inspected
- **THEN** it contains no file of a 3D program and no textures of a model; a packed mesh takes at most 300 kB compressed

#### Scenario: One team
- **WHEN** the cars of two classes are compared
- **THEN** colours, stripes and number show that they belong to the same team
