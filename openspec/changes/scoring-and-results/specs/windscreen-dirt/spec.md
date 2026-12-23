# windscreen-dirt

## MODIFIED Requirements

### Requirement: Driver's sight zone
The model SHALL define a sight zone: a rounded area in front of the driver's eyes covering 20% to 35% of the visible glass, lying fully on it and derived from the shared eye position. It SHALL include the point where the driver looks straight ahead through the glass and the part where the player sees the driver's visor from the hood. Cells in it SHALL count twice as much as other cells in all measurements, fading to normal weight at its edge. The zone SHALL NOT be shown while cleaning.

#### Scenario: Dirt in front of the driver
- **WHEN** the same amount of dirt is removed once inside the zone and once near the opposite edge of the glass
- **THEN** coverage rises twice as much for the dirt inside the zone

#### Scenario: Follows the driver
- **WHEN** the eye position moves 5 cm sideways
- **THEN** the centre of the zone moves the same way

#### Scenario: Hidden during play
- **WHEN** the player looks at the windscreen from either pose
- **THEN** nothing marks the sight zone

