# windscreen-dirt

## RENAMED Requirements

- FROM: `### Requirement: Driver's sight zone`
- TO: `### Requirement: Driver's sight zones`

## MODIFIED Requirements

### Requirement: Driver's sight zones
The model SHALL define two nested sight zones from the shared eye position, both fully on the visible glass. The direct zone, 20% to 30% of the glass, is where the driver looks straight ahead and where the player sees the visor; it SHALL count three times. The wider zone, 50% to 65% including the direct one, is looked through in corners and over crests and dips; it SHALL count twice. The rest SHALL count once. Weights SHALL fade at the edges. No zone SHALL be shown while cleaning.

#### Scenario: Dirt in front of the driver
- **WHEN** the same amount of dirt is removed in the direct zone, in the wider zone and near the passenger's edge of the glass
- **THEN** coverage rises three times and twice as much in the zones as at the edge

#### Scenario: Passenger side
- **WHEN** the zones are compared with the glass
- **THEN** the outer part on the passenger's side and the outermost strips at the roof and the base are in neither zone

#### Scenario: Follows the driver
- **WHEN** the eye position moves 5 cm sideways
- **THEN** the centre of both zones moves the same way

#### Scenario: Hidden during play
- **WHEN** the player looks at the windscreen from either pose
- **THEN** nothing marks the sight zones
