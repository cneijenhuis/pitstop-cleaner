# results-screen

## MODIFIED Requirements

### Requirement: Result of the stop
Within one second after the car has left, a results screen SHALL show over the scene the total, the driver's line and the three parts: share cleaned with its points, share smeared with the points lost, overrun in seconds with the points lost. The parts SHALL add up to the total, unless it was limited to 0. Red SHALL NOT be used. Nothing of it SHALL be shown before. There SHALL be no grade.

#### Scenario: Adding up
- **WHEN** a stop ends with 96% cleaned, no smears and 1.2 seconds of overrun
- **THEN** the screen shows 75 for the glass, nothing lost to smears, 20 lost to overrun and a total of 55

#### Scenario: On the phone
- **WHEN** the screen is 390x844, 375x667 or 844x390
- **THEN** everything is visible without scrolling and nothing is cut off
