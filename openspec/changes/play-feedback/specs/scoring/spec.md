# scoring

## REMOVED Requirements

### Requirement: Grade
**Reason**: Grades suggest that the best one can be reached on every difficulty; the points say it all.
**Migration**: None.

## MODIFIED Requirements

### Requirement: Driver on the radio
Each result SHALL come with one short line from the driver that fits it. If something cost many points the line SHALL be about the costliest fault: being held, smears, dirt left in the direct sight zone, or dirt left elsewhere. Otherwise it SHALL fit the points. The same record SHALL give the same line.

#### Scenario: Held too long
- **WHEN** a clean stop has four seconds of overrun
- **THEN** the driver complains about the time and not about the glass

#### Scenario: Dirt in front of the eyes
- **WHEN** the glass is mostly clean but the direct sight zone is clearly dirtier than the rest
- **THEN** the driver says that it is right in front of them

#### Scenario: Spotless
- **WHEN** the total is 95 or more
- **THEN** the driver is full of praise
