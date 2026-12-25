# race

## MODIFIED Requirements

### Requirement: Course of a race
A race SHALL consist of five stops of one car on one track in one race of 24 hours: at about 18:00 in daylight, 21:45 at dusk, 1:30 at night, 6:20 at dawn and 12:30 in full daylight. Each SHALL be a stop as in Quick Stop, with a windscreen of its own, equally dirty. Each SHALL start at once, without a screen before it.

#### Scenario: Five stops
- **WHEN** the player starts a race and chooses "Next stop" after each stop
- **THEN** the car of the next stop comes in at once, the five times of day follow in this order, and after the fifth the result of the race shows

#### Scenario: While playing
- **WHEN** a stop of the race runs
- **THEN** no time, number or gauge is on the screen, as in Quick Stop

#### Scenario: One track
- **WHEN** a race is begun at Spank-Old-Champs, left, and continued after Me Lons was chosen
- **THEN** all its stops are at Spank-Old-Champs, and its result counts there

#### Scenario: One class
- **WHEN** a race is begun with the Hypercar, left, and continued after LMP2 was chosen
- **THEN** all its stops are with the Hypercar, and its result counts there
